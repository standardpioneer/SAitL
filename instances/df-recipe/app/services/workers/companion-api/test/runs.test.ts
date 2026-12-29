/** Runs through the API against the real migrations in SQLite, with a stand-in for the model. */
import {beforeEach, describe, expect, it} from 'vitest';
import {formatNumber, leadingAmount, parseAmount} from '../src/recipe';
import {handleRequest, type WorkerEnv} from '../src/worker';

declare const process: {getBuiltinModule(id: string): any};
const {DatabaseSync} = process.getBuiltinModule('node:sqlite');
const {readFileSync} = process.getBuiltinModule('node:fs');

function database() {
  const sqlite = new DatabaseSync(':memory:');
  for (const file of ['0003_intents.sql', '0004_workflow.sql', '0005_runs.sql']) {
    sqlite.exec(readFileSync(new URL(`../migrations/${file}`, import.meta.url), 'utf8'));
  }
  const statement = (sql: string, values: unknown[] = []) => {
    const rows = () => ({success: true, results: sqlite.prepare(sql).all(...values)});
    return {
      rows,
      bind: (...bound: unknown[]): any => statement(sql, bound),
      first: async () => sqlite.prepare(sql).get(...values) ?? null,
      all: async () => rows(),
      run: async () => ({success: true, meta: sqlite.prepare(sql).run(...values)}),
    };
  };
  return {
    prepare: (sql: string) => statement(sql),
    batch: async (statements: Array<ReturnType<typeof statement>>) => statements.map((entry) => entry.rows()),
  };
}

const RECIPE = 'Pancakes. Serves 4.\n1 1/2 cups flour\n2 eggs\nsalt to taste\nWhisk and fry.';
const good = [
  {line: '1 1/2 cups flour', amount: '1 1/2', unit: 'cups', name: 'flour'},
  {line: '2 eggs', amount: '2', unit: '', name: 'eggs'},
  {line: 'salt to taste', amount: null, unit: '', name: 'salt'},
];
let replies: {servings: number | null; ingredients: unknown[]; missing: string[]};
let env: WorkerEnv;
beforeEach(() => {
  replies = {servings: 4, ingredients: good, missing: []};
  env = {
    ALLOWED_USERS: 'owner@example.com', DB: database() as never, STORAGE: {} as never,
    AI: {run: async (_model, input: any) => ({response: JSON.stringify(
      input.messages[0].content.startsWith('You read') ? replies : {missing: replies.missing})})},
  };
});

const owner = {access: {getIdentity: async () => ({email: 'owner@example.com'})}};
async function call(path: string, body?: unknown) {
  const response = await handleRequest(
    new Request(`https://example.com/api/${path}`, body ? {method: 'POST', body: JSON.stringify(body)} : {}),
    env, owner);
  return {status: response.status, body: (await response.json()) as any};
}
const make = async (recipe = RECIPE) => {
  const {body} = await call('runs', {recipe, guests: 10});
  return (await call(`runs/${body.run.id}/make`, {})).body.run;
};

describe('amounts', () => {
  it('reads the forms recipes use', () => {
    expect(parseAmount('1 1/2')).toEqual([1.5]);
    expect(parseAmount('1½')).toEqual([1.5]);
    expect(parseAmount('2-3')).toEqual([2, 3]);
    expect(parseAmount('some')).toBeNull();
    expect(leadingAmount('1 (14 oz) can tomatoes')).toEqual([1]);
    expect([formatNumber(3.75), formatNumber(2.5), formatNumber(2.625), formatNumber(0.4)])
      .toEqual(['3 3/4', '2 1/2', '2 5/8', '0.4']);
  });
});

