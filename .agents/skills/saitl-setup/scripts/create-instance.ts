#!/usr/bin/env node
/**
 * Creates a Companion App instance from dF4cf, with its own D1, R2 and KV on Cloudflare.
 * Design: docs/INSTANCE_CREATION_DESIGN.md
 *
 * No dependencies: it runs before anything is installed. Node runs this TypeScript directly,
 * so use only syntax that can be stripped (no enums, namespaces or parameter properties).
 */
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import {basename, join, relative, resolve} from 'node:path';
import process from 'node:process';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';
import {approvedUsersWarning} from './users.ts';

const root = resolve(fileURLToPath(new URL('../../../../', import.meta.url)));
const defaultTemplate = 'https://github.com/datafundamentals/dF4cf.git';
const templateSchemaVersion = 2;
/** Left out of the copy: they describe or configure the template's own repository. */
const notCopied = ['.git', '.vscode', 'WHAT_THIS_FOLDER_IS.md', 'README.md'];
const basePorts = {app: 4178, auth: 8787, api: 8788};
const apiWorker = 'services/workers/companion-api';
const apiPackage = '@df/companion-api-worker';
/**
 * The domain that instances of each name prefix are published under, or null for none. Private,
 * so that nobody else is given these domains; deployment-zones.example.json shows the form.
 */
const zonesFile = join(root, 'deployment-zones.json');

const usage = `Usage:
  node ${relative(process.cwd(), fileURLToPath(import.meta.url))} <name> --user <email> [options]

  <name>                lowercase letters, digits and hyphens, at most 40 characters
  --user <email>        an approved user; repeat for each one
  --identity <email>    who you are when running locally (default: the first user)
  --account <id>        Cloudflare account ID, needed only if you have several
  --storage local       simulate D1, R2 and KV instead of creating them on Cloudflare
  --dry-run             show what would happen and change nothing
  --recreate            replace app/ with a fresh copy, keeping Cloudflare resources and data
  --same-commit         with --recreate, rebuild from the recorded dF4cf commit
  --discard-changes     with --recreate, allow uncommitted work in app/ to be lost
  --template <source>   dF4cf repository to copy (default: ${defaultTemplate})`;

type Kind = 'd1' | 'r2' | 'kv';
const kinds: Kind[] = ['d1', 'r2', 'kv'];
const kindNames: Record<Kind, string> = {d1: 'D1 database', r2: 'R2 bucket', kv: 'KV namespace'};

interface Resource {
  /** "creating" records our intent before the request, so an interrupted run can adopt it. */
  state: 'creating' | 'created';
  id?: string;
}

interface Instance {
  schemaVersion: 1;
  name: string;
  resourceName: string;
  slot: number;
  storage: 'local' | 'remote';
  template: {repository: string; commit: string};
  createdAt: string;
  accountId?: string;
  resources: Partial<Record<Kind, Resource>>;
  /** Migrations applied to the remote database: file name to content hash. */
  migrations: Record<string, string>;
  done: {copy?: boolean; local?: boolean; verified?: boolean};
}

interface Users {
  approvedUsers: string[];
  localIdentity: {email: string; name: string};
}

/** A problem the person can act on, reported without a stack trace. */
class Stop extends Error {}

const {values: options, positionals} = parseArguments();

function parseArguments() {
  try {
    return parseArgs({
      allowPositionals: true,
      options: {
        user: {type: 'string', multiple: true},
        identity: {type: 'string'},
        account: {type: 'string'},
        storage: {type: 'string'},
        template: {type: 'string'},
        'dry-run': {type: 'boolean'},
        recreate: {type: 'boolean'},
        'same-commit': {type: 'boolean'},
        'discard-changes': {type: 'boolean'},
        help: {type: 'boolean'},
      },
    });
  } catch (error) {
    console.error(`${(error as Error).message}\n\n${usage}`);
    process.exit(2);
  }
}

// ---------------------------------------------------------------------------- small helpers

function say(message: string): void {
  console.log(`\n==> ${message}`);
}

function readJson<T>(path: string): T {
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as T;
  } catch (error) {
    throw new Stop(`Cannot read ${path}: ${(error as Error).message}`);
  }
}

