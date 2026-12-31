/** The intents about the video that is made, the app behind the screens, and what is not built. */
import {execFileSync} from 'node:child_process';
import {existsSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import {describe, expect, it} from 'vitest';
import {handleRequest, type WorkerEnv} from '../../../services/workers/companion-api/src/worker';
// @ts-expect-error: plain JavaScript run on the Mac.
import {transcribe} from '../../../../render/transcribe.mjs';
import {Processor} from '../../../services/workers/companion-api/src/cloud';
import {ids, intent} from './intents';
import {brightest, digest, folder, heard, make, record, sound} from './video';

/** Three words, each a tone, with an "um" in the middle that is removed by default. */
const tones = [{from: 0.5, to: 1.5, hz: 400}, {from: 2, to: 2.5, hz: 900}, {from: 3, to: 4, hz: 1600}];
const spoken = {sourceSeconds: 5, speakers: ['Dana'], pauses: [], words: [[0.5, 'open', 0], [2, 'um', 0], [3, 'settings', 0]]};

describe(intent('5646ed60'), () => {
  it('leaves out what the editor strikes through, and keeps the rest', () => {
    const {video} = make(record(5, tones), spoken);
    expect(heard(video, 900)).toBeLessThan(0.05);
    expect(heard(video, 400)).toBeGreaterThan(0.95);
    expect(heard(video, 1600)).toBeGreaterThan(0.95);
  });
  it('leaves out a very short "um" between kept words', () => {
    const source = record(5, [{from: 0.5, to: 2.02, hz: 400}, {from: 2.02, to: 2.14, hz: 900}, {from: 2.14, to: 4, hz: 1600}]);
    const {video} = make(source, {...spoken, words: [[0.5, 'open', 0], [2.02, 'um', 0], [2.14, 'settings', 0]]});
    expect(heard(video, 900)).toBeLessThan(0.06);
  });
  it('keeps a very short word that I kept inside a removed block', () => {
    const source = record(5, [{from: 2, to: 2.12, hz: 900}]);
    const transcript = {...spoken, words: [[0.5, 'open', 0], [1.5, 'so', 0], [2, 'a', 0], [2.12, 'thing', 0], [4, 'then', 0]]};
    const {video} = make(source, transcript, {switched: {}, items: {'2': 'keep'}, custom: [], note: ''}, [{from: 1.5, to: 4}]);
    expect(heard(video, 900)).toBeGreaterThan(0.08);
  });
});

describe(intent('377adf79'), () => {
  it('keeps the soft start of a word that follows a removed one', () => {
    const source = record(5, [...tones.slice(0, 2), {from: 2.5, to: 2.62, hz: 1200, level: 0.02}, {from: 2.62, to: 4, hz: 1600}]);
    const {video} = make(source, {...spoken, words: [[0.5, 'open', 0], [2, 'um', 0], [2.5, 'settings', 0]]});
    expect(heard(video, 1200)).toBeGreaterThanOrEqual(0.11);
  });
});

describe(intent('377adf79'), () => {
  it('keeps the soft end of a word that comes before a removed one', () => {
    const source = record(5, [{from: 0.5, to: 1.88, hz: 400}, {from: 1.88, to: 2, hz: 1200, level: 0.02}, ...tones.slice(1)]);
    expect(heard(make(source, spoken).video, 1200)).toBeGreaterThanOrEqual(0.11);
  });
});

describe(intent('2bb86403'), () => {
  it('joins the sound without a click', () => {
    const source = record(5, [{from: 0, to: 5, hz: 400}]);
    const step = (file: string) => sound(file).reduce((most, value, i, all) => Math.max(most, i ? Math.abs(value - all[i - 1]) : 0), 0);
    expect(step(make(source, spoken).video)).toBeLessThan(step(source) * 1.5);
  });
});

describe(intent('79784eb1'), () => {
  /** The picture turns white at "um", so it shows whether that moment's picture was kept. */
  const flash = () => record(5, tones, [2.1, 2.4]);
  const byHand = (...indices: number[]) =>
    ({switched: {}, items: Object.fromEntries(indices.map((i) => [i, 'cut'])), custom: [], note: ''});

  it('keeps the picture, without the sound, when I remove a single word', () => {
    const {video, seconds} = make(flash(), spoken);
    expect(brightest(video)).toBeGreaterThan(200);
    expect(heard(video, 900)).toBeLessThan(0.05);
    expect(seconds).toBe(5);
  });
  it('cuts picture and sound of a suggested block I remove', () => {
    const {video} = make(flash(), spoken, null, [{from: 2, to: 3}]);
    expect(brightest(video)).toBeLessThan(100);
  });
  it('cuts picture and sound of a whole turn I remove', () => {
    const words = [[0.5, 'open', 0], [2, 'go', 1], [2.5, 'on', 1], [3, 'settings', 0]];
    const {video} = make(flash(), {...spoken, speakers: ['Dana', 'Sam'], words}, byHand(1, 2));
    expect(brightest(video)).toBeLessThan(100);
  });
  it('cuts picture and sound of a long stretch I highlight, and not of a short one', () => {
    const source = record(12, [], [2.1, 2.4]);
    const words = [[0.5, 'open', 0], [2, 'the', 0], [4, 'old', 0], [7.5, 'menu', 0], [10, 'now', 0]];
    const long = {...spoken, sourceSeconds: 12, words};
    expect(brightest(make(source, long, byHand(1, 2)).video)).toBeLessThan(100);
    expect(brightest(make(source, long, byHand(1)).video)).toBeGreaterThan(200);
  });
});

describe(intent('db223eff'), () => {
  it('keeps what I marked to be kept, although its block is removed', () => {
    const saved = {switched: {}, items: {'0': 'keep'}, custom: [], note: ''};
    expect(heard(make(record(5, tones), spoken, saved, [{from: 0, to: 2}]).video, 400)).toBeGreaterThan(0.95);
  });
});

describe(intent('2c038883'), () => {
  it('leaves the source file as it was', () => {
    const source = record(5, tones);
    const before = digest(source);
    make(source, spoken);
    expect(digest(source)).toBe(before);
  });
});

describe(intent('6a67d904'), () => {
  it('turns real speech with no transcript into words and a video', async () => {
    const work = folder();
    const file = join(work, 'talk.mov');
    execFileSync('say', ['-o', join(work, 'talk.aiff'), 'Open the settings page, and then click the save button.']);
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=black:s=160x90:r=25', '-i', join(work, 'talk.aiff'),
      '-shortest', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'pcm_s16le', file]);
    const transcript = await transcribe(file, '');
    expect(transcript.words.map((word: unknown[]) => word[1]).join(' ')).toMatch(/settings/i);
    expect(existsSync(make(file, transcript).video)).toBe(true);
  });
});

