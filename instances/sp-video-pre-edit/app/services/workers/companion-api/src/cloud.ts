/**
 * Transcribes and renders in Cloudflare, when no Mac helper is running to do it. A Durable Object takes
 * one job at a time: its container does what needs ffmpeg, Workers AI turns sound into words, and Claude,
 * reached through AI Gateway, proposes blocks to leave out. The container is given the recording and
 * nothing else, and is stopped when there is nothing left to do. Claude is given no tools.
 */
import {promptFor, proposalFrom, schema, system, type Cut, type Transcript} from '../../../../../render/proposal.mjs';
import {unchecked} from '../../../../../render/pending.mjs';
import {BATCH, judge, schema as stepsSchema, system as stepsSystem} from '../../../../../render/steps.mjs';
import {assemble, cuesFrom, PROMPT, ranAway} from '../../../../../render/speech.mjs';
import type {D1Database} from './d1';
import {activeIntents} from './intents';
import {
  helperRunning, PART_BYTES, readJson, saveJson, storedKey, transcriptKey, versionKey, versions, videoKey,
  type Job, type UploadedPart, type VideoBucket,
} from './requests';

const MODEL = '@cf/openai/whisper-large-v3-turbo';
export const BLOCKS_MODEL = 'anthropic/claude-sonnet-5.6';
/** Cloudflare creates this AI Gateway on the first call. */
const gateway = {id: 'default'};
const AT_ONCE = 6;
/**
 * An idle Durable Object is put away, and its container with it, so a render is watched without a break.
 * The watch is handed on to a fresh alarm before the limit on one alarm's time.
 */
export const watch = {everyMs: 5_000, forMs: 10 * 60_000};
const RETRY_MS = 30_000;
const ATTEMPTS = 8;

export interface ProcessorNamespace {
  idFromName(name: string): unknown;
  get(id: unknown): {fetch(url: string): Promise<Response>};
}

/** Wakes the processor. A failure is left for the schedule to make good. */
export async function kickProcessor(namespace?: ProcessorNamespace): Promise<void> {
  if (!namespace) return;
  try {
    await namespace.get(namespace.idFromName('processor')).fetch('https://processor/kick');
  } catch (error) {
    console.error('Could not wake the processor', error);
  }
}

export interface Container {
  running: boolean;
  start(options?: {enableInternet?: boolean}): void;
  destroy(): Promise<void>;
  getTcpPort(port: number): {fetch(url: string, init?: RequestInit): Promise<Response>};
}

export interface ProcessorState {
  container?: Container;
  storage: {
    get<T>(key: string): Promise<T | undefined>;
    put(key: string, value: unknown): Promise<void>;
    delete(key: string): Promise<unknown>;
    getAlarm(): Promise<number | null>;
    setAlarm(at: number): Promise<void>;
  };
}

export interface ProcessorEnv {
  DB: D1Database;
  STORAGE: unknown;
  AI: {run(model: string, input: Record<string, unknown>, options?: {gateway: {id: string}}): Promise<unknown>};
}

type Steps = Parameters<typeof unchecked>[3];

interface Looking {
  id: string;
  changes: {from: number; to: number}[];
  todo: {from: number; to: number}[];
  looked: number[];
  steps: Steps['steps'];
  next: number;
}

interface Recording {
  id: string;
  transcript_saved: number;
  topic: string;
  instructions: string | null;
}

export interface Task {
  id: string;
  kind: 'transcribe' | 'render' | 'propose' | 'look';
  attempts: number;
  /** Set once the container has been given a render, which is then only watched. */
  started?: boolean;
}

export class Processor {
  private readonly ctx: ProcessorState;
  private readonly env: ProcessorEnv;

  constructor(ctx: ProcessorState, env: ProcessorEnv) {
    this.ctx = ctx;
    this.env = env;
  }

  async fetch(): Promise<Response> {
    const due = await this.ctx.storage.getAlarm();
    if (due === null || due > Date.now() + 1000) await this.ctx.storage.setAlarm(Date.now());
    return new Response(null, {status: 202});
  }