function writeJson(path: string, value: unknown): void {
  writeFileSync(`${path}.tmp`, `${JSON.stringify(value, null, 2)}\n`);
  renameSync(`${path}.tmp`, path);
}

interface Result {
  ok: boolean;
  output: string;
  stdout: string;
}

function capture(command: string, args: string[], cwd: string): Result {
  const result = spawnSync(command, args, {cwd, encoding: 'utf8', env: process.env});
  const stdout = result.stdout ?? '';
  return {
    ok: result.status === 0,
    stdout,
    output: `${stdout}${result.stderr ?? ''}${result.error?.message ?? ''}`.trim(),
  };
}

/** Runs a command that reports its own progress. No stdin, so nothing waits for an answer. */
function run(command: string, args: string[], cwd: string, what: string): void {
  const result = spawnSync(command, args, {cwd, stdio: ['ignore', 'inherit', 'inherit'], env: process.env});
  if (result.status !== 0) throw new Stop(`${what} failed. The output above says why.`);
}

function must(result: Result, what: string): string {
  if (!result.ok) throw new Stop(`${what} failed:\n${result.output}`);
  return result.stdout;
}

async function portIsFree(port: number): Promise<boolean> {
  return new Promise((done) => {
    const probe = createServer();
    probe.once('error', () => done(false));
    probe.listen(port, '127.0.0.1', () => probe.close(() => done(true)));
  });
}

const portsOfSlot = (slot: number) => ({
  app: basePorts.app + 10 * slot,
  auth: basePorts.auth + 10 * slot,
  api: basePorts.api + 10 * slot,
});

// ---------------------------------------------------------------------------- where things are

function paths(name: string) {
  const directory = join(root, 'instances', name);
  return {
    directory,
    record: join(directory, 'instance.json'),
    app: join(directory, 'app'),
    next: join(directory, '.app-new'),
    previous: join(directory, '.app-old'),
  };
}

function save(instance: Instance): void {
  writeJson(paths(instance.name).record, instance);
}

async function freeSlot(): Promise<number> {
  const instances = join(root, 'instances');
  const taken = new Set<number>();
  for (const name of existsSync(instances) ? readdirSync(instances) : []) {
    const record = paths(name).record;
    if (existsSync(record)) taken.add(readJson<Instance>(record).slot);
  }
  for (let slot = 1; slot < 100; slot++) {
    if (taken.has(slot)) continue;
    const free = await Promise.all(Object.values(portsOfSlot(slot)).map(portIsFree));
    if (free.every(Boolean)) return slot;
  }
  throw new Stop('No free set of ports was found.');
}

// ---------------------------------------------------------------------------- inputs and checks

const emailPattern = /^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/;

function usersFromOptions(): Users | undefined {
  const approvedUsers = options.user ?? [];
  if (!approvedUsers.length) {
    if (options.identity) throw new Stop('--identity needs --user as well.');
    return undefined;
  }
  const bad = approvedUsers.filter((email) => !emailPattern.test(email));
  if (bad.length) throw new Stop(`Not an email address: ${bad.join(', ')}`);
  const email = options.identity ?? approvedUsers[0];
  if (!approvedUsers.includes(email)) throw new Stop('--identity must be one of the --user addresses.');
  return {approvedUsers, localIdentity: {email, name: email.split('@')[0]}};
}

function checkInputs(name: string): void {
  if (name.length > 40 || !/^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/.test(name)) {
    throw new Stop('The name must be at most 40 lowercase letters, digits or hyphens, ' +
      'starting and ending with a letter or digit.');
  }
  if (options.storage && options.storage !== 'local' && options.storage !== 'remote') {
    throw new Stop('--storage must be "local" or "remote".');
  }
  if (options.account && !/^[0-9a-f]{32}$/i.test(options.account)) {
    throw new Stop('--account must be a 32 character account ID.');
  }
  if ((options['same-commit'] || options['discard-changes']) && !options.recreate) {
    throw new Stop('--same-commit and --discard-changes only apply with --recreate.');
  }
}

