/**
 * One run of the workflow: read, scale, check, fix, approve, then shop by shop until there is
 * enough of everything or the person stops.
 */
import type {D1Database} from './d1';
import {HttpError, jsonBody, jsonResponse, text} from './http';
import {activeIntents} from './intents';
import type {AiBinding} from './models';
import {formatNumber, hasNumber, leadingAmount, parseAmount, recipeLines, scale} from './recipe';

export const RUN_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
/** The same shapes as packages/types, which this Worker does not depend on. */
interface RunItem {
  /** The recipe line it came from. */
  line: string;
  name: string;
  unit: string;
  /** The recipe's amount: one number, a range as two, or null where the recipe gives none. */
  amount: number[] | null;
  /** The amount to buy, as text, worked out by the server. */
  scaled?: string;
  /** What was marked at the shop now being visited. */
  mark?: {got: 'enough' | 'some' | 'none'; amount?: number[]};
  /** How much was brought from earlier shops, where the recipe gives an amount. */
  found?: number;
  /** Enough has been found. */
  done?: boolean;
  /** What is still to get, as text, worked out by the server. */
  need?: string;
}

interface RunProblem {
  kind: 'amount' | 'missing';
  line: string;
  /** For an amount: which item it is about. */
  item?: number;
}

interface Run {
  id: string;
  recipe: string;
  guests: number;
  /** How many the recipe serves; null until it is read or typed. */
  servings: number | null;
  items: RunItem[] | null;
  problems: RunProblem[];
  /** 'approved' is being shopped for; 'done' has everything; 'stopped' ended while short. */
  status: 'saved' | 'needs-servings' | 'fix' | 'ready' | 'approved' | 'done' | 'stopped' | 'dropped';
  /** Which shop this is, from 1. */
  shop?: number;
  intentVersion: number;
  workflowVersion: number | null;
}

/** The first try and two more, as the workflow says. */
const TRIES = 3;

const READ = `You read recipes. Reply with JSON only, no other words:
{"servings": number or null, "ingredients": [{"line": string, "amount": string or null, "unit": string, "name": string}]}
servings: how many people the recipe says it serves, or null if it does not say. Never guess.
One entry for every ingredient, including those with no amount. Ignore method steps, and ingredients only suggested as variations, extras or substitutes.
line: the whole recipe line, copied exactly. amount: the amount exactly as written in that line, such as "1 1/2", "½" or "2-3", or null. Never convert or calculate.
unit: such as "cups" or "g", or "". name: the thing to buy and how it is prepared, such as "lime" for "Juice of 1 lime".
A line with two amounts of one thing, such as "1 cup plus 2 tbsp milk", gives two entries with the same line.`;

const MISSING = `You check a shopping list against a recipe. Reply with JSON only, no other words:
{"missing": [string]}
missing: each recipe line, copied exactly, that names an ingredient which is not on the list. Method steps, headings, serving counts and suggested variations or substitutes are not ingredients. Usually nothing is missing: then reply {"missing": []}.`;

async function ask(ai: AiBinding, system: string, user: string): Promise<any> {
  let result: any;
  try {
    result = await ai.run(RUN_MODEL, {
      messages: [{role: 'system', content: system}, {role: 'user', content: user}],
      max_tokens: 4096,
      temperature: 0,
    }, {gateway: {id: 'default'}});
  } catch (error) {
    console.error('Model call failed', error);
    throw new HttpError(502, 'model-call-failed');
  }
  const reply = result?.response ?? result?.choices?.[0]?.message?.content;
  if (reply && typeof reply === 'object') return reply;
  try {
    return JSON.parse(String(reply).slice(String(reply).indexOf('{'), String(reply).lastIndexOf('}') + 1));
  } catch {
    throw new HttpError(502, 'model-reply-unreadable');
  }
}

const tidy = (line: string) => line.replace(/\s+/g, ' ').trim();
/** What the model picked out, held against the recipe's own lines. */
function examine(lines: string[], found: any[]): {items: RunItem[]; problems: RunProblem[]} {
  // A model may copy only part of a line, which would leave its amount behind.
  const whole = (part: string) => lines.find((line) => line === part)
    ?? lines.find((line) => line.toLowerCase().includes(part.toLowerCase()));
  const entries = found.map((entry) => {
    // The lines it was given have no bullet or bold, but it may add them.
    const copied = tidy(String(entry?.line ?? '').replace(/\*\*/g, '').replace(/^\s*[-*•]\s+/, ''));
    return {entry, name: tidy(String(entry?.name ?? '')), line: copied && whole(copied), copied};
  }).filter((entry) => entry.copied && entry.name);
  const items: RunItem[] = [];
  const problems: RunProblem[] = [];
  for (const {entry, name, line: known, copied} of entries) {
    const line = known ?? copied;
    const written = entry.amount === null || entry.amount === undefined ? '' : tidy(String(entry.amount));
    const alone = entries.filter((other) => other.line === known).length === 1;
    // The amount a line begins with is read here. The model is relied on only where it cannot be.
    const amount = (alone ? leadingAmount(line) : null)
      ?? (line.toLowerCase().includes(written.toLowerCase()) ? parseAmount(written) ?? leadingAmount(written) : null);
    // Words with no number in them, such as "a pinch", are an amount only the cook can judge.
    if (!known || (!amount && hasNumber(line))) problems.push({kind: 'amount', line, item: items.length});
    const unit = tidy(String(entry.unit ?? ''));
    items.push({line, name, unit: /^(a|an|of)$/i.test(unit) ? '' : unit, amount});
  }
  return {items, problems};
}

