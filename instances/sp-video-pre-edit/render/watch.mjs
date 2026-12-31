/**
 * The helper for what a Cloudflare Worker cannot do. It runs on a Mac, transcribes each new upload
 * word by word, has Claude propose what to leave out, and renders the versions asked for, one job at a time.
 *
 *   node render/watch.mjs [--with-app] [--api http://localhost:8888]
 */
import {spawn} from 'node:child_process';
import {createWriteStream, existsSync, mkdirSync, renameSync, statSync} from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {fileURLToPath} from 'node:url';
import {proposeBlocks} from './blocks.mjs';
import {transcribe} from './transcribe.mjs';
import {findSteps} from './look.mjs';

const args = process.argv.slice(2);
const api = args.includes('--api') ? args[args.indexOf('--api') + 1] : 'http://localhost:8888';
const sources = join(homedir(), '.cache', 'sp-video-pre-edit');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

if (args.includes('--with-app')) {
  const app = spawn('pnpm', ['dev'], {cwd: fileURLToPath(new URL('../app', import.meta.url)), stdio: 'inherit'});
  app.on('exit', (code) => process.exit(code ?? 1));
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { app.kill(signal); process.exit(0); });
}

async function call(path, init) {
  const response = await fetch(`${api}/api/${path}`, init);
  if (!response.ok) throw new Error(`${path} answered ${response.status}`);
  return response;
}
const put = (path, body) => call(path, {method: 'PUT', body: JSON.stringify(body)});

/** The recording as it was uploaded, fetched once and kept for later versions. */
async function source(request) {
  mkdirSync(sources, {recursive: true});
  const file = join(sources, request.id);
  if (existsSync(file) && statSync(file).size === request.videoSize) return file;
  const response = await call(`requests/${request.id}/source`);
  await pipeline(Readable.fromWeb(response.body), createWriteStream(`${file}.part`));
  renameSync(`${file}.part`, file);
  return file;
}

function render(id, file) {
  return new Promise((resolve, reject) => {
    const script = fileURLToPath(new URL('./render.mjs', import.meta.url));
    const child = spawn(process.execPath, [script, id, file, api], {stdio: ['ignore', 'inherit', 'pipe']});
    let problem = '';
    child.stderr.on('data', (chunk) => { process.stderr.write(chunk); problem = (problem + chunk).slice(-2000); });
    child.on('exit', (code) => {
      const line = problem.split('\n').find((text) => /Error/.test(text));
      if (code === 0) resolve(); else reject(new Error(line ?? `The render stopped with code ${code}.`));
    });
  });
}

/** Cuts that are already there are left alone: choices already made refer to them by position. */
async function blocks(request, transcript) {
  const path = `requests/${request.id}/cuts`;
  const existing = await (await call(path)).json();
  if (existing && !existing.pending) return;
  let proposed;
  try {
    const {intents} = await (await call('intents')).json();
    proposed = await proposeBlocks(transcript, {
      topic: request.topic,
      instructions: request.instructions,
      intents: intents.filter((intent) => intent.status === 'active').map((intent) => intent.statement),
    });
  } catch (error) {
    console.error(error);
    proposed = {sourceSeconds: transcript.sourceSeconds, cuts: [], words: [], judgmentCalls: [
      /authenticat/i.test(error.message)
        ? 'No blocks such as chit-chat were proposed: the claude command on the Mac is not signed in.'
        : `No blocks such as chit-chat could be proposed for this video: ${String(error.message).slice(0, 200)}`]};
  }
  await put(path, proposed);
}

/**
 * Looks at the picture under the cuts for steps that must stay. "again" is for a video about to be made,
 * when cuts made since the last look may need one. Otherwise a video is looked at once, and not retried.
 */
