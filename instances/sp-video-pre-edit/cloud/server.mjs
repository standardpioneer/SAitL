/**
 * The inside of the processing container. The Worker sends it one recording and asks it either for the
 * sound, in pieces short enough for the speech model, or for a rendered video. It holds no credentials
 * and has no way out to the internet.
 *
 *   PUT  /source       the recording
 *   POST /audio        prepares the pieces; answers their times and the silences
 *   GET  /audio/:n     one piece, as MP3
 *   POST /render       starts a render from {transcript, cuts, choices}
 *   GET  /changes      when the picture changes
 *   GET  /picture?at   the picture at a moment, as base64 JPEG
 *   GET  /render       how it is going
 *   GET  /video?from&to   part of the finished video
 */
import {execFile, spawn} from 'node:child_process';
import {createReadStream, createWriteStream, mkdirSync, readFileSync, rmSync, statSync, writeFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {pipeline} from 'node:stream/promises';
import {promisify} from 'node:util';
import {candidates, picture} from '../render/look.mjs';
import {silencesFrom} from '../render/speech.mjs';

const run = promisify(execFile);
const work = '/tmp/job';
const source = `${work}/source`;
const big = {maxBuffer: 64 * 1024 * 1024};
const PIECE_SECONDS = 30;
let pieces = [];
let render = {state: 'idle'};

async function audio() {
  const wav = `${work}/audio.wav`;
  await run('ffmpeg', ['-v', 'error', '-y', '-i', source, '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', wav], big);
  const {stdout} = await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', wav]);
  const sourceSeconds = Math.round(Number(stdout) * 100) / 100;
  const silences = async (length) => silencesFrom((await run('ffmpeg', ['-hide_banner', '-nostats', '-i', wav,
    '-af', `silencedetect=noise=-35dB:d=${length}`, '-f', 'null', '-'], big)).stderr, sourceSeconds);
  // Pieces end in the middle of a short silence where there is one, so that no word is cut in two.
  const gaps = (await silences(0.25)).map(([from, to]) => (from + to) / 2);
  const edges = [0];
  while (sourceSeconds - edges.at(-1) > PIECE_SECONDS) {
    const start = edges.at(-1);
    edges.push(gaps.filter((at) => at > start + PIECE_SECONDS * 0.6 && at <= start + PIECE_SECONDS).at(-1)
      ?? start + PIECE_SECONDS);
  }
  edges.push(sourceSeconds);
  pieces = edges.slice(1).map((to, i) => ({from: edges[i], to}));
  for (const [i, {from, to}] of pieces.entries()) {
    await run('ffmpeg', ['-v', 'error', '-y', '-ss', String(from), '-t', String(to - from), '-i', wav,
      '-b:a', '32k', `${work}/${i}.mp3`], big);
  }
  return {sourceSeconds, pieces, silences: await silences(2)};
}

function startRender(input) {
  writeFileSync(`${work}/input.json`, input);
  render = {state: 'working'};
  const child = spawn(process.execPath, [new URL('./make.mjs', import.meta.url).pathname, source, `${work}/input.json`, work]);
  let problem = '';
  child.stderr.on('data', (chunk) => { process.stderr.write(chunk); problem = (problem + chunk).slice(-2000); });
  child.stdout.pipe(process.stdout);
  child.on('exit', (code) => {
    if (code !== 0) {
      const line = problem.split('\n').find((text) => /Error/.test(text));
      render = {state: 'failed', message: line ?? `The render stopped with code ${code}.`};
      return;
    }
    const {video, seconds, choices} = JSON.parse(readFileSync(`${work}/result.json`, 'utf8'));
    render = {state: 'done', video, seconds, choices, bytes: statSync(video).size};
  });
}

async function text(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  return Buffer.concat(chunks).toString();
}

const server = createServer(async (request, response) => {
  const url = new URL(request.url, 'http://container');
  const send = (value, status = 200) => {
    response.writeHead(status, {'content-type': 'application/json'});
    response.end(JSON.stringify(value));
  };
  const stream = (path, type, range) => {
    response.writeHead(200, {'content-type': type, 'content-length': range ? range.end - range.start + 1 : statSync(path).size});
    createReadStream(path, range).pipe(response);
  };
  try {
    const piece = url.pathname.match(/^\/audio\/(\d+)$/);
    if (url.pathname === '/source' && request.method === 'PUT') {
      rmSync(work, {recursive: true, force: true});
      mkdirSync(work, {recursive: true});
      await pipeline(request, createWriteStream(source));
      return send({bytes: statSync(source).size});
    }
    if (url.pathname === '/audio' && request.method === 'POST') return send(await audio());
    if (piece && pieces[piece[1]]) return stream(`${work}/${piece[1]}.mp3`, 'audio/mpeg');
    if (url.pathname === '/changes') return send(candidates(source));
    if (url.pathname === '/picture') {
      response.writeHead(200, {'content-type': 'text/plain'});
      return response.end(picture(source, Number(url.searchParams.get('at'))));
    }
    if (url.pathname === '/render' && request.method === 'POST') {
      startRender(await text(request));
      return send(render);
    }
    if (url.pathname === '/render') return send(render);
    if (url.pathname === '/video' && render.state === 'done') {
      return stream(render.video, 'video/mp4', {start: Number(url.searchParams.get('from')), end: Number(url.searchParams.get('to')) - 1});
    }
    send({error: 'not-found'}, 404);
  } catch (error) {
    console.error(error);
    send({error: String(error.message).slice(0, 500)}, 500);
  }
});
// A recording can take longer to arrive than Node waits by default, and the Worker reuses connections.
server.requestTimeout = 0;
server.keepAliveTimeout = 15 * 60_000;
server.listen(Number(process.env.PORT ?? 8080), '0.0.0.0');
