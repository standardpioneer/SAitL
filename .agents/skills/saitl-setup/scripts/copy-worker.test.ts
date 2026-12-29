/**
 * Run with: node --test .agents/skills/saitl-setup/scripts/copy-worker.test.ts
 *
 * Runs copy-worker.mjs on simulated D1, R2 and KV, so nothing on Cloudflare is touched. It uses
 * the Wrangler installed in an instance's app.
 */
import assert from 'node:assert/strict';
import {spawn, spawnSync, type ChildProcess} from 'node:child_process';
import {existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync} from 'node:fs';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import {dirname, join, resolve} from 'node:path';
import process from 'node:process';
import {after, before, describe, it} from 'node:test';
import {fileURLToPath} from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const instances = resolve(here, '../../../../instances');
const wrangler = readdirSync(instances)
  .map((name) => join(instances, name, 'app/services/workers/companion-api/node_modules/.bin/wrangler'))
  .find(existsSync);

let folder: string;
let child: ChildProcess;
let address: string;

const freePort = () => new Promise<number>((done) => {
  const probe = createServer();
  probe.listen(0, '127.0.0.1', () => {
    const {port} = probe.address() as {port: number};
    probe.close(() => done(port));
  });
});

function run(...args: string[]): void {
  const result = spawnSync(wrangler!, [...args, '--local', '--persist-to', join(folder, 'state'),
    '--config', join(folder, 'wrangler.json')], {cwd: folder, encoding: 'utf8'});
  assert.equal(result.status, 0, result.stdout + result.stderr);
}

const sql = (binding: string, command: string) => run('d1', 'execute', binding, '--command', command);

async function ask(path: string, method = 'GET') {
  const response = await fetch(`${address}${path}`, {method});
  return (await response.json()) as {error?: string; parts?: Array<{name: string; source: number; same: boolean}>};
}

describe('copy-worker', {skip: wrangler ? false : 'no instance has Wrangler installed'}, () => {
  before(async () => {
    folder = mkdtempSync(join(tmpdir(), 'saitl-copy-test-'));
    writeFileSync(join(folder, 'wrangler.json'), JSON.stringify({
      name: 'copy-test',
      main: join(here, 'copy-worker.mjs'),
      compatibility_date: '2026-08-28',
      d1_databases: ['SOURCE_DB', 'TARGET_DB'].map((binding) =>
        ({binding, database_name: binding, database_id: binding})),
      r2_buckets: ['SOURCE_BUCKET', 'TARGET_BUCKET'].map((binding) =>
        ({binding, bucket_name: binding.toLowerCase().replace('_', '-')})),
      kv_namespaces: ['SOURCE_KV', 'TARGET_KV'].map((binding) => ({binding, id: binding})),
    }));
    for (const binding of ['SOURCE_DB', 'TARGET_DB']) {
      sql(binding, 'CREATE TABLE notes (id TEXT PRIMARY KEY, body TEXT, extra TEXT); ' +
        'CREATE TABLE intent_collection (id INTEGER PRIMARY KEY, version INTEGER)');
    }
    sql('SOURCE_DB', `INSERT INTO notes VALUES ('a', 'it''s; "quoted"', NULL), ('b', 'two\nlines', 'x'); ` +
      'INSERT INTO intent_collection VALUES (1, 35)');
    sql('TARGET_DB', 'INSERT INTO intent_collection VALUES (1, 4)');
    writeFileSync(join(folder, 'file.txt'), 'object content');
    run('r2', 'object', 'put', 'source-bucket/docs/file.txt', '--file', join(folder, 'file.txt'),
      '--content-type', 'text/plain');
    run('kv', 'key', 'put', 'flowchart:latest', 'graph', '--binding', 'SOURCE_KV', '--metadata', '{"by":"test"}');

    const port = await freePort();
    address = `http://127.0.0.1:${port}`;
    child = spawn(wrangler!, ['dev', '--config', join(folder, 'wrangler.json'), '--port', String(port),
      '--inspector-port', String(await freePort()), '--persist-to', join(folder, 'state')],
    {cwd: folder, detached: true, stdio: 'ignore'});
    for (let attempt = 0; attempt < 60; attempt++) {
      try {
        await fetch(address);
        return;
      } catch {
        await new Promise((done) => setTimeout(done, 500));
      }
    }
    throw new Error('wrangler dev did not start');
  });

  after(() => {
    if (child?.pid) process.kill(-child.pid, 'SIGTERM');
    rmSync(folder, {recursive: true, force: true});
  });

  it('sees that an empty target differs', async () => {
    const {parts} = await ask('/compare');
    assert.ok(parts!.every((part) => !part.same));
  });

  it('copies rows, objects and keys, over the seeded version row', async () => {
    const {parts, error} = await ask('/copy', 'POST');
    assert.equal(error, undefined);
    assert.deepEqual(parts!.map((part) => [part.name, part.source, part.same]), [
      ['D1 intent_collection', 1, true],
      ['D1 notes', 2, true],
      ['R2 objects', 1, true],
      ['KV keys', 1, true],
    ]);
  });

  it('can be run again', async () => {
    assert.equal((await ask('/copy', 'POST')).error, undefined);
  });

  it('refuses a target with data of its own', async () => {
    sql('TARGET_DB', "INSERT INTO notes VALUES ('mine', 'kept', NULL)");
    const {error} = await ask('/copy', 'POST');
    assert.match(error!, /its own data in D1 notes/);
  });
});