async function read(ai: AiBinding, run: Run): Promise<void> {
  let best: {items: RunItem[]; problems: RunProblem[]} | undefined;
  let servings: number | null = null;
  const lines = recipeLines(run.recipe);
  const recipe = lines.join('\n');
  for (let attempt = 0; attempt < TRIES; attempt++) {
    const reply = await ask(ai, READ, recipe);
    if (!Array.isArray(reply?.ingredients)) continue;
    const result = examine(lines, reply.ingredients);
    if (!result.items.length) continue;
    // A count the recipe does not contain was made up.
    if (Number.isInteger(reply.servings) && reply.servings > 0 && run.recipe.includes(String(reply.servings))) {
      servings = reply.servings;
    }
    const list = result.items.map((item) => item.line).join('\n');
    const check = await ask(ai, MISSING, `Recipe:\n${recipe}\n\nLines already on the list:\n${list}`);
    for (const entry of Array.isArray(check?.missing) ? check.missing : []) {
      const line = tidy(String(entry));
      const known = lines.includes(line);
      const listed = result.items.some((item) => item.line.includes(line) || line.includes(item.line));
      if (known && !listed) result.problems.push({kind: 'missing', line});
    }
    if (!best || result.problems.length < best.problems.length) best = result;
    if (!best.problems.length) break;
  }
  if (!best) throw new HttpError(422, 'no-ingredients-found');
  run.items = best.items;
  run.problems = best.problems;
  run.servings ??= servings;
}

function statusOf(run: Run): Run['status'] {
  if (['approved', 'done', 'stopped', 'dropped'].includes(run.status)) return run.status;
  if (!run.items) return 'saved';
  if (!run.servings) return 'needs-servings';
  return run.problems.length ? 'fix' : 'ready';
}

/** The recipe's amount for these guests. */
const needed = (run: Run, item: RunItem) =>
  item.amount && run.servings ? item.amount.map((number) => (number * run.guests) / run.servings!) : null;

function present(run: Run) {
  return {run: {...run, items: run.items?.map((item) => {
    const total = needed(run, item);
    const left = total?.map((number) => Math.max(number - (item.found ?? 0), 0)).filter((number) => number > 1e-6);
    return {
      ...item,
      scaled: item.amount && run.servings ? scale(item.amount, run.guests, run.servings) : undefined,
      need: left?.length ? [...new Set(left.map(formatNumber))].join(' to ') : undefined,
    };
  }) ?? null}};
}

/** What the person got of one item at the shop they are in. Saved as soon as it is pressed. */
function mark(run: Run, body: Record<string, unknown>): void {
  const item = run.items![Number(body.item)];
  if (!item) throw new HttpError(409, 'run-changed');
  if (body.got === 'again') {
    delete item.done;
    delete item.found;
    delete item.mark;
  } else if (body.got === 'enough' || body.got === 'none') {
    item.mark = {got: body.got};
  } else if (body.got === 'some') {
    const amount = item.amount ? typedAmount(body.amount) : undefined;
    item.mark = {got: 'some', ...(amount ? {amount} : {})};
  } else {
    delete item.mark;
  }
}

/** Leaving a shop: what was got is taken off, and anything not marked is still wanted. */
function leaveShop(run: Run): void {
  for (const item of run.items!) {
    const total = needed(run, item);
    if (item.mark?.got === 'enough') item.done = true;
    if (item.mark?.got === 'some' && item.mark.amount) {
      item.found = (item.found ?? 0) + item.mark.amount[0];
      if (total && item.found >= total[total.length - 1] - 1e-6) item.done = true;
    }
    delete item.mark;
  }
}

function count(value: unknown, field: string): number {
  const number = Number(value);
  if (!Number.isInteger(number) || number < 1 || number > 1000) throw new HttpError(400, `invalid-${field}`);
  return number;
}

