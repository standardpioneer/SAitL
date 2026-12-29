/**
 * Run with: node --test .agents/skills/saitl-setup/scripts/create-instance.test.ts
 *
 * pnpm and git are replaced by stand-ins, so nothing is downloaded, committed or created on
 * Cloudflare. The stand-in pnpm keeps a pretend account in a JSON file.
 */
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import process from 'node:process';
import {afterEach, beforeEach, describe, it} from 'node:test';
import {fileURLToPath} from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const account = 'a'.repeat(32);

const fakePnpm = `#!/usr/bin/env node
const fs = require('node:fs');
const args = process.argv.slice(2);
const line = args.join(' ');
const state = JSON.parse(fs.readFileSync(process.env.CLOUD, 'utf8'));
const save = () => fs.writeFileSync(process.env.CLOUD, JSON.stringify(state));
if (line === '--version') process.exit(0);
state.calls.push(line);
save();
if (state.failOn && line.startsWith(state.failOn)) { console.error('pretend failure'); process.exit(1); }
if (line.startsWith('install')) fs.mkdirSync('node_modules', {recursive: true});
if (args[0] !== 'exec') process.exit(0);
const command = args.slice(2).join(' ');
const name = args.at(-1);
const print = (value) => console.log(JSON.stringify(value));
if (command === 'whoami --json') print({loggedIn: true, accounts: state.accounts});
else if (command === 'd1 list --json') print(state.d1);
else if (command === 'kv namespace list') print(state.kv);
else if (command.startsWith('r2 bucket info ')) {
  if (!state.r2.includes(args.at(-2))) { console.error('does not exist. [code: 10006]'); process.exit(1); }
  print({name: args.at(-2)});
}
else if (command.startsWith('d1 create ')) { state.d1.push({name, uuid: '11111111-2222-3333-4444-555555555555'}); save(); }
else if (command.startsWith('r2 bucket create ')) { state.r2.push(name); save(); }
else if (command.startsWith('kv namespace create ')) { state.kv.push({title: name, id: 'b'.repeat(32)}); save(); }
`;

const fakeGit = `#!/usr/bin/env node
const fs = require('node:fs');
const args = process.argv.slice(2);
if (args[0] === 'clone') fs.cpSync(process.env.TEMPLATE, args.at(-1), {recursive: true});
else if (args[0] === 'rev-parse') console.log(process.env.COMMIT ?? 'c'.repeat(40));
else if (args[0] === 'check-ignore') process.exit(1);
else if (args[0] === 'status' && process.env.DIRTY) console.log(' M instances/my-abc/app/x');
`;

let sandbox: string;

function write(path: string, content: unknown): void {
  const full = join(sandbox, path);
  mkdirSync(dirname(full), {recursive: true});
  writeFileSync(full, typeof content === 'string' ? content : JSON.stringify(content));
}

const read = (path: string) => readFileSync(join(sandbox, path), 'utf8');
const json = (path: string) => JSON.parse(read(path));
const there = (path: string) => existsSync(join(sandbox, path));
const cloud = () => json('cloud.json');
const change = (edit: (state: any) => void) => {
  const state = cloud();
  edit(state);
  write('cloud.json', state);
};
const calls = (start: string) => cloud().calls.filter((call: string) => call.startsWith(start));

function script(args: string[], env: Record<string, string> = {}) {
  const result = spawnSync(process.execPath, [join(sandbox, 'root/.agents/skills/saitl-setup/scripts/create-instance.ts'), ...args], {
    encoding: 'utf8',
    env: {
      ...process.env,
      PATH: `${join(sandbox, 'bin')}:${process.env.PATH}`,
      CLOUD: join(sandbox, 'cloud.json'),
      TEMPLATE: join(sandbox, 'template'),
      ...env,
    },
  });
  return {code: result.status, output: result.stdout + result.stderr};
}

const create = ['my-abc', '--user', 'one@foo.test'];
const app = 'root/instances/my-abc/app';
const record = 'root/instances/my-abc/instance.json';

function succeeds(result: {code: number | null; output: string}): void {
  assert.equal(result.code, 0, result.output);
}

function stops(result: {code: number | null; output: string}, message: RegExp): void {
  assert.equal(result.code, 1, result.output);
  assert.match(result.output, message);
}

