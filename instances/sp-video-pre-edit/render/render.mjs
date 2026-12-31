/**
 * Makes a new version of a video from the choices saved in the app, and puts it in the app.
 * The source file is only read.
 *
 *   node render/render.mjs <request-id> <source-video> [api-url]
 *
 * Needs ffmpeg, the app running, and a built app (pnpm build).
 */
import {mkdtempSync, readFileSync, rmSync, statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {makeVideo} from './video.mjs';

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
const [transcript, cuts, saved, versions, steps] = await Promise.all(
  ['words', 'cuts', 'choices', 'videos', 'steps'].map((name) => get(`${base}/${id}/${name}`)));
if (!transcript) throw new Error('There is no word-timed transcript for this video.');

const work = mkdtempSync(join(tmpdir(), 'render-'));
const {video, choices, seconds} = makeVideo({source, transcript, cuts, saved, steps, work, existing: process.env.RENDERED});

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
  JSON.stringify({parts: uploaded, seconds, choices}));
console.log(`version ${version}: ${(statSync(video).size / 1e6).toFixed(1)} MB`);
if (!process.env.KEEP_RENDER) rmSync(work, {recursive: true});
else console.log(work);