function checkTools(): void {
  const problems: string[] = [];
  const [major, minor] = process.versions.node.split('.').map(Number);
  if (major < 22 || (major === 22 && minor < 18)) {
    problems.push(`Node 22.18 or later is needed; this is ${process.versions.node}`);
  }
  for (const tool of ['pnpm', 'git']) {
    if (!capture(tool, ['--version'], root).ok) problems.push(`${tool} was not found`);
  }
  if (problems.length) throw new Stop(`Not ready:\n- ${problems.join('\n- ')}`);
}

// ---------------------------------------------------------------------------- the template

/** Clones the template into a temporary folder. */
function fetchTemplate(repository: string, commit?: string): {folder: string; commit: string} {
  const folder = mkdtempSync(join(tmpdir(), 'saitl-template-'));
  try {
    const branch = commit ? [] : ['--depth', '1', '--branch', 'main'];
    must(capture('git', ['clone', '--quiet', ...branch, repository, folder], root), `Fetching ${repository}`);
    if (commit) {
      must(capture('git', ['checkout', '--quiet', '--detach', commit], folder), `Checking out ${commit}`);
    }
    const head = must(capture('git', ['rev-parse', 'HEAD'], folder), 'Reading the commit').trim();
    checkTemplate(folder, head);
    return {folder, commit: head};
  } catch (error) {
    rmSync(folder, {recursive: true, force: true});
    throw error;
  }
}

/** Verifies the few things this script relies on, so the template can change freely behind them. */
function checkTemplate(folder: string, commit: string): void {
  const scripts = (path: string) =>
    existsSync(join(folder, path)) ? (readJson<{scripts?: object}>(join(folder, path)).scripts ?? {}) : {};
  const problems: string[] = [];
  const config = join(folder, 'companion.config.json');
  const version = existsSync(config) ? readJson<{schemaVersion?: number}>(config).schemaVersion : undefined;
  if (version !== templateSchemaVersion) {
    problems.push(`companion.config.json has schemaVersion ${version}, not ${templateSchemaVersion}`);
  }
  for (const [file, names] of [
    ['package.json', ['build', 'test:unit', 'smoke']],
    [`${apiWorker}/package.json`, ['db:migrate', 'preflight']],
  ] as const) {
    for (const name of names) {
      if (!(name in scripts(file))) problems.push(`${file} has no "${name}" script`);
    }
  }
  if (problems.length) {
    throw new Stop(`dF4cf at ${commit.slice(0, 7)} is not a template this script understands:\n- ` +
      problems.join('\n- '));
  }
}

function copyTemplate(from: string, to: string): void {
  cpSync(from, to, {
    recursive: true,
    verbatimSymlinks: true,
    filter: (source) => !notCopied.includes(relative(from, source)),
  });
}

interface Deployment {
  siteOrigin: string;
  zoneName: string;
  accessAudience: string;
}

/** The domain for this name, or undefined if its prefix has none. */
function zoneFor(name: string): string | undefined {
  if (!existsSync(zonesFile)) return undefined;
  const zones = readJson<Record<string, unknown>>(zonesFile);
  const valid = typeof zones === 'object' && zones !== null && !Array.isArray(zones) &&
    Object.values(zones).every((zone) => zone === null ||
      (typeof zone === 'string' && /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(zone)));
  if (!valid) {
    throw new Stop(`${zonesFile} must map each name prefix to a domain such as "example.com", or to null.`);
  }
  const prefix = Object.keys(zones).find((start) => name.startsWith(start));
  return prefix ? ((zones[prefix] as string | null) ?? undefined) : undefined;
}

/** An address already chosen for the instance wins over the one its name suggests. */
function deploymentFor(name: string, template?: Deployment, current?: Deployment): Deployment | undefined {
  if (current && current.zoneName !== 'example.com') return current;
  const zoneName = zoneFor(name);
  if (!zoneName || !template) return template;
  return {...template, siteOrigin: `https://${name}.${zoneName}`, zoneName};
}

/** Writes the instance's settings, leaving every other template setting as it is. */
function configure(
  app: string,
  instance: Instance,
  users: Users,
  storage: 'local' | 'remote',
  current?: Deployment
): void {
  const path = join(app, 'companion.config.json');
  const settings = readJson<Record<string, unknown>>(path);
  settings.name = instance.resourceName;
  settings.storage = storage;
  settings.ports = portsOfSlot(instance.slot);
  if (instance.accountId) settings.accountId = instance.accountId;
  if (instance.resources.d1?.id) settings.d1DatabaseId = instance.resources.d1.id;
  if (instance.resources.kv?.id) settings.kvNamespaceId = instance.resources.kv.id;
  const deployment = settings.deployment as Deployment | undefined;
  settings.deployment = deploymentFor(instance.name, deployment, current ?? deployment);
  writeJson(path, settings);
  writeJson(join(app, 'companion.users.json'), users);
}

