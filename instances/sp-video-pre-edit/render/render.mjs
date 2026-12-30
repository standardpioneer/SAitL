/**
 * Makes a new version of a video from the choices saved in the app, and puts it in the app.
 * The source file is only read.
 *
 *   node render/render.mjs <request-id> <source-video> [api-url]
 *
 * Needs ffmpeg, the app running, and a built app (pnpm build).
 */
import {execFileSync} from 'node:child_process';
import {mkdtempSync, readFileSync, rmSync, statSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {buildItems, isRemoved, keptIntervals, noChoices, wordTypes} from '../app/packages/ui-lit/dist/marks.js';

const [id, source, api = 'http://localhost:8888'] = process.argv.slice(2);
if (!id || !source) throw new Error('usage: node render/render.mjs <request-id> <source-video> [api-url]');
const base = `${api}/api/requests`;

async function get(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return response.json();
}

const request = (await get(base)).find((item) => item.id === id);
if (!request) throw new Error('No such request.');
if (statSync(source).size !== request.videoSize) throw new Error('That is not the file that was uploaded.');
const [transcript, cuts, saved, versions] = await Promise.all(
  ['words', 'cuts', 'choices', 'videos'].map((name) => get(`${base}/${id}/${name}`)));
if (!transcript) throw new Error('There is no word-timed transcript for this video.');

const choices = saved ?? noChoices();
const items = buildItems(transcript, cuts?.cuts ?? [], choices.custom);
const types = wordTypes(choices);
const wanted = keptIntervals(items, items.map((item, i) => isRemoved(item, i, choices, types)));

const work = mkdtempSync(join(tmpdir(), 'render-'));
const ffmpeg = (...args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], {stdio: 'inherit'});
const RATE = 48000, FPS = 25, PER_FRAME = RATE / FPS;
ffmpeg('-i', source, '-vn', '-ac', '2', '-ar', String(RATE), '-f', 's16le', join(work, 'in.pcm'));
const raw = readFileSync(join(work, 'in.pcm'));
const audio = new Int16Array(raw.buffer, raw.byteOffset, raw.length / 2);
const frames = Math.floor(audio.length / 2 / PER_FRAME);

const loudness = (frame) => {
  let sum = 0;
  const middle = frame * PER_FRAME;
  for (let s = Math.max(0, middle - 960) * 2; s < Math.min(audio.length, (middle + 960) * 2); s++) sum += audio[s] ** 2;
  return sum;
};
/** Word times are approximate, so a cut moves to the quietest frame edge within 0.16 seconds. */
const quietest = (seconds) => {
  const near = Math.round(seconds * FPS);
  if (near <= 0) return 0;
  if (near >= frames) return frames;
  let best = near;
  for (let f = Math.max(0, near - 4); f <= Math.min(frames, near + 4); f++) if (loudness(f) < loudness(best)) best = f;
  return best;
};

const parts = [];
for (const [from, to] of wanted) {
  const [a, b] = [quietest(from), quietest(to)];
  const last = parts[parts.length - 1];
  if (last && a - last[1] < 3) last[1] = Math.max(last[1], b);
  else if (b - a >= 4) parts.push([a, b]);
}
const total = parts.reduce((sum, [a, b]) => sum + b - a, 0);
console.log(`${parts.length} stretches kept, ${(total / FPS / 60).toFixed(2)} minutes`);

// Sound: join the stretches, with a very short fade at each join so it does not click.
const out = new Int16Array(total * PER_FRAME * 2);
const FADE = 384;
let at = 0;
for (const [a, b] of parts) {
  const piece = audio.subarray(a * PER_FRAME * 2, b * PER_FRAME * 2);
  out.set(piece, at);
  const length = piece.length / 2;
  for (let n = 0; n < FADE; n++) {
    for (const s of [at + n * 2, at + n * 2 + 1, at + (length - 1 - n) * 2, at + (length - 1 - n) * 2 + 1]) {
      out[s] = Math.round(out[s] * (n / FADE));
    }
  }
  at += piece.length;
}
writeFileSync(join(work, 'out.pcm'), Buffer.from(out.buffer));

// Picture: keep the same frames. A search tree, as a long chain of tests is slow and can overflow.
const keep = (list) => {
  if (list.length === 1) return `between(n,${list[0][0]},${list[0][1] - 1})`;
  const half = Math.floor(list.length / 2);
  return `if(lt(n,${list[half][0]}),${keep(list.slice(0, half))},${keep(list.slice(half))})`;
};
writeFileSync(join(work, 'filter.txt'), `fps=${FPS},select='${keep(parts)}',setpts=N/(${FPS}*TB)`);
const video = process.env.RENDERED ?? join(work, 'out.mp4');
if (!process.env.RENDERED) ffmpeg('-i', source, '-f', 's16le', '-ar', String(RATE), '-ac', '2', '-i', join(work, 'out.pcm'),
  '-map', '0:v:0', '-map', '1:a:0', '-map_chapters', '-1', '-map_metadata', '-1', '-/filter:v', join(work, 'filter.txt'),
  '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p', '-g', '50',
  '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', video);

const version = Math.max(0, ...versions.map((entry) => entry.n)) + 1;
const target = `${base}/${id}/videos/${version}`;
async function send(url, method, body) {
  const response = await fetch(url, {method, body});
  if (!response.ok) throw new Error(`Saving failed: ${response.status} ${await response.text()}. The video is at ${video}`);
  return response.json();
}
const {uploadId, partSize} = await send(target, 'POST');
const bytes = readFileSync(video);
const uploaded = [];
for (let n = 1; (n - 1) * partSize < bytes.length; n++) {
  const part = bytes.subarray((n - 1) * partSize, n * partSize);
  uploaded.push(await send(`${target}/${n}?upload=${encodeURIComponent(uploadId)}`, 'PUT', part));
}
await send(`${target}/complete?upload=${encodeURIComponent(uploadId)}`, 'POST',
  JSON.stringify({parts: uploaded, seconds: Math.round(total / FPS), choices}));
console.log(`version ${version}: ${(statSync(video).size / 1e6).toFixed(1)} MB`);
if (!process.env.KEEP_RENDER) rmSync(work, {recursive: true});
else console.log(work);
