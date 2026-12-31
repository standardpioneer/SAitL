/** The cloud processor with a pretend container, speech model and bucket. */
import {beforeEach, describe, expect, it} from 'vitest';
import {Processor, watch, type Container, type Task} from '../src/cloud';
import {ranAway} from '../../../../../render/speech.mjs';

let files: Map<string, string>;
let kept: Map<string, unknown>;
let alarms: number[];
let calls: string[];
let renderState: Record<string, unknown>;
let rows: {id: string; transcript_saved: number; topic: string; instructions: string | null}[];
let claudeSays: () => unknown;
let asked: {model: string; input: any; options: unknown}[];

const bucket = {
  get: async (key: string) => files.has(key)
    ? {text: async () => files.get(key)!, body: new Response(files.get(key)).body!, size: files.get(key)!.length}
    : null,
  put: async (key: string, value: ArrayBuffer) => void files.set(key, new TextDecoder().decode(value)),
  createMultipartUpload: async (key: string) => ({
    uploadPart: async (partNumber: number, value: ArrayBuffer) => {
      files.set(key, new TextDecoder().decode(value));
      return {partNumber, etag: 'e'};
    },
    complete: async () => ({size: files.get(key)!.length}),
  }),
};

const container: Container = {
  running: false,
  start() { this.running = true; },
  async destroy() { this.running = false; },
  getTcpPort: () => ({
    fetch: async (url: string, init?: RequestInit) => {
      const {pathname} = new URL(url);
      calls.push(`${init?.method ?? 'GET'} ${pathname}`);
      if (init?.body instanceof ReadableStream) await new Response(init.body).arrayBuffer();
      if (pathname === '/audio') {
        return Response.json({sourceSeconds: 40, pieces: [{from: 0, to: 20}, {from: 20, to: 40}], silences: [[5, 9]]});
      }
      if (pathname === '/changes') return Response.json([{from: 1, to: 2.5}, {from: 8, to: 9.5}]);
      if (pathname === '/render') return Response.json(renderState);
      return new Response('abc');
    },
  }),
};

const processor = () => new Processor({
  container,
  storage: {
    get: async <T>(key: string) => kept.get(key) as T | undefined,
    put: async (key, value) => void kept.set(key, value),
    delete: async (key) => kept.delete(key),
    getAlarm: async () => null,
    setAlarm: async (at) => void alarms.push(at),
  },
}, {
  STORAGE: bucket,
  AI: {run: async (model, input, options) => {
    if (!model.startsWith('anthropic/')) return {segments: [{words: [{word: ' um', start: 1}, {word: ' hello', start: 2}]}]};
    asked.push({model, input, options});
    return claudeSays();
  }},
  DB: {
    prepare: () => ({
      bind: (id: string) => ({first: async () => rows.find((row) => row.id === id) ?? null}),
      all: async () => ({results: rows}),
    }),
    // The intents: their collection version, then the ones in force.
    batch: async () => [
      {results: [{version: 3}]},
      {results: [{statement: 'Keep only the demo', related_to: '[]', finding: null}]},
    ],
  } as never,
});

const read = (name: string) => JSON.parse(files.get(`requests/a/${name}`) ?? 'null');
const write = (name: string, value: unknown) => files.set(`requests/a/${name}`, JSON.stringify(value));

beforeEach(() => {
  (globalThis as any).FixedLengthStream = class extends TransformStream { constructor() { super(); } };
  files = new Map([['requests/a/source', 'video']]);
  kept = new Map();
  alarms = [];
  calls = [];
  rows = [{id: 'a', transcript_saved: 0, topic: 'Deploying', instructions: 'Skip the start'}];
  asked = [];
  claudeSays = () => ({stop_reason: 'end_turn', content: [{type: 'text', text: JSON.stringify(
    {cuts: [{from: 0, to: 15, why: 'Before the demo', what: 'Greetings.'}], judgmentCalls: []})}]});
  container.running = false;
  renderState = {state: 'idle'};
  Object.assign(watch, {everyMs: 1, forMs: 5});
});

