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
import {assemble, cuesFrom, PROMPT, silencesFrom} from './speech.mjs';

export {cuesFrom};

const run = promisify(execFile);
const MODEL = join(homedir(), '.cache', 'whisper-cpp', 'ggml-large-v3-turbo.bin');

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
    const {stdout} = await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', audio]);
    const sourceSeconds = Math.round(Number(stdout) * 100) / 100;
    return assemble({
      sourceSeconds,
      cues: cuesFrom(transcriptText ?? ''),
      spoken: spoken.map((entry) => ({at: entry.offsets.from / 1000, text: entry.text})),
      silences: silencesFrom(stderr, sourceSeconds),
    });
  } finally {
    rmSync(work, {recursive: true, force: true});
  }
}