  async alarm(): Promise<void> {
    const task = (await this.ctx.storage.get<Task>('task')) ?? (await this.next());
    if (!task) {
      if (this.ctx.container?.running) await this.ctx.container.destroy();
      return;
    }
    await this.ctx.storage.put('task', task);
    try {
      // A recording deleted while it was being worked on is dropped.
      const row = await this.env.DB.prepare('SELECT id, transcript_saved, topic, instructions FROM edit_requests WHERE id = ?')
        .bind(task.id).first<Recording>();
      if (!row) return await this.finish(null);
      await this.claim(task);
      if (task.kind === 'transcribe') {
        await this.transcribe(row);
        await this.finish(task);
      } else if (task.kind === 'look') {
        await this.look(row);
      } else if (task.kind === 'propose') {
        await this.proposeAgain(row);
        await this.finish(task);
      } else {
        if (!task.started) {
          await this.startRender(row);
          await this.ctx.storage.put('task', {...task, started: true});
        }
        await this.watchRender({...task, started: true});
      }
    } catch (error) {
      console.error(`Could not ${task.kind} ${task.id}`, error);
      const message = String((error as Error).message).slice(0, 500);
      // A container is not always to be had at the first asking.
      if (task.attempts + 1 < ATTEMPTS) {
        await this.ctx.storage.put('task', {...task, attempts: task.attempts + 1, started: false});
        await this.ctx.storage.setAlarm(Date.now() + RETRY_MS);
      } else await this.finish(task, message);
    }
  }

  private get bucket(): VideoBucket {
    return this.env.STORAGE as VideoBucket;
  }

  /** The oldest job there is. The Mac, when its helper is running, is left to do them all. */
  private async next(): Promise<Task | null> {
    if (await helperRunning(this.bucket)) return null;
    const {results} = await this.env.DB
      .prepare(`SELECT id, transcript_saved FROM edit_requests WHERE status = 'ready' ORDER BY created_at, id`)
      .all<Recording>();
    for (const {id} of results ?? []) {
      const transcribe = await readJson<Job>(this.bucket, storedKey(id, 'transcribe'));
      if (transcribe?.state !== 'failed' && !(await this.bucket.get(storedKey(id, 'words')))) {
        return {id, kind: 'transcribe', attempts: 0};
      }
      const propose = await readJson<Job>(this.bucket, storedKey(id, 'propose'));
      if (propose?.state === 'waiting' || propose?.state === 'working') return {id, kind: 'propose', attempts: 0};
      const look = await readJson<Job>(this.bucket, storedKey(id, 'look'));
      if (look?.state !== 'failed' && !(await this.bucket.get(storedKey(id, 'steps')))) {
        return {id, kind: 'look', attempts: 0};
      }
      const render = await readJson<Job>(this.bucket, storedKey(id, 'render'));
      // "working" here means a job that was cut short, by this or by a helper since stopped.
      if (render?.state === 'waiting' || render?.state === 'working') {
        // Cuts made since the picture was looked at are looked at before the video is made.
        const again = look?.state !== 'failed' && (await this.toLookAt(id)).length > 0;
        return {id, kind: again ? 'look' : 'render', attempts: 0};
      }
    }
    return null;
  }

  private async claim(task: Task): Promise<void> {
    await saveJson(this.bucket, storedKey(task.id, task.kind),
      {state: 'working', message: '', by: 'cloud', at: Date.now()} satisfies Job);
  }

  private async finish(task: Task | null, problem?: string): Promise<void> {
    if (task) {
      await saveJson(this.bucket, storedKey(task.id, task.kind),
        {state: problem ? 'failed' : null, message: problem ?? '', by: 'cloud', at: Date.now()} satisfies Job);
    }
    await this.ctx.storage.delete('task');
    if (this.ctx.container?.running) await this.ctx.container.destroy();
    await this.ctx.storage.setAlarm(Date.now());
  }

  /** Asks the container, waiting for it to start listening if need be. */
  private async ask(path: string, init?: RequestInit): Promise<Response> {
    const response = await this.ctx.container!.getTcpPort(8080).fetch(`http://container${path}`, init);
    if (!response.ok) throw new Error(`The container answered ${response.status}: ${(await response.text()).slice(0, 300)}`);
    return response;
  }