describe('cloud processing', () => {
  it('leaves the work to a Mac helper that is running', async () => {
    files.set('requests/renderer-seen', JSON.stringify({seenAt: Date.now()}));
    await processor().alarm();
    expect(calls).toEqual([]);
    expect(files.has('requests/a/words')).toBe(false);
  });

  it('transcribes a new upload, timing each word from the start of the recording', async () => {
    await processor().alarm();
    expect(read('words').words).toEqual([[1, 'um', 0], [2, 'hello', 0], [21, 'um', 0], [22, 'hello', 0]]);
    expect(read('words').pauses).toEqual([[5, 9]]);
    expect(read('cuts').cuts).toEqual([{from: 0, to: 15, why: 'Before the demo', what: 'Greetings.'}]);
    expect(read('cuts').pending).toBeUndefined();
    expect(read('transcribe')).toMatchObject({state: null, by: 'cloud'});
    expect(container.running).toBe(false);
  });

  it('asks Claude through the gateway with the topic, instructions and intents, and no tools', async () => {
    await processor().alarm();
    expect(asked[0]).toMatchObject({model: 'anthropic/claude-sonnet-5.6', options: {gateway: {id: 'default'}}});
    const prompt = asked[0].input.messages[0].content;
    for (const part of ['Deploying', 'Skip the start', 'Keep only the demo', 'um hello']) expect(prompt).toContain(part);
    expect(asked[0].input).not.toHaveProperty('tools');
  });

  it('keeps the transcript when Claude cannot be asked, and leaves the blocks for the Mac', async () => {
    claudeSays = () => ({stop_reason: 'refusal', content: []});
    await processor().alarm();
    expect(read('words').words).toHaveLength(4);
    expect(read('cuts')).toMatchObject({cuts: [], pending: true});
    expect(read('transcribe').state).toBeNull();
  });

  it('keeps blocks that are already there', async () => {
    write('cuts', {cuts: [{from: 1, to: 2}]});
    await processor().alarm();
    expect(read('cuts').cuts).toHaveLength(1);
    expect(asked).toHaveLength(0);
  });

  it('makes new cuts when asked, keeping the old list to show what changed', async () => {
    write('words', {sourceSeconds: 40, speakers: ['Dana'], pauses: [], words: [[1, 'hello', 0]]});
    write('cuts', {cuts: [{from: 20, to: 30, what: 'Lunch.'}]});
    write('propose', {state: 'waiting', message: ''});
    await processor().alarm();
    expect(read('cuts').cuts[0]).toMatchObject({from: 0, to: 15});
    expect(read('cuts').previous).toEqual([{from: 20, to: 30, what: 'Lunch.'}]);
    expect(asked[0].input.messages[0].content).toContain('20 to 30: Lunch.');
    expect(read('propose').state).toBeNull();
    expect(calls).toEqual([]);
  });

  it('looks at what changes on screen and keeps the steps Claude finds, before rendering', async () => {
    write('words', {sourceSeconds: 40, speakers: ['Dana'], pauses: [], words: [[1, 'click', 0]]});
    write('choices', {switched: {}, items: {0: 'cut'}, custom: [], note: ''});
    write('render', {state: 'waiting', message: ''});
    claudeSays = () => ({stop_reason: 'end_turn', content: [{type: 'text', text: '{"steps":[{"n":2,"what":"Click Save"}]}'}]});
    await processor().alarm();
    expect(read('steps').steps).toEqual([{from: 8, to: 9.5, what: 'Click Save'}]);
    expect(read('look').state).toBeNull();
    expect(asked[0].input.messages[0].content.filter((part: {type: string}) => part.type === 'image')).toHaveLength(4);
    expect(read('render').state).toBe('waiting');
  });

  it('looks under cuts made since, before making a video', async () => {
    write('words', {sourceSeconds: 40, speakers: ['Dana'], pauses: [], words: [[1, 'click', 0]]});
    write('steps', {steps: [], changes: [{from: 8, to: 9.5}], looked: []});
    write('choices', {switched: {}, items: {0: 'cut'}, custom: [], note: ''});
    write('render', {state: 'waiting', message: ''});
    claudeSays = () => ({stop_reason: 'end_turn', content: [{type: 'text', text: '{"steps":[{"n":1,"what":"Click Save"}]}'}]});
    await processor().alarm();
    expect(read('steps')).toEqual({changes: [{from: 8, to: 9.5}], looked: [8], steps: [{from: 8, to: 9.5, what: 'Click Save'}]});
    expect(read('render').state).toBe('waiting');
  });

  it('renders a version that was asked for and keeps the earlier one', async () => {
    write('words', {words: [], pauses: [], speakers: []});
    write('render', {state: 'waiting', message: ''});
    write('videos', [{n: 1, seconds: 5, bytes: 3}]);
    write('steps', {steps: []});
    renderState = {state: 'working'};
    await processor().alarm();
    expect((kept.get('task') as Task).started).toBe(true);
    expect(read('render')).toMatchObject({state: 'working', by: 'cloud'});
    renderState = {state: 'done', bytes: 3, seconds: 7, choices: {note: ''}};
    await processor().alarm();
    expect(read('videos').map((entry: {n: number}) => entry.n)).toEqual([1, 2]);
    expect(read('render').state).toBeNull();
    expect(kept.has('task')).toBe(false);
  });

  it('tries again when no container is to be had, then says why it failed', async () => {
    const start = container.start;
    container.start = () => { throw new Error('no container instance'); };
    for (let n = 0; n < 7; n++) await processor().alarm();
    expect(read('transcribe').state).toBe('working');
    await processor().alarm();
    expect(read('transcribe')).toMatchObject({state: 'failed', message: 'no container instance'});
    container.start = start;
  });

  it('notices a speech model stuck on one word', () => {
    expect(ranAway(Array(100).fill('uh'), 30)).toBe(true);
    expect(ranAway(['we', 'can', 'start', 'now'], 30)).toBe(false);
  });
});
