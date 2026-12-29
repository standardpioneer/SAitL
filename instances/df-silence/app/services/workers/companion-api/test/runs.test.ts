/** Runs the practice process against the real migrations in SQLite, with a stand-in model. */
import {beforeEach, describe, expect, it} from 'vitest';
import {handleRequest, type WorkerEnv} from '../src/worker';
import {countSentences} from '../src/runs';

declare const process: {getBuiltinModule(id: string): any};
const {DatabaseSync} = process.getBuiltinModule('node:sqlite');
const {readFileSync} = process.getBuiltinModule('node:fs');

let sqlite: any;

function database() {
  sqlite = new DatabaseSync(':memory:');
  for (const file of ['0003_intents.sql', '0004_workflow.sql', '0005_runs.sql', '0006_run_advice.sql']) {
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

/** What the model says next, in order. */
let replies: string[];
const ai = {
  run: async () => {
    const response = replies.shift();
    if (response === undefined) throw new Error('model unavailable');
    return {response};
  },
};
const pass = JSON.stringify({problems: [], left_out: ['the peppers']});
const fail = JSON.stringify({problems: ['dropped "only"'], left_out: []});

let env: WorkerEnv;
beforeEach(() => {
  env = {ALLOWED_USERS: 'owner@example.com', DB: database() as never, STORAGE: {} as never, AI: ai};
  replies = [];
  sqlite.exec(`INSERT INTO intent_revisions (id, revision, status, type, statement, author, date)
    VALUES ('i1', 1, 'active', 'invariant', 'One sentence.', 'a', '2026-01-01')`);
  sqlite.prepare('INSERT INTO workflow_versions VALUES (1, ?, ?, ?)')
    .run('2026-01-01', 'a', JSON.stringify({intents: {a: {id: 'i1', revision: 1, title: 'A'}}}));
});

async function call(path: string, body?: unknown) {
  const response = await handleRequest(
    new Request(`https://example.com${path}`, body ? {method: 'POST', body: JSON.stringify(body)} : {}),
    env,
    {access: {getIdentity: async () => ({email: 'owner@example.com'})}}
  );
  return {status: response.status, body: (await response.json()) as any};
}

const start = () => call('/api/runs', {note: 'Volunteers needed for the morning only.'});
const decide = (id: string, action: string, comment?: string) =>
  call(`/api/runs/${id}/decision`, {action, comment});

describe('runs', () => {
  it('waits for approval, and is done only after it', async () => {
    replies = ['Volunteers are needed for the morning only.', pass];
    const {body} = await start();
    expect([body.status, body.drafts[0].leftOut]).toEqual(['review', ['the peppers']]);
    expect((await decide(body.id, 'approve')).body.status).toBe('done');
    expect((await decide(body.id, 'approve')).status).toBe(409);
    expect((await call('/api/runs')).body.runs).toHaveLength(1);
  });

  it('rewrites a failed draft', async () => {
    replies = ['Volunteers are needed.', fail, 'Volunteers are needed for the morning only.', pass];
    const {body} = await start();
    expect([body.status, body.drafts.length]).toEqual(['review', 2]);
  });

  it('can change a draft still failing after two rewrites', async () => {
    replies = ['A.', fail, 'B.', fail, 'C.', fail];
    const {body} = await start();
    expect([body.status, body.drafts.length]).toEqual(['stuck', 3]);
    replies = ['D.', pass];
    const changed = await decide(body.id, 'change', 'say only');
    expect([changed.body.status, changed.body.drafts.at(-1).advice]).toEqual(['review', 'say only']);
  });

  it('counts words and sentences itself', async () => {
    const long = `${'word '.repeat(26).trim()}.`;
    replies = [long, pass, 'One. Two.', pass, 'Fine.', pass];
    const {body} = await start();
    expect(body.drafts[0].problems).toEqual(['26 words, more than 25']);
    expect(body.drafts[1].problems).toEqual(['not exactly one sentence']);
    expect(countSentences('See https://youtu.be/a?si=b for 1.5 hours.')).toBe(1);
  });

  it('keeps the note when the model fails or the check is unreadable, and never passes it', async () => {
    replies = ['A sentence.', 'looks fine to me', 'still not a verdict'];
    const {body} = await start();
    expect(body.status).toBe('failed');
    expect((await decide(body.id, 'approve')).status).toBe(409);
    replies = ['A sentence.', pass];
    expect((await call(`/api/runs/${body.id}/retry`, {})).body.status).toBe('review');
  });

  it('repeats a call once when the reply cannot be read', async () => {
    replies = ['A sentence.', '{"problems": [', pass];
    expect((await start()).body.status).toBe('review');
  });

  it('keeps a request through a failed call, and uses it on the next try', async () => {
    replies = ['A.', pass];
    const {body} = await start();
    replies = [];
    const failed = await decide(body.id, 'change', 'mention Rosa');
    expect([failed.body.status, failed.body.advice]).toEqual(['failed', 'mention Rosa']);
    replies = ['Rosa.', pass];
    expect((await call(`/api/runs/${body.id}/retry`, {})).body.drafts.at(-1).advice).toBe('mention Rosa');
  });

  it("takes the person's own sentence, and holds it to the same rules", async () => {
    replies = ['A.', pass];
    const {body} = await start();
    replies = [pass];
    const own = await decide(body.id, 'own', 'Volunteers: mornings only.');
    expect([own.body.status, own.body.drafts.at(-1).sentence, own.body.drafts.at(-1).drafter])
      .toEqual(['review', 'Volunteers: mornings only.', 'you']);
    replies = [fail];
    expect((await decide(body.id, 'own', 'Volunteers needed.')).body.status).toBe('stuck');
    replies = [];
    expect((await decide(body.id, 'own', 'Again.')).status).toBe(502);
  });

  it('asks a thin sentence about a long note to say more, and keeps it if that fails', async () => {
    const note = 'word '.repeat(45);
    replies = ['Too thin.', pass, 'Fuller but wrong.', fail, 'Still wrong.', fail];
    const {body} = await call('/api/runs', {note});
    expect([body.status, body.drafts.at(-1).sentence, body.drafts.length]).toEqual(['review', 'Too thin.', 4]);
  });

  it('lets the person overrule the check, but not a counted limit', async () => {
    replies = ['A.', fail, 'B.', fail, 'C.', fail];
    const {body} = await start();
    const approved = await decide(body.id, 'approve');
    expect([approved.body.status, approved.body.drafts.at(-1).overruled]).toEqual(['done', true]);
    const long = 'word '.repeat(30).trim() + '.';
    replies = [long, pass, long, pass, long, pass];
    expect((await decide((await start()).body.id, 'approve')).status).toBe(409);
  });

  it('can be dropped', async () => {
    replies = ['A.', pass];
    const {body} = await start();
    expect((await decide(body.id, 'drop')).body.status).toBe('dropped');
    expect((await decide(body.id, 'change', 'x')).status).toBe(409);
  });

  it('does not start on an empty note or a workflow that is out of date', async () => {
    expect((await call('/api/runs', {note: '  '})).status).toBe(400);
    sqlite.exec(`INSERT INTO intent_revisions (id, revision, status, type, statement, author, date)
      VALUES ('i2', 1, 'active', 'invariant', 'New.', 'a', '2026-01-02')`);
    expect((await start()).body.error).toBe('workflow-out-of-date');
  });
});
