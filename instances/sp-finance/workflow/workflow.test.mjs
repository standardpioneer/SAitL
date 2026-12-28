// Design tests: they check the workflow's shape against each intent, not any real run.
// Run with: node --test instances/sp-finance/workflow/workflow.test.mjs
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
    assert.ok(task.get('publish').microtasks.some((m) => m.text.includes('unanswered approvals')));
  });
});

const to = (id, when) => next(id, when);
const tests = {
  cash: () => { always('position', 'publish', ['position']); assert.match(task.get('publish').microtasks[0].text, /Cash first/); },
  runway: () => { assert.equal(graph.minimumReserveMonthsOfCosts, 3); always('forecast', 'publish', ['position']); assert.equal(to('forecast', 'dip ahead'), 'options'); },
  receivables: () => { assert.equal(to('ageing', 'ageing'), 'reminder_draft'); assert.equal(to('ageing', 'pattern slipping'), 'escalate'); assert.ok(reach(['reminder_send']).has('paid')); },
  payables: () => { always('pay_ok', 'pay_record', ['bills']); assert.equal(to('pay_ok', 'declined'), 'bill_held'); },
  ingest: () => { assert.equal(to('ingest', 'feed down'), 'statement'); assert.ok(reach(['statement']).has('record')); assert.equal(to('categorize', 'unsure'), 'classify'); },
  anomaly: () => { always('screen', 'record', ['ingest']); assert.equal(to('screen', 'suspect'), 'quarantine'); assert.ok(!reach([to('quarantine', 'dispute')]).has('record')); },
  reconcile: () => { always('reconcile', 'record', ['ingest']); assert.equal(to('resolve', 'not explained'), 'resolve_owner'); },
  receipts: () => { assert.equal(graph.receiptRequiredFrom, 0); always('receipts', 'record', ['ingest']); assert.equal(to('receipts', 'missing'), 'receipt_ask'); },
  invoicing: () => { always('draft', 'invoice_send'); assert.equal(to('draft', 'mismatch'), 'mismatch'); assert.equal(to('engagement', 'incomplete'), 'engagement_ask'); },
  recurring: () => { always('renewals', 'billable', ['engagement']); },
  margin: () => assert.ok(task.get('publish').intents.includes('margin') && task.get('categorize').intents.includes('margin')),
  taxreserve: () => { assert.ok(reach(['ingest']).has('reserve')); assert.ok(reach(['position']).has('publish')); },
  payroll: () => { always('stage_pay', 'pay_record', ['stage_pay']); assert.equal(to('stage_pay', 'something missing'), 'w9'); always('payout_ok', 'pay_record', ['stage_pay']); },
  calendar: () => { assert.equal(to('calendar', 'due soon'), 'prepare'); assert.equal(to('file_ok', 'not yet'), 'prepare'); },
  dashboard: () => assert.ok(serving('dashboard').some((t) => t.id === 'publish')),
  daily: () => { assert.ok(reach(['position']).has('read')); assert.ok(task.get('publish').microtasks.some((m) => /Exceptions/.test(m.text))); },
  statements: () => { assert.ok(task.get('month').entry); assert.equal(to('month', undefined), 'month_review'); },
  hitl: () => {
    for (const id of ['pay_record', 'filed', 'refund_record']) for (const h of into(id)) assert.ok(h.approval && task.get(h.from).actorType === 'HitL', `${id} from ${h.from}`);
    for (const t of graph.tasks.filter((entry) => entry.sends)) for (const h of into(t.id)) assert.ok(h.approval && task.get(h.from).actorType === 'HitL', t.id);
    for (const id of ['pay_ok', 'payout_ok', 'file_ok', 'refund_ok']) assert.equal(task.get(id).actorType, 'HitL');
  },
  audit: () => { assert.match(graph.handoffDefaults.logging, /immutable/); assert.ok(graph.handoffDefaults.escalation); assert.ok(graph.handoffs.every((h) => h.logging !== false)); },
  intake: () => {
    assert.ok(task.get('engagement').microtasks.some((m) => m.text === 'Confirm receipt to sp-sales'));
    assert.ok(task.get('engagement').microtasks.some((m) => /cancellation rules/.test(m.text)));
    assert.equal(to('engagement', 'incomplete'), 'engagement_ask');
    always('engagement_ask', 'invoice_send', [to('engagement', 'incomplete')]);
    assert.ok(task.get('billable').microtasks.some((m) => /deposit/i.test(m.text)));
    always('invoice_ok', 'invoice_send', ['engagement']);
    assert.ok(task.get('paid').microtasks.some((m) => /deposit as received/.test(m.text)));
  },
  fleetcost: () => assert.ok(task.get('publish').microtasks.some((m) => /fleet cost/.test(m.text))),
};

describe('each intent', () => {
  it('has a test', () => assert.deepEqual(Object.keys(tests).sort(), Object.keys(graph.intents).sort()));
  for (const [key, test] of Object.entries(tests)) it(graph.intents[key].title, test);
});
