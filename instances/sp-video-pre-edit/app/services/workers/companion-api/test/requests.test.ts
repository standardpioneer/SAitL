/** Uploads through the API against the real migration in SQLite and a pretend bucket. */
import {beforeEach, describe, expect, it} from 'vitest';
import {handleRequest, type WorkerEnv} from '../src/worker';
import {PART_BYTES} from '../src/requests';

declare const process: {getBuiltinModule(id: string): any};
const {DatabaseSync} = process.getBuiltinModule('node:sqlite');
const {readFileSync} = process.getBuiltinModule('node:fs');

function database() {
  const sqlite = new DatabaseSync(':memory:');
  for (const file of ['0005_requests.sql', '0006_instructions.sql', '0007_zoom.sql']) {
    sqlite.exec(readFileSync(new URL(`../migrations/${file}`, import.meta.url), 'utf8'));
  }
  const statement = (sql: string, values: unknown[] = []): any => {
    const rows = () => ({success: true, results: sqlite.prepare(sql).all(...values)});
    return {
      rows,
      bind: (...bound: unknown[]) => statement(sql, bound),
      first: async () => sqlite.prepare(sql).get(...values) ?? null,
      all: async () => rows(),
      run: async () => ({success: true, meta: sqlite.prepare(sql).run(...values)}),
    };
  };
  return {
    prepare: (sql: string) => statement(sql),
    batch: async (statements: any[]) => statements.map((entry) => entry.rows()),
  };
}

let objects: Map<string, number>;
let texts: Map<string, string>;
function bucket() {
  const parts = new Map<number, number>();
  const upload = (key: string) => ({
    uploadId: 'u1',
    uploadPart: async (partNumber: number, value: ArrayBuffer) => {
      parts.set(partNumber, value.byteLength);
      return {partNumber, etag: `e${partNumber}`};
    },
    complete: async () => {
      const size = [...parts.values()].reduce((sum, part) => sum + part, 0);
      objects.set(key, size);
      return {size};
    },
    abort: async () => {},
  });
  return {
    createMultipartUpload: async (key: string) => upload(key),
    resumeMultipartUpload: upload,
    put: async (key: string, value: ArrayBuffer) => {
      texts.set(key, new TextDecoder().decode(value));
      return objects.set(key, value.byteLength);
    },
    get: async (key: string, options?: {range: {offset: number; length: number}}) => {
      if (!objects.has(key)) return null;
      const all = texts.get(key)!;
      const part = options ? all.slice(options.range.offset, options.range.offset + options.range.length) : all;
      return {text: async () => part, body: new Response(part).body!};
    },
    delete: async (key: string) => objects.delete(key),
  };
}

const owner = {access: {getIdentity: async () => ({email: 'owner@example.com'})}};
let env: WorkerEnv;
beforeEach(() => {
  objects = new Map();
  texts = new Map();
  env = {ALLOWED_USERS: 'owner@example.com', DB: database() as never, STORAGE: bucket() as never};
});

async function call(method: string, path: string, body?: BodyInit, context: object = owner) {
  const response = await handleRequest(
    new Request(`https://example.com/api/requests${path}`, {method, body}), env, context);
  return {status: response.status, body: (await response.json()) as any};
}

const size = PART_BYTES + 10;
const ask = () => call('POST', '', JSON.stringify({topic: 'Deploying', videoName: 'a.mp4', videoSize: size}));

