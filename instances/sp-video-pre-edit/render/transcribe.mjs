/**
 * Every word of a recording with when it starts, the silences, and who was speaking. Done on this
 * Mac with whisper-cpp, because a meeting's own transcript times only whole phrases and leaves out
 * most of the ums.
 */
import {execFile} from 'node:child_process';
import {existsSync, mkdtempSync, readFileSync, rmSync} from 'node:fs';
import {homedir, tmpdir} from 'node:os';
import {join} from 'node:path';
import {promisify} from 'node:util';

const run = promisify(execFile);
const MODEL = join(homedir(), '.cache', 'whisper-cpp', 'ggml-large-v3-turbo.bin');
// Showing the model some hesitations makes it far more likely to write them down.
const PROMPT = "Um, uh, so, like, you know, I- I mean, er, ah, hmm, we- we're, uh, yeah.";

/** Speaker names and when they spoke, from a Zoom or other WebVTT transcript. */
export function cuesFrom(text) {
  const time = '(\\d\\d):(\\d\\d):(\\d\\d)[.,](\\d+)';
  const cue = new RegExp(`${time} --> ${time}.*\\n([\\s\\S]*)`);
  return text.replace(/\r/g, '').split('\n\n').flatMap((block) => {
    const match = block.match(cue);
    if (!match) return [];
    const at = (i) => Number(match[i]) * 3600 + Number(match[i + 1]) * 60 + Number(match[i + 2]) + Number(`0.${match[i + 3]}`);
    const named = match[9].match(/^([^:\n]{1,60}):\s/);
    return named ? [{from: at(1), to: at(5), name: named[1].split(' ')[0]}] : [];
  });
}

export async function transcribe(source, transcriptText) {
  if (!existsSync(MODEL)) throw new Error(`The speech model is missing: ${MODEL}`);
  const work = mkdtempSync(join(tmpdir(), 'words-'));
  const big = {maxBuffer: 64 * 1024 * 1024};
  try {
    const audio = join(work, 'audio.wav');
    await run('ffmpeg', ['-v', 'error', '-y', '-i', source, '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', audio], big);
    await run('whisper-cli', ['-m', MODEL, '-f', audio, '-l', 'en', '-ml', '1', '-sow', '-oj', '-of', join(work, 'words'),
      '--prompt', PROMPT, '--carry-initial-prompt', '-np'], big);
    const spoken = JSON.parse(readFileSync(join(work, 'words.json'), 'utf8')).transcription
      .filter((entry) => entry.text.trim());

    const {stderr} = await run('ffmpeg', ['-hide_banner', '-nostats', '-i', audio, '-af', 'silencedetect=noise=-35dB:d=2',
      '-f', 'null', '-'], big);
    const marks = [...stderr.matchAll(/silence_(?:start|end): ([0-9.]+)/g)].map((match) => Math.max(0, Number(match[1])));
    const {stdout} = await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', audio]);
    const sourceSeconds = Math.round(Number(stdout) * 100) / 100;

    const cues = cuesFrom(transcriptText ?? '');
    const speakers = [...new Set(cues.map((cue) => cue.name))].sort();
    const distance = (cue, at) => Math.max(cue.from - at, at - cue.to, 0);
    const who = (at) => cues.length
      ? speakers.indexOf(cues.reduce((best, cue) => (distance(cue, at) < distance(best, at) ? cue : best)).name)
      : 0;
    const round = (seconds) => Math.round(seconds * 100) / 100;
    return {
      sourceSeconds,
      speakers: speakers.length ? speakers : ['Speaker'],
      words: spoken.map((entry) => {
        const at = entry.offsets.from / 1000;
        return [round(at), entry.text.trim(), who(at)];
      }),
      pauses: marks.flatMap((from, i) => (i % 2 ? [] : [[round(from), round(marks[i + 1] ?? sourceSeconds)]])),
    };
  } finally {
    rmSync(work, {recursive: true, force: true});
  }
}