beforeEach(() => {
  sandbox = mkdtempSync(join(tmpdir(), 'saitl-test-'));
  const scripts = join(sandbox, 'root/.agents/skills/saitl-setup/scripts');
  mkdirSync(scripts, {recursive: true});
  for (const file of ['create-instance.ts', 'users.ts', 'package.json']) cpSync(join(here, file), join(scripts, file));
  for (const [name, content] of [['pnpm', fakePnpm], ['git', fakeGit]]) {
    write(`bin/${name}`, content);
    chmodSync(join(sandbox, 'bin', name), 0o755);
  }
  write('cloud.json', {calls: [], accounts: [{id: account, name: 'Mine'}], d1: [], r2: [], kv: []});
  write('template/companion.config.json', {
    schemaVersion: 2,
    name: 'companion-app',
    storage: 'local',
    deployment: {siteOrigin: 'https://example.com', zoneName: 'example.com', accessAudience: '0'},
  });
  write('template/package.json', {scripts: {build: '', 'test:unit': '', smoke: ''}});
  write('template/services/workers/companion-api/package.json', {scripts: {'db:migrate': '', preflight: ''}});
  write('template/services/workers/companion-api/migrations/0001.sql', 'create table a(b);');
  write('template/README.md', 'template readme');
  write('template/source.txt', 'first');
});

afterEach(() => rmSync(sandbox, {recursive: true, force: true}));

describe('create', () => {
  it('creates the three resources once and records their IDs', () => {
    succeeds(script(create));
    const settings = json(`${app}/companion.config.json`);
    assert.equal(settings.name, 'saitl-my-abc');
    assert.equal(settings.storage, 'remote');
    assert.equal(settings.accountId, account);
    assert.equal(settings.kvNamespaceId, 'b'.repeat(32));
    assert.equal(json(record).resources.d1.state, 'created');
    assert.equal(json(record).done.verified, true);
    assert.ok(!there(`${app}/README.md`), 'the template README is not copied');
    assert.ok(!read(record).includes('@'), 'no email address in the committed record');
    assert.equal(calls('smoke').length, 1);

    succeeds(script(create.slice(0, 1)));
    assert.equal(calls('smoke').length, 1, 'a finished instance is left alone');
  });

  it('gives an address by name prefix, and others none', () => {
    write('root/deployment-zones.json', {'my-': null, 'sp-': 'example.org'});
    succeeds(script(['sp-x', '--user', 'one@foo.test', '--storage', 'local']));
    succeeds(script([...create, '--storage', 'local']));
    assert.equal(json('root/instances/sp-x/app/companion.config.json').deployment.siteOrigin,
      'https://sp-x.example.org');
    assert.equal(json(`${app}/companion.config.json`).deployment.zoneName, 'example.com');
  });

  it('says the mapping is missing, and applies it when run again', () => {
    const args = ['sp-x', '--user', 'one@foo.test', '--storage', 'local'];
    const first = script(args);
    succeeds(first);
    assert.match(first.output, /deployment-zones\.json is missing/);
    write('root/deployment-zones.json', {'sp-': 'example.org'});
    succeeds(script(['sp-x']));
    assert.equal(json('root/instances/sp-x/app/companion.config.json').deployment.zoneName, 'example.org');
  });

  it('stops on a mapping it cannot use', () => {
    write('root/deployment-zones.json', {'sp-': 'https://example.org'});
    const result = script(['sp-x', '--user', 'one@foo.test', '--storage', 'local']);
    assert.equal(result.code, 1);
    assert.match(result.output, /must map each name prefix/);
  });

  it('gives each instance its own ports', () => {
    succeeds(script([...create, '--storage', 'local']));
    succeeds(script(['other', '--user', 'one@foo.test', '--storage', 'local']));
    assert.notEqual(json(record).slot, json('root/instances/other/instance.json').slot);
  });

  it('never touches Cloudflare with local storage', () => {
    succeeds(script([...create, '--storage', 'local']));
    assert.equal(calls('exec wrangler').length, 0);
    assert.equal(calls('smoke').length, 1);
  });

  it('changes nothing on a dry run', () => {
    succeeds(script([...create, '--dry-run']));
    assert.ok(!there('root/instances'));
  });

  it('refuses a resource it did not create, before creating any', () => {
    change((state) => state.r2.push('saitl-my-abc'));
    stops(script(create), /already exists/);
    assert.deepEqual(cloud().d1, []);
    assert.deepEqual(cloud().kv, []);
    stops(script(create), /already exists/);
  });

  it('continues where it stopped, without creating anything twice', () => {
    change((state) => (state.failOn = 'exec wrangler kv namespace create'));
    stops(script(create), /Creating the KV namespace failed/);
    change((state) => (state.failOn = undefined));
    succeeds(script(create));
    assert.equal(cloud().d1.length, 1);
    assert.equal(calls('exec wrangler d1 create').length, 1);
    assert.equal(calls('install').length, 1);
  });

  it('adopts a resource only when it had recorded the intent to create it', () => {
    change((state) => (state.failOn = 'exec wrangler d1 create'));
    stops(script(create), /Creating the D1 database failed/);
    const instance = json(record);
    instance.resources.d1 = {state: 'creating'};
    write(record, instance);
    change((state) => {
      state.failOn = undefined;
      state.d1.push({name: 'saitl-my-abc', uuid: '99999999-2222-3333-4444-555555555555'});
    });
    succeeds(script(create));
    assert.equal(json(record).resources.d1.id, '99999999-2222-3333-4444-555555555555');
  });

  it('asks which account when there are several', () => {
    change((state) => state.accounts.push({id: 'd'.repeat(32), name: 'Theirs'}));
    stops(script(create), /Choose an account/);
    succeeds(script([...create, '--account', account]));
  });

  it('stops before Cloudflare when the tests fail', () => {
    change((state) => (state.failOn = 'test:unit'));
    stops(script(create), /unit tests failed/);
    assert.equal(calls('exec wrangler').length, 0);
  });

  it('rejects a template it does not understand', () => {
    write('template/companion.config.json', {schemaVersion: 3});
    stops(script(create), /schemaVersion 3/);
    assert.ok(!there(app));
  });

  it('leaves an app folder it did not make', () => {
    write(`${app}/mine.txt`, 'mine');
    stops(script(create), /was not made by this script/);
    assert.equal(read(`${app}/mine.txt`), 'mine');
  });
});

