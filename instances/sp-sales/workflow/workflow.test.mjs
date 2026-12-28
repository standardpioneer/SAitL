// Design tests: they check the workflow's shape against each intent, not any real run.
// Run with: node --test instances/sp-sales/workflow/workflow.test.mjs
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

const tests = {
  pipeline: () => { always('capture', 'qualify'); assert.equal(next('capture', undefined), 'qualify'); assert.ok(reach(['review']).has('publish')); },
  capacity: () => { always('capacity', 'proposal_send'); assert.equal(next('capacity', 'over capacity'), 'capacity_options'); assert.equal(next('capacity_options', undefined), 'capacity_choice'); assert.ok(!out('capacity_choice').some((h) => ['sow', 'proposal_send'].includes(h.to))); },
  momentum: () => { assert.equal(graph.stallAfterBusinessDays, 5); assert.equal(out('response').find((h) => h.when === 'silent').after, `${graph.stallAfterBusinessDays} business days`); assert.equal(next('call', 'missed'), 'rebook_draft'); assert.ok(!reach(['rebook_draft'], 'call').has('closing'), 'a missed call must not skip to closing'); assert.equal(next('response', 'silent'), 'stall_draft'); assert.ok(reach(['stall_draft']).has('response')); assert.ok(reach(['stall_draft']).has('lost')); },
  intake: () => { assert.ok(task.get('capture').entry); always('capture', 'brief', ['capture']); assert.equal(out('capture').length, 1); },
  qualify: () => { always('qualify', 'call', ['capture']); assert.equal(next('qualify', 'unsure'), 'judge'); },
  mkintake: () => {
    const has = (id, pattern) => assert.ok(task.get(id).microtasks.some((m) => pattern.test(m.text)), `${id} ${pattern}`);
    has('capture', /source channel and confirm receipt/);
    has('qualify', /already learned/);
    always('capture', 'qualify', ['capture']);
  },
  lowfit: () => { assert.equal(next('qualify', 'poor fit'), 'decline_draft'); assert.equal(next('decline_ok', 'keep lead'), 'brief'); },
  brief: () => always('brief', 'call'),
  extract: () => { always('extract', 'scope', ['call']); assert.equal(next('extract', 'no notes'), 'notes'); assert.equal(next('notes', undefined), 'extract'); },
  scope: () => always('scope', 'price'),
  rates: () => { always('price', 'sow'); assert.equal(next('price', 'exception'), 'exception_ok'); assert.equal(next('exception_ok', 'refused'), 'price'); },
  sow: () => always('sow', 'proposal_send'),
  negotiate: () => { assert.equal(next('response', 'objection'), 'counter'); always('proposal_ok', 'proposal_send', ['counter']); },
  closing: () => { always('proposal_send', 'closing'); always('terms_ok', 'sign'); always('sign', 'emit'); assert.equal(next('sign', 'item missing'), 'chase'); },
  handoff: () => { for (const item of ['client', 'rate', 'unit', 'cadence', 'payment terms', 'cancellation rules', 'start date', 'scope', 'deposit', 'sp-finance']) assert.ok(task.get('emit').microtasks[0].text.includes(item), item); always('emit', 'won'); assert.equal(next('emit', 'not received'), 'emit_wait'); assert.equal(next('emit_wait', undefined), 'emit'); },
  feedback: () => { for (const end of ['won', 'lost']) assert.ok(serving('feedback').some((t) => t.id === end)); assert.equal(next('proposal_ok', 'drop'), 'lost'); assert.equal(next('response', 'declined'), 'lost'); },
  runway: () => { assert.equal(next('watch', 'ending soon'), 'expand'); assert.ok(task.get('watch').entry); },
  expansion: () => { assert.equal(next('watch', 'out of scope'), 'expand'); always('proposal_ok', 'proposal_send', ['expand']); },
  referral: () => { assert.ok(task.get('watch').microtasks.some((m) => m.text === 'Finished milestones')); assert.equal(next('watch', 'milestone'), 'referral_draft'); always('referral_ok', 'referral_send'); },
  dashboard: () => assert.ok(reach(['review']).has('publish') && task.get('publish').intents.includes('dashboard')),
  daily: () => { assert.ok(task.get('review').entry); assert.ok(reach(['review']).has('read')); },
  hitl: () => {
    for (const t of graph.tasks.filter((entry) => entry.sends)) {
      assert.ok(into(t.id).length);
      for (const h of into(t.id).filter((link) => !(t.id === 'sign' && link.from === 'chase'))) {
        assert.ok(h.approval && h.when === 'approved' && task.get(h.from).actorType === 'HitL', `${t.id} from ${h.from}`);
      }
    }
    // Chasing a missing item only resumes a signature whose terms were already approved.
    always('terms_ok', 'chase');
  },
  log: () => { assert.ok(graph.handoffDefaults.logging); assert.ok(graph.handoffDefaults.escalation); assert.ok(graph.handoffs.every((h) => h.logging !== false)); },
};

describe('an unanswered approval', () => {
  it('is reminded about each day, and nothing is sent', () => {
    assert.equal(graph.approvalDefaults.send, false);
    assert.ok(task.get('review').microtasks.some((m) => m.text.includes('unanswered approvals')));
    assert.ok(reach(['review']).has('read'));
  });
});

describe('each intent', () => {
  it('has a test', () => assert.deepEqual(Object.keys(tests).sort(), Object.keys(graph.intents).sort()));
  for (const [key, test] of Object.entries(tests)) it(graph.intents[key].title, test);
});