  /** Starts a fresh container and gives it the recording. */
  private async load(id: string): Promise<void> {
    const container = this.ctx.container;
    if (!container) throw new Error('No container is set up.');
    if (container.running) await container.destroy();
    container.start({enableInternet: false});
    for (let attempt = 0; ; attempt++) {
      try {
        await (await this.ask('/render')).text();
        break;
      } catch (error) {
        if (attempt >= 120) throw error;
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
    }
    const source = await this.bucket.get(videoKey(id));
    if (!source) throw new Error('The recording is not in storage.');
    const size = (source as unknown as {size: number}).size;
    // The length has to be known up front to send a stream as a request body.
    const Fixed = (globalThis as unknown as {FixedLengthStream: new (length: number) => TransformStream})
      .FixedLengthStream;
    const body = source.body.pipeThrough(new Fixed(size));
    await (await this.ask('/source', {method: 'PUT', body, duplex: 'half'} as RequestInit)).text();
  }

  private async transcribe(row: Recording): Promise<void> {
    await this.load(row.id);
    const audio = (await (await this.ask('/audio', {method: 'POST'})).json()) as {
      sourceSeconds: number;
      pieces: {from: number; to: number}[];
      silences: [number, number][];
    };
    const heard: {at: number; text: string}[][] = [];
    let next = 0;
    const worker = async () => {
      while (next < audio.pieces.length) {
        const i = next++;
        const {from, to} = audio.pieces[i];
        const sound = base64(await (await this.ask(`/audio/${i}`)).arrayBuffer());
        heard[i] = (await this.listen(sound, to - from)).map(({at, text}) => ({at: from + at, text}));
      }
    };
    await Promise.all(Array.from({length: AT_ONCE}, worker));

    const zoom = row.transcript_saved ? await this.bucket.get(transcriptKey(row.id)) : null;
    const transcript = assemble({
      sourceSeconds: audio.sourceSeconds,
      cues: cuesFrom(zoom ? await zoom.text() : ''),
      spoken: heard.flat(),
      silences: audio.silences,
    });
    // Blocks first, so that they are there when the words appear on screen.
    await this.proposeBlocks(row, transcript);
    await saveJson(this.bucket, storedKey(row.id, 'words'), transcript);
  }

  /**
   * Blocks already there are left alone, as choices already made refer to them. If Claude cannot be
   * asked, the transcript is still kept, and the list is marked for the Mac helper to fill.
   */
  private async proposeBlocks(row: Recording, transcript: Transcript): Promise<void> {
    const key = storedKey(row.id, 'cuts');
    const existing = await readJson<{pending?: boolean}>(this.bucket, key);
    if (existing && !existing.pending) return;
    try {
      await saveJson(this.bucket, key, await this.askClaude(row, transcript));
    } catch (error) {
      console.error(`Could not propose blocks for ${row.id}`, error);
      await saveJson(this.bucket, key, {
        sourceSeconds: transcript.sourceSeconds, cuts: [], words: [], pending: true,
        judgmentCalls: [`No blocks such as chit-chat could be proposed yet: ${
          String((error as Error).message).slice(0, 200)}. The Mac helper adds them when it next runs.`],
      });
    }
  }

  /** Cuts to suit what is now described. The list they replace is kept, to show what changed. */
  private async proposeAgain(row: Recording): Promise<void> {
    const transcript = await readJson<Transcript>(this.bucket, storedKey(row.id, 'words'));
    if (!transcript) throw new Error('There is no word-timed transcript for this video.');
    const key = storedKey(row.id, 'cuts');
    const previous = (await readJson<{cuts: Cut[]}>(this.bucket, key))?.cuts ?? [];
    await saveJson(this.bucket, key, {...(await this.askClaude(row, transcript, previous)), previous});
  }

  private async askClaude(row: Recording, transcript: Transcript, previous?: Cut[]) {
    const {intents} = await activeIntents(this.env.DB);
    const prompt = promptFor(transcript, {
      topic: row.topic,
      instructions: row.instructions,
      intents: intents.map((intent) => intent.statement),
      previous,
    });
    return proposalFrom(await this.answer(system, prompt, schema), transcript.sourceSeconds);
  }

  private async found(id: string): Promise<{words: Transcript | null; cuts: Cut[]; choices: never; list: Steps | null}> {
    const read = <T>(name: string) => readJson<T>(this.bucket, storedKey(id, name));
    const [words, cuts, choices, list] = await Promise.all(
      [read<Transcript>('words'), read<{cuts: Cut[]}>('cuts'), read<never>('choices'), read<Steps>('steps')]);
    return {words, cuts: cuts?.cuts ?? [], choices: choices as never, list};
  }

  /** The screen changes under the cuts that have not been looked at, for a video already looked at once. */
  private async toLookAt(id: string): Promise<{from: number; to: number}[]> {
    const {words, cuts, choices, list} = await this.found(id);
    return words && list ? unchecked(words, cuts, choices, list) : [];
  }

  /**
   * Looks at what changes on screen under the cuts, keeping what has been found, so that a long recording
   * can be handed on to a fresh alarm part way through.
   */
  private async look(row: Recording): Promise<void> {
    const {words, cuts, choices, list} = await this.found(row.id);
    if (!words) throw new Error('There is no word-timed transcript for this video.');
    await this.load(row.id);
    const saved = await this.ctx.storage.get<Looking>('looking');
    let looking = saved?.id === row.id ? saved : null;
    if (!looking) {
      const changes = list
        ? list.changes ?? []
        : ((await (await this.ask('/changes')).json()) as {from: number; to: number}[]);
      const known = list ?? {steps: [], changes, looked: []};
      looking = {id: row.id, changes, todo: unchecked(words, cuts, choices, known),
        looked: known.looked ?? [], steps: known.steps, next: 0};
    }
    const until = Date.now() + watch.forMs;
    while (looking.next < looking.todo.length) {
      if (Date.now() >= until) return this.ctx.storage.setAlarm(Date.now());
      const some = looking.todo.slice(looking.next, looking.next + BATCH * 4);
      const steps = await judge(some.map((change) => ({...change})), {
        topic: row.topic,
        words: words.words,
        picturesOf: async ({from, to}: {from: number; to: number}) =>
          Promise.all([from, to].map(async (at) => (await this.ask(`/picture?at=${at}`)).text())),
        ask: (content: unknown) => this.answer(stepsSystem, content, stepsSchema),
      });
      looking = {...looking, next: looking.next + some.length, steps: [...looking.steps, ...steps],
        looked: [...looking.looked, ...some.map(({from}) => from)]};
      await this.ctx.storage.put('looking', looking);
      await this.claim({id: row.id, kind: 'look', attempts: 0});
    }
    await saveJson(this.bucket, storedKey(row.id, 'steps'), {
      changes: looking.changes, looked: looking.looked, steps: [...looking.steps].sort((a, b) => a.from - b.from),
    });
    await this.ctx.storage.delete('looking');
    await this.finish({id: row.id, kind: 'look', attempts: 0});
  }

  /** One question to Claude, answered in the shape asked for. */
  private async answer(instructions: string, content: unknown, shape: object): Promise<never> {
    const answer = (await this.env.AI.run(BLOCKS_MODEL, {
      max_tokens: 16000,
      system: instructions,
      messages: [{role: 'user', content}],
      output_config: {effort: 'medium', format: {type: 'json_schema', schema: shape}},
    }, {gateway})) as {stop_reason?: string; content?: {type: string; text?: string}[]};
    if (answer.stop_reason !== 'end_turn') throw new Error(`Claude stopped early: ${answer.stop_reason}`);
    return JSON.parse(answer.content?.find((block) => block.type === 'text')?.text ?? '') as never;
  }

  private async listen(audio: string, seconds: number): Promise<{at: number; text: string}[]> {
    const run = async (options: Record<string, unknown>) => {
      const answer = (await this.env.AI.run(MODEL, {audio, language: 'en', initial_prompt: PROMPT, ...options})) as {
        segments?: {words?: {word: string; start: number}[]}[];
      };
      return (answer.segments ?? []).flatMap((segment) => segment.words ?? [])
        .map((word) => ({at: word.start, text: word.word.trim()}));
    };
    const words = await run({});
    if (!ranAway(words.map((word) => word.text), seconds)) return words;
    return run({condition_on_previous_text: false, vad_filter: true});
  }

  private async startRender(row: Recording): Promise<void> {
    await this.load(row.id);
    const read = (name: string) => readJson(this.bucket, storedKey(row.id, name));
    const [transcript, cuts, choices, steps] = await Promise.all(['words', 'cuts', 'choices', 'steps'].map(read));
    if (!transcript) throw new Error('There is no word-timed transcript for this video.');
    await (await this.ask('/render', {method: 'POST', body: JSON.stringify({transcript, cuts, choices, steps})})).text();
  }

  private async watchRender(task: Task): Promise<void> {
    const until = Date.now() + watch.forMs;
    let render: {state: string; message?: string; bytes: number; seconds: number; choices: unknown};
    for (;;) {
      if (!this.ctx.container?.running) throw new Error('The container stopped during the render.');
      render = (await (await this.ask('/render')).json()) as typeof render;
      if (render.state !== 'working') break;
      if (Date.now() >= until) return this.ctx.storage.setAlarm(Date.now());
      await this.claim(task);
      await new Promise((resolve) => setTimeout(resolve, watch.everyMs));
    }
    // ffmpeg would fail the same way again, so this is not tried twice.
    if (render.state === 'failed') return this.finish(task, render.message);
    if (render.state !== 'done') throw new Error('The container lost the render.');

    const list = await versions(this.bucket, {id: task.id});
    const n = Math.max(0, ...list.map((entry) => entry.n)) + 1;
    const upload = await this.bucket.createMultipartUpload(versionKey(task.id, n));
    const parts: UploadedPart[] = [];
    for (let from = 0; from < render.bytes; from += PART_BYTES) {
      const to = Math.min(render.bytes, from + PART_BYTES);
      const bytes = await (await this.ask(`/video?from=${from}&to=${to}`)).arrayBuffer();
      parts.push(await upload.uploadPart(parts.length + 1, bytes));
    }
    const {size} = await upload.complete(parts);
    await saveJson(this.bucket, storedKey(task.id, 'videos'), [
      ...list,
      {n, seconds: render.seconds, bytes: size, createdAt: new Date().toISOString(), choices: render.choices},
    ]);
    await this.finish(task);
  }
}

function base64(bytes: ArrayBuffer): string {
  const view = new Uint8Array(bytes);
  let binary = '';
  for (let at = 0; at < view.length; at += 0x8000) binary += String.fromCharCode(...view.subarray(at, at + 0x8000));
  return btoa(binary);
}