describe('recreate', () => {
  const recreate = ['my-abc', '--recreate'];

  beforeEach(() => {
    succeeds(script(create));
    write(`${app}/mine.txt`, 'mine');
    write('template/source.txt', 'second');
  });

  it('replaces the files and keeps the users and resources', () => {
    succeeds(script(recreate, {COMMIT: 'e'.repeat(40)}));
    assert.equal(read(`${app}/source.txt`), 'second');
    assert.ok(!there(`${app}/mine.txt`));
    assert.deepEqual(json(`${app}/companion.users.json`).approvedUsers, ['one@foo.test']);
    assert.equal(json(`${app}/companion.config.json`).kvNamespaceId, 'b'.repeat(32));
    assert.equal(json(record).template.commit, 'e'.repeat(40));
    assert.equal(calls('exec wrangler d1 create').length, 1);
    assert.ok(!there('root/instances/my-abc/.app-new'));
    assert.ok(!there('root/instances/my-abc/.app-old'));
  });

  it('keeps an address chosen for the instance', () => {
    const settings = json(`${app}/companion.config.json`);
    settings.deployment = {siteOrigin: 'https://app.foo.test', zoneName: 'foo.test', accessAudience: '1'};
    write(`${app}/companion.config.json`, settings);
    succeeds(script(recreate));
    assert.deepEqual(json(`${app}/companion.config.json`).deployment, settings.deployment);
  });

  it('refuses to lose uncommitted work unless told to', () => {
    stops(script(recreate, {DIRTY: '1'}), /not committed/);
    assert.equal(read(`${app}/mine.txt`), 'mine');
    succeeds(script([...recreate, '--discard-changes'], {DIRTY: '1'}));
  });

  it('leaves the old app when the new copy fails its tests', () => {
    change((state) => (state.failOn = 'test:unit'));
    stops(script(recreate), /unit tests failed/);
    assert.equal(read(`${app}/mine.txt`), 'mine');
    assert.ok(!there('root/instances/my-abc/.app-new'));
  });

  it('stops when the database has a migration the new copy changed', () => {
    write('template/services/workers/companion-api/migrations/0001.sql', 'create table c(d);');
    stops(script(recreate), /0001\.sql/);
    assert.equal(read(`${app}/mine.txt`), 'mine');
  });
});