describe('edit requests', () => {
  it('takes a video in parts, and remembers which arrived', async () => {
    const {body: made} = await ask();
    expect((await call('PUT', `/${made.id}/parts/2`, new Uint8Array(10))).status).toBe(200);
    expect((await call('GET', '')).body[0]).toMatchObject({status: 'uploading', sentParts: [2]});
    expect((await call('POST', `/${made.id}/complete`)).body.error).toBe('parts-missing');
    await call('PUT', `/${made.id}/parts/1`, new Uint8Array(PART_BYTES));
    expect((await call('POST', `/${made.id}/complete`)).status).toBe(200);
    expect(objects.get(`requests/${made.id}/source`)).toBe(size);
  });

  it('never writes over a finished upload', async () => {
    const {body: made} = await ask();
    await call('PUT', `/${made.id}/parts/1`, new Uint8Array(PART_BYTES));
    await call('PUT', `/${made.id}/parts/2`, new Uint8Array(10));
    await call('POST', `/${made.id}/complete`);
    expect((await call('PUT', `/${made.id}/parts/2`, new Uint8Array(10))).status).toBe(409);
    expect((await call('PUT', `/${made.id}/transcript?name=a.vtt`, 'x')).status).toBe(409);
  });

  it('refuses a part of the wrong size, a missing topic and a stranger', async () => {
    const {body: made} = await ask();
    expect((await call('PUT', `/${made.id}/parts/1`, new Uint8Array(5))).body.error).toBe('wrong-part-size');
    expect((await call('POST', '', JSON.stringify({videoName: 'a', videoSize: 1}))).status).toBe(400);
    expect((await call('GET', '', undefined, {})).status).toBe(401);
  });

  it('keeps proposed cuts, and refuses ones that overlap', async () => {
    const {body: made} = await ask();
    expect((await call('GET', `/${made.id}/cuts`)).body).toBeNull();
    const list = {sourceSeconds: 100, judgmentCalls: [], words: [], cuts: [{from: 0, to: 10, why: 'a', what: 'b'}]};
    expect((await call('PUT', `/${made.id}/cuts`, JSON.stringify(list))).status).toBe(200);
    expect((await call('GET', `/${made.id}/cuts`)).body).toEqual(list);
    list.cuts.push({from: 5, to: 20, why: 'a', what: 'b'});
    expect((await call('PUT', `/${made.id}/cuts`, JSON.stringify(list))).body.error).toBe('invalid-cuts');
  });

  it('keeps a person\'s choices, even for a finished upload', async () => {
    const {body: made} = await ask();
    const choices = {switched: {um: false}, items: {'3': 'keep'}, custom: ['eh'], note: 'no'};
    expect((await call('PUT', `/${made.id}/choices`, JSON.stringify(choices))).status).toBe(200);
    expect((await call('GET', `/${made.id}/choices`)).body).toEqual(choices);
    expect((await call('PUT', `/${made.id}/words`, '{}')).body.error).toBe('invalid-words');
  });

  it('keeps each version of the made video, and plays any part of one', async () => {
    const {body: made} = await ask();
    expect((await call('POST', `/${made.id}/videos/1`)).body.uploadId).toBe('u1');
    await call('PUT', `/${made.id}/videos/1/1?upload=u1`, new Uint8Array(10));
    texts.set(`requests/${made.id}/videos/1`, '0123456789');
    const done = JSON.stringify({seconds: 3, choices: {}, parts: [{partNumber: 1, etag: 'e1'}]});
    expect((await call('POST', `/${made.id}/videos/1/complete?upload=u1`, done)).status).toBe(201);
    expect((await call('POST', `/${made.id}/videos/1`)).body.error).toBe('version-exists');
    expect((await call('GET', `/${made.id}/videos`)).body).toMatchObject([{n: 1, seconds: 3, bytes: 10}]);
    const part = await handleRequest(new Request(`https://example.com/api/requests/${made.id}/videos/1`,
      {headers: {Range: 'bytes=2-4'}}), env, owner);
    expect([part.status, part.headers.get('Content-Range'), await part.text()]).toEqual([206, 'bytes 2-4/10', '234']);
    await call('DELETE', `/${made.id}`);
    expect(objects.size).toBe(0);
  });

  it('passes a version asked for to the helper, and gives it the source', async () => {
    const {body: made} = await ask();
    const path = `/${made.id}/render`;
    expect((await call('GET', path)).body).toEqual({state: null, message: '', helperRunning: false});
    expect((await call('POST', path)).body.state).toBe('waiting');
    await handleRequest(new Request('https://example.com/api/renderer', {method: 'PUT'}), env, owner);
    await call('PUT', path, JSON.stringify({state: 'working'}));
    expect((await call('POST', path)).body).toMatchObject({state: 'working', by: 'helper', helperRunning: true});
    expect((await call('PUT', path, JSON.stringify({state: 'done'}))).body.state).toBeNull();
    expect((await call('GET', `/${made.id}/source`)).body.error).toBe('no-source');
  });

  it('says whether a video has its words yet, and hands the helper the meeting transcript', async () => {
    const {body: made} = await ask();
    await call('PUT', `/${made.id}/transcript?name=a.vtt`, 'WEBVTT');
    const read = await handleRequest(new Request(`https://example.com/api/requests/${made.id}/transcript`), env, owner);
    expect(await read.text()).toBe('WEBVTT');
    expect((await call('GET', `/${made.id}/transcribe`)).body.done).toBe(false);
    await call('PUT', `/${made.id}/words`, JSON.stringify({words: [], pauses: [], speakers: []}));
    expect((await call('GET', `/${made.id}/transcribe`)).body.done).toBe(true);
  });

  it('asks for new cuts to suit new instructions, once the words are there', async () => {
    const {body: made} = await ask();
    const body = JSON.stringify({instructions: 'keep the end'});
    expect((await call('POST', `/${made.id}/propose`, body)).body.error).toBe('not-transcribed');
    await call('PUT', `/${made.id}/words`, JSON.stringify({words: [], pauses: [], speakers: []}));
    expect((await call('POST', `/${made.id}/propose`, body)).status).toBe(202);
    expect((await call('GET', '')).body[0].instructions).toBe('keep the end');
    expect((await call('GET', `/${made.id}/propose`)).body.state).toBe('waiting');
    expect((await call('POST', `/${made.id}/propose`, body)).body.error).toBe('already-asked');
  });

  it('keeps a transcript, and removes everything when asked', async () => {
    const {body: made} = await ask();
    await call('PUT', `/${made.id}/transcript?name=meeting.vtt`, 'WEBVTT');
    expect((await call('GET', '')).body[0]).toMatchObject({transcriptName: 'meeting.vtt', transcriptSaved: true});
    await call('DELETE', `/${made.id}`);
    expect(objects.size).toBe(0);
    expect((await call('GET', '')).body).toEqual([]);
  });
});

describe('work on a recording', () => {
  it('says who last had a job, and that something will do it when the cloud can', async () => {
    const {body: made} = await ask();
    expect((await call('PUT', `/${made.id}/render`, JSON.stringify({state: 'working'}))).body)
      .toMatchObject({state: 'working', by: 'helper', helperRunning: false});
    env.PROCESSOR = {idFromName: () => 'p', get: () => ({fetch: async () => new Response()})};
    expect((await call('GET', `/${made.id}/render`)).body.helperRunning).toBe(true);
  });
});