/** The API against its real migrations in SQLite, with a pretend bucket. */
async function app() {
  const {DatabaseSync} = await import('node:sqlite');
  const sqlite = new DatabaseSync(':memory:');
  for (const file of ['0005_requests.sql', '0006_instructions.sql']) {
    sqlite.exec(readFileSync(new URL(`../../../services/workers/companion-api/migrations/${file}`, import.meta.url), 'utf8'));
  }
  const statement = (sql: string, values: any[] = []): any => {
    const rows = () => ({success: true, results: sqlite.prepare(sql).all(...values)});
    return {
      rows, bind: (...bound: any[]) => statement(sql, bound),
      first: async () => sqlite.prepare(sql).get(...values) ?? null, all: async () => rows(),
      run: async () => ({success: true, meta: sqlite.prepare(sql).run(...values)}),
    };
  };
  const objects = new Map<string, string>();
  const upload = (key: string) => ({
    uploadId: 'u1', abort: async () => {},
    uploadPart: async (partNumber: number) => ({partNumber, etag: 'e'}),
    complete: async () => { objects.set(key, ''); return {size: 10}; },
  });
  const env = {
    ALLOWED_USERS: 'owner@example.com',
    DB: {prepare: (sql: string) => statement(sql), batch: async (all: any[]) => all.map((one) => one.rows())},
    STORAGE: {
      createMultipartUpload: async (key: string) => upload(key), resumeMultipartUpload: upload,
      put: async (key: string, value: ArrayBuffer | string) => objects.set(key, typeof value === 'string' ? value : new TextDecoder().decode(value)),
      get: async (key: string) => (objects.has(key) ? {text: async () => objects.get(key)!, body: null} : null),
      delete: async (key: string) => objects.delete(key),
    },
    PROCESSOR: {idFromName: () => 'p', get: () => ({fetch: async () => new Response()})},
  } as unknown as WorkerEnv;
  const context = {access: {getIdentity: async () => ({email: 'owner@example.com'})}};
  const call = async (method: string, path: string, body?: BodyInit) => {
    const response = await handleRequest(new Request(`https://example.com/api/requests${path}`, {method, body}), env, context);
    return {status: response.status, body: (await response.json()) as any};
  };
  const {body} = await call('POST', '', JSON.stringify({topic: 'Deploying', videoName: 'a.mp4', videoSize: 10}));
  await call('PUT', `/${body.id}/parts/1`, new Uint8Array(10));
  await call('POST', `/${body.id}/complete`);
  return {call, id: body.id as string};
}