function typedAmount(value: unknown): number[] {
  const amount = typeof value === 'string' ? parseAmount(value) : null;
  if (!amount) throw new HttpError(400, 'invalid-amount');
  return amount;
}

/** A correction from the person, who has the recipe line in front of them. */
function fix(run: Run, body: Record<string, unknown>): void {
  const index = Number(body.problem);
  const problem = run.problems[index];
  if (!problem || !run.items) throw new HttpError(409, 'run-changed');
  const amount = body.amount ? typedAmount(body.amount) : null;
  if (problem.kind === 'amount' && body.action === 'set' && !amount) throw new HttpError(400, 'amount-needed');
  if (problem.kind === 'missing') {
    if (body.action === 'add') {
      run.items.push({line: problem.line, name: text(body.name, 'name', 1, 200), unit: '', amount});
    }
  } else if (body.action === 'set' || body.action === 'none') {
    run.items[problem.item!].amount = amount;
  } else if (body.action === 'remove') {
    run.items.splice(problem.item!, 1);
    for (const other of run.problems) if (other.item !== undefined && other.item > problem.item!) other.item--;
  }
  run.problems.splice(index, 1);
}

async function save(db: D1Database, run: Run): Promise<Response> {
  run.status = statusOf(run);
  await db.prepare('UPDATE runs SET data = ? WHERE id = ?').bind(JSON.stringify(run), run.id).run();
  return jsonResponse(present(run));
}

/** Returns null for any request that is not about runs. */
export async function handleRuns(
  request: Request,
  db: D1Database,
  ai: AiBinding | undefined,
  author: string
): Promise<Response | null> {
  const match = new URL(request.url).pathname.match(/^\/api\/runs(?:\/([^/]+)(?:\/(make|servings|fix|approve|drop|mark|leave|stop))?)?$/);
  if (!match) return null;
  const [, id, action] = match;

  if (request.method === 'GET' && id === 'latest') {
    const row = await db.prepare('SELECT data FROM runs WHERE created_by = ? ORDER BY created_at DESC, rowid DESC LIMIT 1')
      .bind(author).first<{data: string}>();
    const run = row ? (JSON.parse(row.data) as Run) : null;
    return jsonResponse(run && run.status !== 'dropped' ? present(run) : {run: null});
  }
  if (request.method !== 'POST') return null;

  if (!id) {
    const body = await jsonBody(request);
    const {version} = await activeIntents(db);
    const workflow = await db.prepare('SELECT MAX(version) AS version FROM workflow_versions').first<{version: number | null}>();
    const run: Run = {
      id: crypto.randomUUID(),
      recipe: text(body.recipe, 'recipe', 1, 6000),
      guests: count(body.guests, 'guests'),
      servings: body.servings ? count(body.servings, 'servings') : null,
      items: null,
      problems: [],
      status: 'saved',
      intentVersion: version,
      workflowVersion: workflow?.version ?? null,
    };
    await db.prepare('INSERT INTO runs (id, created_by, created_at, data) VALUES (?, ?, ?, ?)')
      .bind(run.id, author, new Date().toISOString(), JSON.stringify(run)).run();
    return jsonResponse(present(run), 201);
  }

  const row = await db.prepare('SELECT data FROM runs WHERE id = ? AND created_by = ?').bind(id, author).first<{data: string}>();
  if (!row) throw new HttpError(404, 'run-not-found');
  const run = JSON.parse(row.data) as Run;
  const shopping = action === 'mark' || action === 'leave' || action === 'stop';
  if (shopping ? run.status !== 'approved' : ['approved', 'done', 'stopped', 'dropped'].includes(run.status)) {
    throw new HttpError(409, shopping ? 'not-shopping' : 'run-finished');
  }

  if (action === 'make') {
    if (!ai) throw new HttpError(503, 'models-not-configured');
    await read(ai, run);
  } else if (action === 'servings') {
    run.servings = count((await jsonBody(request)).servings, 'servings');
  } else if (action === 'fix') {
    fix(run, await jsonBody(request));
  } else if (action === 'approve') {
    // No list is approved with a line still in doubt.
    if (statusOf(run) !== 'ready') throw new HttpError(409, 'list-not-ready');
    run.status = 'approved';
    run.shop = 1;
  } else if (action === 'mark') {
    mark(run, await jsonBody(request));
  } else if (action === 'leave' || action === 'stop') {
    // What is in the basket counts, whether or not there is another shop.
    leaveShop(run);
    if (run.items!.every((item) => item.done)) run.status = 'done';
    else if (action === 'stop') run.status = 'stopped';
    else run.shop = (run.shop ?? 1) + 1;
  } else if (action === 'drop') {
    run.status = 'dropped';
  } else {
    return null;
  }
  return save(db, run);
}
