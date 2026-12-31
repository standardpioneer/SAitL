/** Small videos with a known tone for each word, and ways to see what is left of them. */
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtempSync, readFileSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
// @ts-expect-error: plain JavaScript shared by the helper and the container.
import {makeVideo} from '../../../../render/video.mjs';

const RATE = 48000;
const ffmpeg = (...args: string[]) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], {maxBuffer: 1 << 28});
export const folder = () => mkdtempSync(join(tmpdir(), 'intent-'));
export const digest = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex');

export interface Tone { from: number; to: number; hz: number; level?: number }

/** "flash" is a stretch during which the picture turns white, as a click might change a screen. */
export function record(seconds: number, tones: Tone[], flash?: [number, number]): string {
  const work = folder();
  const audio = new Int16Array(seconds * RATE);
  for (const {from, to, hz, level = 0.5} of tones) {
    for (let n = Math.round(from * RATE); n < Math.round(to * RATE); n++) audio[n] = Math.sin(2 * Math.PI * hz * n / RATE) * level * 32767;
  }
  writeFileSync(join(work, 'a.pcm'), Buffer.from(audio.buffer));
  const box = flash ? ['-vf', `drawbox=color=white:t=fill:enable='between(t,${flash[0]},${flash[1]})'`] : [];
  ffmpeg('-f', 'lavfi', '-i', `color=c=black:s=160x90:r=25:d=${seconds}`, '-f', 's16le', '-ar', String(RATE), '-ac', '1',
    '-i', join(work, 'a.pcm'), ...box, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'pcm_s16le', join(work, 'source.mov'));
  return join(work, 'source.mov');
}

export function make(source: string, transcript: object, saved: object | null = null, cuts: object[] = [], steps: object[] = []) {
  return makeVideo({source, transcript, saved, cuts: {cuts}, steps: {steps}, work: folder()}) as {video: string; seconds: number};
}

export function sound(file: string): Int16Array {
  const raw = ffmpeg('-i', file, '-vn', '-ac', '1', '-ar', String(RATE), '-f', 's16le', '-');
  return new Int16Array(raw.buffer, raw.byteOffset, raw.length / 2);
}

/** For how many seconds a tone of this pitch is heard. */
export function heard(file: string, hz: number): number {
  const audio = sound(file);
  const size = RATE / 100;
  let windows = 0;
  for (let at = 0; at + size <= audio.length; at += size) {
    let re = 0, im = 0;
    for (let n = 0; n < size; n++) {
      re += audio[at + n] * Math.cos(2 * Math.PI * hz * n / RATE);
      im += audio[at + n] * Math.sin(2 * Math.PI * hz * n / RATE);
    }
    if (2 * Math.hypot(re, im) / size / 32767 > 0.008) windows++;
  }
  return windows / 100;
}

export const brightest = (file: string) => Math.max(...ffmpeg('-i', file, '-vf', 'scale=1:1,format=gray', '-f', 'rawvideo', '-'));