describe(intent('20ce40b5'), () => {
  it('refuses to write a video version that already exists', async () => {
    const {call, id} = await app();
    await call('POST', `/${id}/videos/1`);
    await call('PUT', `/${id}/videos/1/1?upload=u1`, new Uint8Array(10));
    await call('POST', `/${id}/videos/1/complete?upload=u1`, JSON.stringify({seconds: 3, choices: {}, parts: [{partNumber: 1, etag: 'e'}]}));
    expect((await call('POST', `/${id}/videos/1`)).body.error).toBe('version-exists');
  });
});

describe(intent('484f874c'), () => {
  it('makes no video until asked, and then needs nothing reviewed', async () => {
    const {call, id} = await app();
    expect((await call('GET', `/${id}/render`)).body.state).toBeNull();
    expect((await call('POST', `/${id}/render`)).body.state).toBe('waiting');
  });
});

describe(intent('4c71267a'), () => {
  it('accepts a video request when no computer of mine is running', async () => {
    const {call, id} = await app();
    expect((await call('POST', `/${id}/render`)).body).toMatchObject({state: 'waiting', helperRunning: true});
  });
  it.todo('works from a phone, for the operations that suit one (not yet listed)');
});

describe(intent('9accd6a0'), () => {
  it('has something that imports Zoom recordings each night', () => {
    expect(existsSync(new URL('../../../services/workers/companion-api/src/zoom.ts', import.meta.url)), 'not built').toBe(true);
  });
});

describe('every intent', () => {
  it('has a test', () => {
    const source = ['product', 'editor', 'claude'].map((name) => readFileSync(new URL(`./${name}.intent.ts`, import.meta.url), 'utf8')).join('');
    expect(ids.filter((id) => !source.includes(`intent('${id}')`))).toEqual([]);
  });
});

/** The cloud processor on one transcribed recording, noting what it takes on. */
async function takenOn(files: Record<string, object>): Promise<string | undefined> {
  const stored = new Map(Object.entries(files).map(([name, value]) => [`requests/a/${name}`, JSON.stringify(value)]));
  let task: {kind: string} | undefined;
  const get = async (key: string) => (stored.has(key) ? {text: async () => stored.get(key)!} : null);
  await new Processor({
    storage: {
      get: async () => undefined, put: async (_: string, value: unknown) => { task ??= value as {kind: string}; },
      delete: async () => true, getAlarm: async () => null, setAlarm: async () => {},
    },
  } as never, {
    STORAGE: {get, put: async () => {}},
    DB: {prepare: () => ({all: async () => ({results: [{id: 'a'}]}), bind: () => ({first: async () => null})})},
  } as never).alarm();
  return task?.kind;
}

describe(intent('7b3dcd1b'), () => {
  const transcribed = {words: {...spoken, pauses: []}, cuts: {cuts: []}};
  it('does not check the screen until a video is asked for', async () => {
    expect(await takenOn(transcribed)).toBeUndefined();
  });
  it('makes the video without checking it', async () => {
    expect(await takenOn({...transcribed, render: {state: 'waiting'}})).toBe('render');
  });
});

describe(intent('830800d8'), () => {
  it('is built', () => {
    expect(existsSync(join(__dirname, '../../../services/workers/companion-api/src/zoom.ts')), 'not built').toBe(true);
  });
});
