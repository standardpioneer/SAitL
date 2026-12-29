/** Proposals against the real migrations in SQLite, with a stand-in model. */
import {beforeEach, describe, expect, it} from 'vitest';
import {handleRequest, type WorkerEnv} from '../src/worker';

declare const process: {getBuiltinModule(id: string): any};
const {DatabaseSync} = process.getBuiltinModule('node:sqlite');
const {readFileSync} = process.getBuiltinModule('node:fs');

function database() {
  const sqlite = new DatabaseSync(':memory:');
  for (const file of ['0003_intents.sql', '0004_workflow.sql']) {
    sqlite.exec(readFileSync(new URL(`../migrations/${file}`, import.meta.url), 'utf8'));
  }
  const statement = (sql: string, values: unknown[] = []) => {
    const rows = () => ({success: true, results: sqlite.prepare(sql).all(...values)});
    return {
      rows,
      bind: (...bound: unknown[]): any => statement(sql, bound),
      all: async () => rows(),
      run: async () => ({success: true, meta: sqlite.prepare(sql).run(...values)}),
    };
  };
  return {
    prepare: (sql: string) => statement(sql),
    batch: async (statements: Array<ReturnType<typeof statement>>) => statements.map((entry) => entry.rows()),
  };
}

let replies: string[];
const ai = {run: async () => ({response: replies.shift() ?? 'nonsense'})};
let env: WorkerEnv;

async function call(path: string, method: string, body?: object) {
  const response = await handleRequest(
    new Request(`http://app${path}`, {method, body: body && JSON.stringify(body)}),
    env,
    {access: {getIdentity: async () => ({email: 'a@example.com'})}} as any
  );
  return {status: response.status, body: (await response.json()) as any};
}

// Intents are numbered by date, so two must not share a millisecond.
const addIntent = async (statement: string) => {
  await new Promise((done) => setTimeout(done, 5));
  return (await call('/api/intents', 'POST', {type: 'invariant', statement})).body;
};

const answer = (number: number, extra: object = {}) => JSON.stringify({items: [
  {number, title: 'Short', steps: ['write', 'no-such-step'], does: 'Keep it short', clashes: [], ...extra}]});

beforeEach(async () => {
  replies = [];
  env = {DB: database(), ALLOWED_USERS: 'a@example.com', AI: ai} as any;
  const first = await addIntent('One sentence.');
  const saved = await call('/api/workflow', 'PUT', {
    intentVersion: 2,
    intents: {one: {id: first.id, revision: 1, title: 'One'}},
    stages: [{id: 's', title: 'S'}],
    tasks: [{id: 'write', title: 'Write', stage: 's', actorType: 'Agent', entry: 'a note', end: 'done',
      intents: ['one'], microtasks: [{text: 'Write it', actorType: 'Agent'}]}],
    handoffs: [],
  });
  expect(saved.status).toBe(201);
});

describe('workflow proposal', () => {
  it('has nothing to propose while the workflow matches the intents', async () => {
    expect((await call('/api/workflow/proposal', 'POST')).body).toEqual({needed: false});
  });

  it('applies a new intent to existing steps, names a clash, and saves nothing until accepted', async () => {
    await addIntent('Long is fine.');
    replies = [answer(2, {clashes: [{with: 1, why: 'Too long for one.'}]})];
    const {body} = await call('/api/workflow/proposal', 'POST');
    expect(body.changes).toMatchObject([{kind: 'added', steps: ['Write'], clashes: [{with: 'One sentence.'}]}]);
    expect(body.record.tasks[0].microtasks.map((entry: any) => entry.text)).toEqual(['Write it', 'Keep it short']);
    expect((await call('/api/workflow', 'GET')).body.latest.version).toBe(1);
    expect((await call('/api/workflow', 'PUT', body.record)).status).toBe(201);
    expect((await call('/api/workflow/proposal', 'POST')).body).toEqual({needed: false});
  });

  it('accepts an answer that is not wrapped in a list', async () => {
    await addIntent('Another.');
    replies = [JSON.stringify({items: JSON.parse(answer(2)).items[0]})];
    expect((await call('/api/workflow/proposal', 'POST')).status).toBe(200);
  });

  it('asks twice, then says no proposal could be made', async () => {
    await addIntent('Another.');
    replies = ['{', answer(2)];
    expect((await call('/api/workflow/proposal', 'POST')).status).toBe(200);
    replies = ['{', '{"items": []}'];
    expect((await call('/api/workflow/proposal', 'POST')).status).toBe(502);
  });
});