function prove(app: string): void {
  say('Installing, building and testing the copy');
  run('pnpm', ['install', '--frozen-lockfile'], app, 'Installing');
  run('pnpm', ['build'], app, 'The build');
  run('pnpm', ['test:unit'], app, 'The unit tests');
}

// ---------------------------------------------------------------------------- Cloudflare

function wrangler(app: string, args: string[]): Result {
  return capture('pnpm', ['exec', 'wrangler', ...args], join(app, apiWorker));
}

/** Parses JSON that Wrangler may precede with a banner. */
function parseListing<T>(output: string, what: string): T {
  const start = output.search(/^[[{]/m);
  try {
    return JSON.parse(output.slice(start)) as T;
  } catch {
    throw new Stop(`${what} returned something unexpected:\n${output}`);
  }
}

/** The ID of the resource with this name, or undefined if there is none. */
function findResource(app: string, kind: Kind, name: string): string | undefined {
  if (kind === 'r2') {
    const result = wrangler(app, ['r2', 'bucket', 'info', name, '--json']);
    if (result.ok) return name;
    // 10006 is Cloudflare's "bucket does not exist"; anything else is a real failure.
    if (result.output.includes('10006')) return undefined;
    throw new Stop(`Cannot check R2. Is it enabled on this account?\n${result.output}`);
  }
  if (kind === 'd1') {
    const list = parseListing<Array<{name: string; uuid: string}>>(
      must(wrangler(app, ['d1', 'list', '--json']), 'Listing D1 databases'), 'Listing D1 databases');
    return list.find((entry) => entry.name === name)?.uuid;
  }
  const list = parseListing<Array<{id: string; title: string}>>(
    must(wrangler(app, ['kv', 'namespace', 'list']), 'Listing KV namespaces'), 'Listing KV namespaces');
  return list.find((entry) => entry.title === name)?.id;
}

function chooseAccount(app: string, instance: Instance): string {
  const directory = join(app, apiWorker);
  const signIn = `Sign in first:\n  cd ${directory}\n  pnpm exec wrangler login`;
  const result = wrangler(app, ['whoami', '--json']);
  if (!result.ok) throw new Stop(`Wrangler is not signed in to Cloudflare.\n${signIn}`);
  const who = parseListing<{loggedIn: boolean; accounts: Array<{id: string; name: string}>}>(
    result.stdout, 'wrangler whoami');
  if (!who.loggedIn) throw new Stop(`Wrangler is not signed in to Cloudflare.\n${signIn}`);

  const listing = who.accounts.map((account) => `  ${account.id}  ${account.name}`).join('\n');
  const wanted = instance.accountId ?? options.account;
  if (instance.accountId && options.account && options.account !== instance.accountId) {
    throw new Stop(`This instance belongs to account ${instance.accountId}, not ${options.account}.`);
  }
  if (wanted) {
    if (who.accounts.some((account) => account.id === wanted)) return wanted;
    throw new Stop(`Wrangler is not signed in to account ${wanted}. It has:\n${listing}`);
  }
  if (who.accounts.length === 1) return who.accounts[0].id;
  throw new Stop(`Choose an account with --account:\n${listing}`);
}

/**
 * Makes sure the three resources exist and are this instance's own. All are checked before any
 * is created, and a resource this instance did not set out to create is never taken over.
 */
function provision(app: string, instance: Instance): void {
  say('Checking Cloudflare');
  instance.accountId = chooseAccount(app, instance);
  process.env.CLOUDFLARE_ACCOUNT_ID = instance.accountId;
  const name = instance.resourceName;

  const found = new Map(kinds.map((kind) => [kind, findResource(app, kind, name)]));
  for (const kind of kinds) {
    const record = instance.resources[kind];
    const id = found.get(kind);
    if (!record && id) {
      throw new Stop(`A ${kindNames[kind]} called '${name}' already exists, and this instance did not ` +
        'create it. Nothing was changed. Choose another instance name, or remove it yourself.');
    }
    if (record?.state === 'created' && record.id !== id) {
      throw new Stop(`The ${kindNames[kind]} '${name}' recorded in instance.json ` +
        `${id ? 'has been replaced by another' : 'no longer exists'}. Nothing was changed.`);
    }
  }
  save(instance);

  for (const kind of kinds) {
    if (instance.resources[kind]?.state === 'created') continue;
    let id = found.get(kind);
    if (!id) {
      say(`Creating the ${kindNames[kind]} '${name}'`);
      instance.resources[kind] = {state: 'creating'};
      save(instance);
      const command = {d1: ['d1', 'create'], r2: ['r2', 'bucket', 'create'], kv: ['kv', 'namespace', 'create']};
      const created = wrangler(app, [...command[kind], name]);
      id = findResource(app, kind, name);
      if (!id) {
        delete instance.resources[kind];
        save(instance);
        throw new Stop(`Creating the ${kindNames[kind]} failed:\n${created.output}`);
      }
    }
    instance.resources[kind] = {state: 'created', id};
    save(instance);
  }
}

function migrationsOf(app: string): Record<string, string> {
  const folder = join(app, apiWorker, 'migrations');
  const files = existsSync(folder) ? readdirSync(folder).filter((file) => file.endsWith('.sql')).sort() : [];
  return Object.fromEntries(files.map((file) =>
    [file, createHash('sha256').update(readFileSync(join(folder, file))).digest('hex')]));
}

// ---------------------------------------------------------------------------- the two commands

/** Everything after the copy is proven: resources, migrations and the smoke test. */
function connectAndVerify(instance: Instance, users: Users): void {
  const {app} = paths(instance.name);
  if (instance.storage === 'remote') {
    provision(app, instance);
    configure(app, instance, users, 'remote');
    say('Confirming the IDs belong to resources of this name');
    run('pnpm', ['--filter', apiPackage, 'preflight'], app, 'The resource check');
  }
  say('Applying database migrations');
  run('pnpm', ['--filter', apiPackage, 'db:migrate'], app, 'Migrating the database');
  if (instance.storage === 'remote') {
    instance.migrations = migrationsOf(app);
    save(instance);
  }
  say('Running the smoke test');
  run('pnpm', ['smoke'], app, 'The smoke test');
  instance.done.verified = true;
  save(instance);
}

/** How to publish it, if it has an address to publish to. */
function publishing(name: string, app: string): string {
  const {deployment} = readJson<{deployment?: Deployment}>(join(app, 'companion.config.json'));
  if (!deployment || deployment.zoneName === 'example.com') {
    const why = existsSync(zonesFile) ? '' :
      `\n${zonesFile} is missing. To give names an address, copy deployment-zones.example.json\n` +
      'to it, put in your domains and run this again.';
    return `\n'${name}' has no web address, so it cannot be deployed.${why}\n`;
  }
  return `
Publish it to ${deployment.siteOrigin} when you are ready:
  cd ${app}
  pnpm deploy:companion-app --apply-migrations
`;
}

/** Last, so that it is seen. */
function warnOfPlaceholderUsers(app: string): void {
  const warning = approvedUsersWarning(readJson<Users>(join(app, 'companion.users.json')).approvedUsers);
  if (warning) console.log(`\n${warning}`);
}

function report(instance: Instance): void {
  const {app} = paths(instance.name);
  const where = instance.storage === 'remote'
    ? `Cloudflare D1, R2 and KV called '${instance.resourceName}'`
    : 'simulated D1, R2 and KV on this computer';
  say(`'${instance.name}' is ready, using ${where}.

Start it:
  cd ${app}
  pnpm dev
Then open http://localhost:${portsOfSlot(instance.slot).app}
${publishing(instance.name, app)}
Nothing has been added to Git.`);
  warnOfPlaceholderUsers(app);
}

function describePlan(name: string, instance: Instance | undefined, repository: string, slot: number): void {
  const storage = options.storage ?? instance?.storage ?? 'remote';
  const resourceName = instance?.resourceName ?? `saitl-${name}`;
  const {app, auth, api} = portsOfSlot(slot);
  const commit = options['same-commit'] ? instance?.template.commit : 'the latest main';
  console.log(`Dry run: nothing will be changed.

  Instance   ${relative(root, paths(name).directory)}
  Template   ${repository} (${options.recreate || !instance ? commit : instance.template.commit})
  Ports      app ${app}, auth ${auth}, API ${api}
  Storage    ${storage === 'remote'
    ? `D1, R2 and KV called '${resourceName}' (${instance?.resources.d1 ? 'recorded' : 'to be created'})`
    : 'simulated on this computer'}`);
}

async function create(name: string): Promise<void> {
  const {directory, record, app} = paths(name);
  const existing = existsSync(record) ? readJson<Instance>(record) : undefined;
  if (!existing && existsSync(app)) {
    throw new Stop(`${app} already exists and was not made by this script. Nothing was changed.`);
  }
  if (existing?.storage === 'remote' && options.storage === 'local') {
    throw new Stop('This instance uses Cloudflare storage. To switch, edit "storage" in ' +
      'app/companion.config.json.');
  }

  const usersFile = join(app, 'companion.users.json');
  const users = usersFromOptions() ?? (existsSync(usersFile) ? readJson<Users>(usersFile) : undefined);
  if (!users) throw new Stop('Give at least one --user <email>.');

  const repository = options.template ?? existing?.template.repository ?? defaultTemplate;
  const slot = existing?.slot ?? (await freeSlot());
  if (options['dry-run']) return describePlan(name, existing, repository, slot);

  const storage = (options.storage as Instance['storage'] | undefined) ?? existing?.storage ?? 'remote';
  if (existing?.done.verified && existing.storage === storage && existsSync(join(app, 'node_modules')) &&
      !options.user && !awaitsAddress(name, app)) {
    console.log('This instance was already created and verified. Nothing to do.');
    return report(existing);
  }

  let instance: Instance;
  if (existing?.done.copy && existsSync(app)) {
    instance = existing;
  } else {
    say(`Fetching ${repository}`);
    const template = fetchTemplate(repository, existing?.template.commit);
    try {
      instance = existing ?? {
        schemaVersion: 1,
        name,
        resourceName: `saitl-${name}`,
        slot,
        storage,
        template: {repository, commit: template.commit},
        createdAt: new Date().toISOString(),
        resources: {},
        migrations: {},
        done: {},
      };
      say(`Copying dF4cf ${template.commit.slice(0, 7)} into ${relative(root, app)}`);
      mkdirSync(directory, {recursive: true});
      // Recorded first, so that an interrupted copy is recognised as this script's own.
      instance.done = {};
      save(instance);
      // Anything here is the remains of a copy that did not finish.
      rmSync(app, {recursive: true, force: true});
      copyTemplate(template.folder, app);
      instance.done.copy = true;
      save(instance);
    } finally {
      rmSync(template.folder, {recursive: true, force: true});
    }
  }

  instance.storage = storage;
  instance.done.verified = false;
  // The app keeps its own storage setting until Cloudflare has been checked.
  configure(app, instance, users, instance.done.local ? storageOf(app) : 'local');
  save(instance);

  if (!instance.done.local || !existsSync(join(app, 'node_modules'))) {
    prove(app);
    instance.done.local = true;
    save(instance);
  }
  connectAndVerify(instance, users);
  report(instance);
}

/** True when the instance has no address yet but its name now has a domain. */
function awaitsAddress(name: string, app: string): boolean {
  const zone = zoneFor(name);
  const {deployment} = readJson<{deployment?: Deployment}>(join(app, 'companion.config.json'));
  return Boolean(zone) && zone !== 'example.com' && deployment?.zoneName === 'example.com';
}

function storageOf(app: string): 'local' | 'remote' {
  return readJson<{storage: 'local' | 'remote'}>(join(app, 'companion.config.json')).storage;
}

/** Refuses to replace app/ when Git could not give back what would be overwritten. */
function assertNothingToLose(app: string): void {
  if (options['discard-changes']) return;
  const override = 'Commit your work first, or pass --discard-changes to lose it.';
  const path = relative(root, app);
  if (capture('git', ['check-ignore', '--quiet', path], root).ok) {
    throw new Stop(`${path} is ignored by Git, so it has no history. ${override}`);
  }
  const status = capture('git', ['status', '--porcelain', '--', path], root);
  if (!status.ok) throw new Stop(`Cannot ask Git about ${path}. ${override}\n${status.output}`);
  if (status.stdout.trim()) {
    throw new Stop(`${path} has changes that are not committed. ${override}`);
  }
}

async function recreate(name: string): Promise<void> {
  const {record, app, next, previous} = paths(name);
  if (!existsSync(record)) {
    throw new Stop(`There is no instance '${name}' to re-create: ${record} is missing.`);
  }
  const instance = readJson<Instance>(record);
  if (options.storage && options.storage !== instance.storage) {
    throw new Stop('--recreate keeps the current storage. Change it with a separate run.');
  }
  // A swap that was interrupted leaves the old app aside; put it back before anything else.
  if (!options['dry-run'] && !existsSync(app) && existsSync(previous)) renameSync(previous, app);

  const usersFile = join(app, 'companion.users.json');
  const users = usersFromOptions() ?? (existsSync(usersFile) ? readJson<Users>(usersFile) : undefined);
  if (!users) throw new Stop('app/companion.users.json is missing. Give at least one --user <email>.');
  const repository = options.template ?? instance.template.repository;
  if (options['dry-run']) return describePlan(name, instance, repository, instance.slot);
  if (existsSync(app)) assertNothingToLose(app);

  say(`Fetching ${repository}`);
  const template = fetchTemplate(repository, options['same-commit'] ? instance.template.commit : undefined);
  console.log(`Replacing dF4cf ${instance.template.commit.slice(0, 7)} with ${template.commit.slice(0, 7)}`);
  try {
    rmSync(next, {recursive: true, force: true});
    copyTemplate(template.folder, next);
    if (instance.storage === 'remote') {
      const offered = migrationsOf(next);
      const conflicts = Object.entries(instance.migrations).filter(([file, hash]) => offered[file] !== hash);
      if (conflicts.length) {
        throw new Stop('The database already has migrations that the new copy lacks or has changed: ' +
          `${conflicts.map(([file]) => file).join(', ')}. app/ was left as it was.`);
      }
    }
    const kept = join(app, 'companion.config.json');
    configure(next, instance, users, 'local',
      existsSync(kept) ? readJson<{deployment?: Deployment}>(kept).deployment : undefined);
    prove(next);
    // pnpm writes absolute paths under node_modules, so install again after the move.
    removeInstalled(next);

    rmSync(previous, {recursive: true, force: true});
    if (existsSync(app)) renameSync(app, previous);
    renameSync(next, app);
  } finally {
    rmSync(template.folder, {recursive: true, force: true});
    rmSync(next, {recursive: true, force: true});
  }
  rmSync(previous, {recursive: true, force: true});

  instance.template = {repository, commit: template.commit};
  instance.done = {copy: true};
  save(instance);
  say('Installing in place');
  run('pnpm', ['install', '--frozen-lockfile'], app, 'Installing');
  run('pnpm', ['build'], app, 'The build');
  instance.done.local = true;
  save(instance);
  connectAndVerify(instance, users);
  report(instance);
}

function removeInstalled(folder: string): void {
  for (const entry of readdirSync(folder, {withFileTypes: true})) {
    if (!entry.isDirectory()) continue;
    const path = join(folder, entry.name);
    if (['node_modules', '.turbo', '.wrangler'].includes(basename(path))) {
      rmSync(path, {recursive: true, force: true});
    } else {
      removeInstalled(path);
    }
  }
}

try {
  if (options.help) {
    console.log(usage);
  } else if (positionals.length !== 1) {
    console.error(usage);
    process.exitCode = 2;
  } else {
    const [name] = positionals;
    checkInputs(name);
    checkTools();
    await (options.recreate ? recreate(name) : create(name));
  }
} catch (error) {
  if (!(error instanceof Stop)) throw error;
  console.error(`\nStopped: ${error.message}`);
  if (positionals[0] && existsSync(paths(positionals[0]).record)) {
    console.error('\nNothing is deleted automatically. Fix the problem and run the same command again.');
  }
  process.exitCode = 1;
}