describe('a run', () => {
  it('scales every amount and waits for approval', async () => {
    const run = await make();
    expect(run.status).toBe('ready');
    expect(run.items.map((item: any) => item.scaled)).toEqual(['3 3/4', '5', undefined]);
    expect((await call(`runs/${run.id}/approve`, {})).body.run.status).toBe('approved');
    expect((await call('runs/latest')).body.run.status).toBe('approved');
  });

  it('leaves an amount given only in words to the cook', async () => {
    replies.ingredients = [good[0], good[1], {line: 'salt to taste', amount: 'to taste', unit: '', name: 'salt'}];
    expect((await make()).status).toBe('ready');
  });

  it('keeps the amounts of a table and of lines with units, whatever the model copies', async () => {
    replies.ingredients = [
      {line: '- 4 cups beans', amount: '4 cups', unit: 'cups', name: 'beans'},
      {line: 'Olive oil', amount: null, unit: 'tbsp', name: 'olive oil'},
    ];
    const run = await make('Salad. Serves 4.\n- 4 cups beans\n| Ingredient | Quantity |\n| --- | --- |\n| Olive oil | 4 tbsp |');
    expect(run.status).toBe('ready');
    expect(run.items.map((item: any) => item.scaled)).toEqual(['10', '10']);
  });

  it('does not let an empty box discard a number', async () => {
    replies.ingredients = [good[0], good[1], {line: 'Fry in 2 pans.', amount: null, unit: '', name: 'butter'}];
    const run = await make(RECIPE.replace('Whisk and fry.', 'Fry in 2 pans.'));
    expect((await call(`runs/${run.id}/fix`, {problem: 0, action: 'set', amount: ''})).status).toBe(400);
    expect((await call(`runs/${run.id}/fix`, {problem: 0, action: 'none'})).body.run.status).toBe('ready');
  });

  it('keeps what is short on the list from shop to shop', async () => {
    const run = await make();
    await call(`runs/${run.id}/approve`, {});
    await call(`runs/${run.id}/mark`, {item: 0, got: 'some', amount: '2'});
    await call(`runs/${run.id}/mark`, {item: 1, got: 'enough'});
    const second = (await call(`runs/${run.id}/leave`, {})).body.run;
    expect([second.status, second.shop]).toEqual(['approved', 2]);
    expect(second.items.map((item: any) => [item.done ?? false, item.need])).toEqual(
      [[false, '1 3/4'], [true, '5'], [false, undefined]]);
    await call(`runs/${run.id}/mark`, {item: 0, got: 'some', amount: '1 3/4'});
    await call(`runs/${run.id}/mark`, {item: 2, got: 'enough'});
    expect((await call(`runs/${run.id}/leave`, {})).body.run.status).toBe('done');
    expect((await call(`runs/${run.id}/mark`, {item: 0, got: 'none'})).status).toBe(409);
  });

  it('records stopping while short as stopped, not done', async () => {
    const run = await make();
    expect((await call(`runs/${run.id}/mark`, {item: 0, got: 'enough'})).status).toBe(409);
    await call(`runs/${run.id}/approve`, {});
    expect((await call(`runs/${run.id}/stop`, {})).body.run.status).toBe('stopped');
  });

  it('keeps what was typed when the model fails', async () => {
    env.AI = {run: async () => { throw new Error('down'); }};
    const {body} = await call('runs', {recipe: RECIPE, guests: 10});
    expect((await call(`runs/${body.run.id}/make`, {})).status).toBe(502);
    expect((await call('runs/latest')).body.run.recipe).toBe(RECIPE);
  });

  it('asks how many it serves, and does not accept a made-up count', async () => {
    replies.servings = 6;
    const run = await make(RECIPE.replace(' Serves 4.', ''));
    expect(run.status).toBe('needs-servings');
    expect((await call(`runs/${run.id}/approve`, {})).status).toBe(409);
    expect((await call(`runs/${run.id}/servings`, {servings: 5})).body.run.items[1].scaled).toBe('4');
  });

  it('will not offer a wrongly read or missing line for approval until it is settled', async () => {
    replies.ingredients = [{line: 'Juice of 2 limes', amount: '3', unit: '', name: 'lime'}, good[2]];
    replies.missing = ['2 eggs'];
    const run = await make(`${RECIPE}\nJuice of 2 limes`);
    expect(run.status).toBe('fix');
    expect(run.problems.map((problem: any) => problem.kind)).toEqual(['amount', 'missing']);
    expect((await call(`runs/${run.id}/approve`, {})).status).toBe(409);
    await call(`runs/${run.id}/fix`, {problem: 0, action: 'set', amount: '2'});
    const fixed = (await call(`runs/${run.id}/fix`, {problem: 0, action: 'add', name: 'eggs', amount: '2'})).body.run;
    expect(fixed.status).toBe('ready');
    expect(fixed.items.map((item: any) => item.scaled)).toEqual(['5', undefined, '5']);
  });
});