async function look(request, again = false) {
  const path = `requests/${request.id}/look`;
  const job = await (await call(path)).json();
  if (heldByCloud(job) || (!again && (job.done || job.state === 'failed'))) return;
  const read = async (name) => (await call(`requests/${request.id}/${name}`)).json();
  const [transcript, cuts, choices, list] = await Promise.all(['words', 'cuts', 'choices', 'steps'].map(read));
  if (!transcript) return;
  try {
    if (!list) await put(path, {state: 'working'});
    const found = await findSteps(await source(request),
      {topic: request.topic, transcript, cuts: cuts?.cuts ?? [], choices, list});
    if (!found) return;
    await put(`requests/${request.id}/steps`, found);
    await put(path, {state: 'done'});
  } catch (error) {
    console.error(error);
    await put(path, {state: 'failed', message: String(error.message).slice(0, 500)});
  }
}

/** New cuts to suit what is now described. The list they replace is kept, to show what changed. */
async function proposeAgain(request) {
  const path = `requests/${request.id}/propose`;
  const job = await (await call(path)).json();
  if ((job.state !== 'waiting' && job.state !== 'working') || heldByCloud(job)) return;
  await put(path, {state: 'working'});
  try {
    const previous = (await (await call(`requests/${request.id}/cuts`)).json())?.cuts ?? [];
    const {intents} = await (await call('intents')).json();
    const proposed = await proposeBlocks(await (await call(`requests/${request.id}/words`)).json(), {
      topic: request.topic,
      instructions: request.instructions,
      intents: intents.filter((intent) => intent.status === 'active').map((intent) => intent.statement),
      previous,
    });
    await put(`requests/${request.id}/cuts`, {...proposed, previous});
    await put(path, {state: 'done'});
  } catch (error) {
    console.error(error);
    await put(path, {state: 'failed', message: String(error.message).slice(0, 500)});
  }
}

/** A container in Cloudflare has this job and has said so lately. */
const heldByCloud = ({state, by, at}) => state === 'working' && by === 'cloud' && Date.now() - at < 30 * 60_000;

/** Transcribes an upload that has no words yet. After a failure it waits to be asked again. */
async function words(request) {
  const path = `requests/${request.id}/transcribe`;
  const job = await (await call(path)).json();
  if (job.done) {
    // Words transcribed in the cloud still need their blocks, which only this Mac can propose.
    if ((await (await call(`requests/${request.id}/cuts`)).json())?.pending) {
      await blocks(request, await (await call(`requests/${request.id}/words`)).json());
    }
    return;
  }
  if (job.state === 'failed' || heldByCloud(job)) return;
  await put(path, {state: 'working'});
  try {
    const zoom = request.transcriptSaved ? await (await call(`requests/${request.id}/transcript`)).text() : '';
    const transcript = await transcribe(await source(request), zoom);
    // Blocks first, so that they are there when the words appear on screen.
    await blocks(request, transcript);
    await put(`requests/${request.id}/words`, transcript);
    await put(path, {state: 'done'});
  } catch (error) {
    console.error(error);
    await put(path, {state: 'failed', message: String(error.message).slice(0, 500)});
  }
}

setInterval(() => put('renderer', {}).catch(() => {}), 20_000);
let first = true;
for (;;) {
  try {
    await put('renderer', {});
    const requests = await (await call('requests')).json();
    for (const request of requests.filter((item) => item.status === 'ready')) {
      await words(request);
      await proposeAgain(request);
      await look(request);
      const path = `requests/${request.id}/render`;
      const job = await (await call(path)).json();
      const {state} = job;
      if (heldByCloud(job)) continue;
      // "working" when this starts means the helper was stopped part way through.
      if (state !== 'waiting' && !(first && state === 'working')) continue;
      await look(request, true);
      await put(path, {state: 'working'});
      try {
        await render(request.id, await source(request));
        await put(path, {state: 'done'});
      } catch (error) {
        await put(path, {state: 'failed', message: String(error.message).slice(0, 500)});
      }
    }
    first = false;
  } catch {
    // The app may not be up yet. Try again shortly.
  }
  await sleep(4000);
}
