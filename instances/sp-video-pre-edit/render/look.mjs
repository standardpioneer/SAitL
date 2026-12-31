/** The parts of finding steps that need ffmpeg. */
import {execFileSync, spawn} from 'node:child_process';
import {tmpdir} from 'node:os';
import {unchecked} from '../app/packages/ui-lit/dist/marks.js';
import {changes, judge, schema, system, windows} from './steps.mjs';

const big = {maxBuffer: 1 << 30};

export function candidates(source) {
  const gray = execFileSync('ffmpeg', ['-v', 'error', '-i', source, '-vf', 'fps=1,scale=640:360,format=gray', '-f', 'rawvideo', '-'], big);
  return windows(changes(gray, 640, 360));
}

/** The picture at a moment, as a base64 JPEG. */
export const picture = (source, at) => execFileSync('ffmpeg', ['-v', 'error', '-ss', String(at), '-i', source, '-frames:v', '1',
  '-vf', 'scale=768:-2', '-q:v', '5', '-f', 'mjpeg', '-'], big).toString('base64');

/** Puts one message, with its pictures, to Claude through the `claude` command on this Mac, with no tools. */
export function ask(content) {
  const args = ['-p', '--model', 'sonnet', '--tools', '', '--strict-mcp-config', '--setting-sources', '',
    '--disable-slash-commands', '--no-session-persistence', '--system-prompt', system,
    '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--json-schema', JSON.stringify(schema)];
  return new Promise((resolve, reject) => {
    const child = spawn('claude', args, {cwd: tmpdir(), stdio: ['pipe', 'pipe', 'pipe'], timeout: 10 * 60_000});
    let out = '';
    let problem = '';
    child.stdout.on('data', (chunk) => { out += chunk; });
    child.stderr.on('data', (chunk) => { problem = (problem + chunk).slice(-500); });
    child.on('error', reject);
    child.on('close', (code) => {
      const result = out.split('\n').filter((line) => line.startsWith('{')).map((line) => JSON.parse(line))
        .find((event) => event.type === 'result');
      if (result?.structured_output) resolve(result.structured_output);
      else reject(new Error(String(result?.result || problem || `claude stopped with code ${code}`).slice(0, 300)));
    });
    child.stdin.end(`${JSON.stringify({type: 'user', message: {role: 'user', content}})}\n`);
  });
}

/**
 * Looks at what the cuts as they stand have not had looked at yet. "list" is what was found before, if
 * anything; answers the new list, or null if there was nothing to do. "cuts" are the proposed blocks.
 */
export async function findSteps(source, {topic, transcript, cuts, choices, list}) {
  const known = list ?? {steps: [], changes: candidates(source), looked: []};
  const todo = unchecked(transcript, cuts, choices, known);
  if (list && !todo.length) return null;
  const found = await judge(todo, {topic, words: transcript.words, ask,
    picturesOf: (window) => [picture(source, window.from), picture(source, window.to)]});
  return {
    changes: known.changes, looked: [...(known.looked ?? []), ...todo.map(({from}) => from)],
    steps: [...known.steps, ...found].sort((a, b) => a.from - b.from),
  };
}
