#!/usr/bin/env node
/**
 * Copies an instance, app, settings and data, into a new one. The source is only read.
 * No dependencies. Node runs this TypeScript directly, so use only syntax that can be stripped.
 */
import {spawn, spawnSync} from 'node:child_process';
import {cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import {dirname, join, relative, resolve} from 'node:path';
import process from 'node:process';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';
import {approvedUsersWarning} from './users.ts';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../../../');
const apiWorker = 'services/workers/companion-api';
/** Not copied from the instance folder: written anew, or belonging to the source's own runs. */
const notCopied = ['app', '.app-new', '.app-old', 'instance.json', 'test-runs'];

const usage = `Usage:
  node ${relative(process.cwd(), fileURLToPath(import.meta.url))} <source> <target> [--dry-run | --verify]

  --dry-run   show what would happen and change nothing
  --verify    only compare the data of two existing instances

Run it again after a failure; it continues. It never deletes or changes the source.`;

class Stop extends Error {}

interface Instance {
  name: string;
  resourceName: string;
  slot: number;
  storage: 'local' | 'remote';
  accountId?: string;
  resources: {d1?: {id?: string}; kv?: {id?: string}};
  done: {verified?: boolean};
  copiedFrom?: string;
  [key: string]: unknown;
}

const directory = (name: string) => join(root, 'instances', name);
const recordOf = (name: string) => join(directory(name), 'instance.json');

function read(name: string): Instance | undefined {
  return existsSync(recordOf(name)) ? (JSON.parse(readFileSync(recordOf(name), 'utf8')) as Instance) : undefined;
}

function writeJson(path: string, value: unknown): void {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}

function freeSlot(): number {
  const taken = new Set(readdirSync(join(root, 'instances')).map((name) => read(name)?.slot));
  let slot = 1;
  while (taken.has(slot)) slot++;
  return slot;
}

/**
 * The app's files as its owner has them, with their changes, without anything installed or generated.
 * A my-... instance is ignored by this repository, where Git lists nothing in it. So the app is also
 * listed as a repository of its own, where only its own ignore rules apply.
 */
export function appFiles(from: string): string[] {
  const list = (git: string[]) => {
    const result = spawnSync('git', [...git, 'ls-files', '-z', '--cached', '--others', '--exclude-standard'],
      {cwd: from, encoding: 'utf8'});
    if (result.status !== 0) throw new Stop(`Cannot list the files of ${from}:\n${result.stderr}`);
    return result.stdout.split('\0');
  };
  const own = mkdtempSync(join(tmpdir(), 'saitl-copy-'));
  try {
    const made = spawnSync('git', ['init', '--quiet', '--bare', own], {encoding: 'utf8'});
    if (made.status !== 0) throw new Stop(`Cannot list the files of ${from}:\n${made.stderr}`);
    const files = new Set([...list([]), ...list([`--git-dir=${own}`, `--work-tree=${from}`])]);
    return [...files].filter((file) => file && existsSync(join(from, file)));
  } finally {
    rmSync(own, {recursive: true, force: true});
  }
}

function copyApp(source: string, target: string): void {
  const from = join(directory(source), 'app');
  const files = appFiles(from);
  if (!files.includes('companion.config.json')) throw new Stop(`${from} is not a whole app. Nothing was changed.`);
  // Ignored by Git because it holds email addresses, and needed to run the app.
  files.push('companion.users.json');
  for (const file of files) {
    const to = join(directory(target), 'app', file);
    mkdirSync(dirname(to), {recursive: true});
    cpSync(join(from, file), to, {verbatimSymlinks: true});
  }
}

/** Gives the copy no address and no resources, so that nothing of the source's can be reached. */
function resetSettings(target: string): void {
  const path = join(directory(target), 'app', 'companion.config.json');
  const settings = JSON.parse(readFileSync(path, 'utf8'));
  const placeholder = '00000000000000000000000000000000f001';
  settings.name = `saitl-${target}`;
  settings.storage = 'local';
  settings.d1DatabaseId = '00000000-0000-0000-0000-00000000f001';
  settings.kvNamespaceId = placeholder.slice(-32);
  settings.deployment = {
    siteOrigin: 'https://companion.example.com',
    zoneName: 'example.com',
    accessAudience: '0'.repeat(64),
  };
  writeJson(path, settings);
}

function prepare(source: Instance, target: string): void {
  const existing = read(target);
  if (existing) {
    if (existing.copiedFrom !== source.name) {
      throw new Stop(`'${target}' exists and is not a copy of '${source.name}'. Nothing was changed.`);
    }
    return;
  }
  if (existsSync(directory(target))) throw new Stop(`${directory(target)} already exists. Nothing was changed.`);
  console.log(`\n==> Copying instances/${source.name} into instances/${target}`);
  copyApp(source.name, target);
  resetSettings(target);
  for (const entry of readdirSync(directory(source.name))) {
    if (!notCopied.includes(entry)) {
      cpSync(join(directory(source.name), entry), join(directory(target), entry), {recursive: true});
    }
  }
  // Written last: without it, an unfinished copy is not taken for an instance.
  writeJson(recordOf(target), {
    ...source,
    name: target,
    resourceName: `saitl-${target}`,
    slot: freeSlot(),
    createdAt: new Date().toISOString(),
    copiedFrom: source.name,
    resources: {},
    migrations: {},
    done: {copy: true},
  });
}

function create(target: string): void {
  const result = spawnSync(process.execPath, [join(here, 'create-instance.ts'), target], {cwd: root, stdio: 'inherit'});
  if (result.status !== 0) throw new Stop(`Creating '${target}' did not finish. Fix it and run this again.`);
}

async function freePort(): Promise<number> {
  return new Promise((done) => {
    const probe = createServer();
    probe.listen(0, '127.0.0.1', () => {
      const {port} = probe.address() as {port: number};
      probe.close(() => done(port));
    });
  });
}

interface Part {
  name: string;
  source: number;
  target: number;
  same: boolean;
}

/** Runs copy-worker.mjs on this computer, bound to both instances' resources. */
async function withWorker(source: Instance, target: Instance, verifyOnly: boolean): Promise<void> {
  const folder = mkdtempSync(join(tmpdir(), 'saitl-copy-'));
  const config = join(folder, 'wrangler.json');
  const both = [['SOURCE', source], ['TARGET', target]] as const;
  writeJson(config, {
    name: 'saitl-copy',
    account_id: target.accountId,
    main: join(here, 'copy-worker.mjs'),
    compatibility_date: '2026-08-28',
    d1_databases: both.map(([side, instance]) => ({
      binding: `${side}_DB`, database_name: instance.resourceName, database_id: instance.resources.d1?.id, remote: true,
    })),
    r2_buckets: both.map(([side, instance]) => ({
      binding: `${side}_BUCKET`, bucket_name: instance.resourceName, remote: true,
    })),
    kv_namespaces: both.map(([side, instance]) => ({
      binding: `${side}_KV`, id: instance.resources.kv?.id, remote: true,
    })),
  });
  const port = await freePort();
  const address = `http://127.0.0.1:${port}`;
  const child = spawn('pnpm', ['exec', 'wrangler', 'dev', '--config', config, '--port', String(port),
    '--inspector-port', String(await freePort())],
  {cwd: join(directory(target.name), 'app', apiWorker), detached: true, stdio: ['ignore', 'pipe', 'pipe']});
  let output = '';
  const keep = (chunk: Buffer) => (output = (output + chunk.toString()).slice(-3000));
  child.stdout.on('data', keep);
  child.stderr.on('data', keep);

  const ask = async (path: string, method = 'GET'): Promise<Part[]> => {
    const response = await fetch(`${address}${path}`, {method, signal: AbortSignal.timeout(300_000)});
    const body = (await response.json()) as {parts?: Part[]; error?: string};
    if (!body.parts) throw new Stop(body.error ?? `The copy Worker answered ${response.status}`);
    return body.parts;
  };
  const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

  try {
    for (let attempt = 0; ; attempt++) {
      try {
        await fetch(address, {signal: AbortSignal.timeout(2000)});
        break;
      } catch {
        if (attempt > 90 || child.exitCode !== null) throw new Stop(`The copy Worker did not start:\n${output}`);
        await sleep(1000);
      }
    }
    console.log(`\n==> ${verifyOnly ? 'Comparing' : 'Copying'} data: ${source.resourceName} -> ${target.resourceName}`);
    let parts = await ask(verifyOnly ? '/compare' : '/copy', verifyOnly ? 'GET' : 'POST');
    // A KV listing can lag a write by a minute.
    for (let attempt = 0; attempt < 9 && parts.some((part) => !part.same); attempt++) {
      await sleep(10_000);
      parts = await ask('/compare');
    }
    for (const part of parts) {
      console.log(`  ${part.same ? 'same     ' : 'DIFFERENT'} ${part.name}: ${part.source} -> ${part.target}`);
    }
    if (parts.some((part) => !part.same)) throw new Stop('The two instances do not hold the same data.');
  } finally {
    try {
      process.kill(-child.pid!, 'SIGTERM');
    } catch {
      // Already gone.
    }
    rmSync(folder, {recursive: true, force: true});
  }
}

async function main(): Promise<void> {
  const {values, positionals} = parseArgs({
    allowPositionals: true,
    options: {'dry-run': {type: 'boolean'}, verify: {type: 'boolean'}, help: {type: 'boolean'}},
  });
  if (values.help || positionals.length !== 2) {
    console.log(usage);
    process.exitCode = values.help ? 0 : 2;
    return;
  }
  const [from, to] = positionals;
  if (from === to || !/^[a-z0-9]([a-z0-9-]{0,38}[a-z0-9])?$/.test(to)) {
    throw new Stop('The target must be a different name of lowercase letters, digits and hyphens.');
  }
  const source = read(from);
  if (!source?.done.verified || source.storage !== 'remote') {
    throw new Stop(`'${from}' is not a verified instance with Cloudflare storage.`);
  }
  if (values['dry-run']) {
    console.log(`Dry run: nothing will be changed.
  Copy    instances/${from} -> instances/${to}
  Create  D1, R2 and KV called 'saitl-${to}'
  Data    D1 rows, R2 objects and KV keys of ${source.resourceName}`);
    return;
  }
  if (!values.verify) {
    prepare(source, to);
    create(to);
  }
  const target = read(to);
  if (!target?.done.verified) throw new Stop(`'${to}' is not a verified instance.`);
  await withWorker(source, target, Boolean(values.verify));
  if (values.verify) return;
  console.log(`
'${to}' now holds a copy of '${from}'. '${from}' was not changed.
Not copied: deployment, and ${relative(root, directory(from))}/test-runs.
Files and data still say '${from}' wherever they name it. To publish:
  cd ${join(directory(to), 'app')}
  pnpm deploy:companion-app --apply-migrations`);
  const users = JSON.parse(readFileSync(join(directory(to), 'app', 'companion.users.json'), 'utf8'));
  const warning = approvedUsersWarning(users.approvedUsers);
  if (warning) console.log(`\n${warning}`);
}

// Not when a test imports this file.
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    await main();
  } catch (error) {
    if (!(error instanceof Stop)) throw error;
    console.error(`\nStopped: ${error.message}`);
    process.exitCode = 1;
  }
}
