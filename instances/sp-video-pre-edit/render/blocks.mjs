/**
 * Proposes whole stretches to leave out, such as chit-chat or an abandoned take, by asking Claude
 * through the `claude` command on this Mac. The words of the recording are sent to Anthropic.
 *
 * Claude is given no tools: what is said in a meeting is only ever read, never acted on by this.
 */
import {spawn} from 'node:child_process';
import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {promptFor, proposalFrom, schema, system} from './proposal.mjs';

export {lines, tidy} from './proposal.mjs';

function claude(prompt) {
  const cwd = mkdtempSync(join(tmpdir(), 'blocks-'));
  const args = ['-p', '--model', 'sonnet', '--tools', '', '--strict-mcp-config', '--setting-sources', '',
    '--disable-slash-commands', '--no-session-persistence', '--system-prompt', system,
    '--output-format', 'json', '--json-schema', JSON.stringify(schema)];
  return new Promise((resolve, reject) => {
    const child = spawn('claude', args, {cwd, stdio: ['pipe', 'pipe', 'pipe'], timeout: 10 * 60_000});
    let out = '';
    let problem = '';
    child.stdout.on('data', (chunk) => { out += chunk; });
    child.stderr.on('data', (chunk) => { problem = (problem + chunk).slice(-500); });
    child.on('error', reject);
    child.on('close', (code) => {
      rmSync(cwd, {recursive: true, force: true});
      let answer;
      try { answer = JSON.parse(out); } catch { /* reported below */ }
      if (code === 0 && answer?.structured_output) resolve(answer.structured_output);
      else reject(new Error(String(answer?.result || problem || `claude stopped with code ${code}`).slice(0, 300)));
    });
    child.stdin.end(prompt);
  });
}

export async function proposeBlocks(transcript, request) {
  return proposalFrom(await claude(promptFor(transcript, request)), transcript.sourceSeconds);
}
