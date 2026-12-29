// Design tests: they check the workflow's shape against each intent, not any real run.
// Run with: node --test instances/df-marketing/workflow/workflow.test.mjs
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {describe, it} from 'node:test';

const graph = JSON.parse(readFileSync(new URL('./workflow.json', import.meta.url), 'utf8'));
const task = new Map(graph.tasks.map((t) => [t.id, t]));
const out = (id) => graph.handoffs.filter((h) => h.from === id);
const into = (id) => graph.handoffs.filter((h) => h.to === id);
const entries = graph.tasks.filter((t) => t.entry).map((t) => t.id);

/** Everything reachable from these tasks without passing through `avoid`. */
function reach(starts, avoid) {
  const seen = new Set(starts.filter((id) => id !== avoid));
  for (const id of seen) for (const h of out(id)) if (h.to !== avoid) seen.add(h.to);
  return seen;
}
const always = (gate, target, starts = entries) =>
  assert.ok(!reach(starts, gate).has(target), `${target} can be reached without ${gate}`);
/** Where one outcome of a task leads. */
const next = (id, when) => {
  const links = out(id).filter((h) => h.when === when);
  assert.equal(links.length, 1, `${id} has no single path for "${when}"`);
  return links[0].to;
};
const serving = (key) => graph.tasks.filter((t) => t.intents.includes(key));

describe('the graph holds together', () => {
  it('gives every outcome a path, so nothing dead-ends', () => {
    for (const t of graph.tasks) {
      for (const outcome of t.outcomes ?? []) next(t.id, outcome);
      if (!t.end) assert.ok(out(t.id).length, `${t.id} leads nowhere`);
    }
    for (const h of graph.handoffs) assert.ok(task.has(h.from) && task.has(h.to));
  });
  it('reaches every task, and every task can finish', () => {
    assert.equal(reach(entries).size, graph.tasks.length);
    for (const t of graph.tasks) assert.ok([...reach([t.id])].some((id) => task.get(id).end), t.id);
  });
  it('puts every task in a stage', () => {
    const stages = new Set(graph.stages.map((stage) => stage.id));
    for (const t of graph.tasks) assert.ok(stages.has(t.stage), t.id);
  });
  it('names an actor on every task and microtask, and serves every intent', () => {
    for (const t of graph.tasks) {
      assert.ok(t.actorType && t.actorTier);
      assert.ok(t.microtasks.every((m) => m.actorType === t.actorType));
    }
    for (const key of Object.keys(graph.intents)) assert.ok(serving(key).length, key);
  });
});

describe('an unanswered approval', () => {
  it('is reminded about each day, and nothing is sent', () => {
    assert.equal(graph.approvalDefaults.send, false);
    assert.ok(task.get('brief').microtasks.some((m) => m.text.includes('Unanswered approvals')));
  });
});

const has = (id, pattern) => assert.ok(task.get(id).microtasks.some((m) => pattern.test(m.text)), `${id} ${pattern}`);
const tests = {
  goals: () => has('brief', /goal progress first/),
  cash: () => { assert.equal(graph.budgetCapMonthly, 0); always('budget', 'launch', ['campaign']); assert.equal(next('spend_watch', 'about to pass cap'), 'pause'); always('spend_ok', 'launch', ['pause']); },
  timecost: () => { assert.equal(graph.hourlyRate, 100); has('metrics', /Price hours/); has('review', /minutes/); },
  ratio: () => has('metrics', /payback by channel/),
  signals: () => { assert.ok(task.get('signals').entry); has('draft', /customer language/); },
  voice: () => { always('voice', 'review', ['capture']); always('adapt_voice', 'adapt_ok', ['adapt']); always('nurture_voice', 'nurture_ok', ['intake']); },
  market: () => assert.equal(next('market', 'affects our position'), 'market_note'),
  capture: () => assert.ok(task.get('capture').entry && reach(['capture']).has('review')),
  multiply: () => { always('review', 'adapt', ['capture']); assert.ok(reach(['adapt']).has('publish')); },
  queue: () => { assert.equal(next('gaps', 'gap coming'), 'gap_fill'); assert.ok(reach(['gap_fill']).has('publish')); },
  evergreen: () => assert.equal(next('audit', 'needs work'), 'draft'),
  intake: () => { has('intake', /duplicates/); assert.equal(next('sort', 'asks about work'), 'to_sales'); assert.equal(next('to_sales', 'not received'), 'sales_wait'); },
  handover: () => {
    has('to_sales', /their words, source and context/);
    always('to_sales', 'handed', ['intake']);
    assert.equal(next('to_sales', 'received'), 'handed');
    assert.equal(next('to_sales', 'not received'), 'sales_wait');
    assert.equal(task.get('sales_wait').actorType, 'HitL');
  },
  oneask: () => {
    has('reactivate', /Never a current client/);
    has('reactivate', /last 90 days/);
    has('nurture', /never repeats a referral ask/);
    always('reactivate', 'nurture_send', ['reactivate']);
    assert.equal(next('reactivate', 'sales unavailable'), 'reactivate_held');
    assert.ok(!reach(['reactivate_held']).has('nurture_send'));
  },
  response: () => { assert.equal(next('sort', 'not yet'), 'nurture'); assert.equal(next('nurture_watch', 'asks about work'), 'to_sales'); },
  dropoff: () => assert.equal(next('funnel', 'bottleneck found'), 'test_plan'),
  experiment: () => { has('test_plan', /win and kill/); always('test_ok', 'test_run', ['metrics']); },
  proof: () => { always('proof_ok', 'proof_ask', ['proof']); assert.equal(next('proof_ask', 'refused or silent'), 'proof_drop'); always('proof_ask', 'publish', ['proof']); },
  referral: () => { assert.ok(task.get('reactivate').entry); has('reactivate', /Never a current client/); has('reactivate', /last 90 days/); assert.equal(next('reactivate', 'sales unavailable'), 'reactivate_held'); always('nurture_ok', 'nurture_send', ['reactivate']); },
  dashboard: () => assert.ok(task.get('brief').entry && task.get('brief').intents.includes('dashboard')),
  daily: () => { has('brief', /one batch of approvals/); assert.equal(next('brief', undefined), 'read'); },
  hitl: () => {
    always('review', 'publish'); always('adapt_ok', 'publish'); always('nurture_ok', 'nurture_send');
    always('proof_ok', 'proof_ask'); always('spend_ok', 'launch'); always('offer_ok', 'offer_apply');
  },
  log: () => { assert.ok(graph.handoffDefaults.logging && graph.handoffDefaults.escalation); assert.ok(graph.handoffs.every((h) => h.logging !== false)); },
};

describe('each intent', () => {
  it('has a test', () => assert.deepEqual(Object.keys(tests).sort(), Object.keys(graph.intents).sort()));
  for (const [key, test] of Object.entries(tests)) it(graph.intents[key].title, test);
});
