// Run with: node --test instances/df-silence/workflow/workflow.test.mjs
// Checks the design's shape, not a real run.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {describe, it} from 'node:test';

const graph = JSON.parse(readFileSync(new URL('./workflow.json', import.meta.url), 'utf8'));
const task = (id) => graph.tasks.find((t) => t.id === id);
const next = (id) => graph.handoffs.filter((h) => h.from === id);

/** Whether `to` can be reached from the start without passing `avoid` or taking a blocked handoff. */
function reaches(to, {avoid, blocked = () => false} = {}) {
  const seen = new Set();
  const queue = graph.tasks.filter((t) => t.entry).map((t) => t.id);
  while (queue.length) {
    const id = queue.pop();
    if (seen.has(id) || id === avoid) continue;
    seen.add(id);
    queue.push(...next(id).filter((h) => !blocked(h)).map((h) => h.to));
  }
  return seen.has(to);
}

const tests = {
  'i-aa2eb2d7-407a-49c6-b020-5e9e6cec3025': () => {
    // A target for the writer; the counted limit still applies.
    for (const id of ['draft', 'check']) assert.ok(task(id).intents.includes('i-aa2eb2d7-407a-49c6-b020-5e9e6cec3025'), id);
  },
  approve: () => {
    // Both ways to done are yours: approving, or overruling the check.
    assert.equal(reaches('done', {blocked: (h) => h.when?.startsWith('approve')}), false);
    assert.equal(task('review').actorType, 'HitL');
  },
  silence: () => {
    assert.equal(reaches('done', {blocked: (h) => h.when?.startsWith('approve')}), false);
    assert.deepEqual(next('waiting'), []);
    for (const id of ['review', 'stuck']) assert.ok(next(id).some((h) => h.when === 'no answer' && h.to === 'waiting'));
  },
  remind: () => {
    assert.ok(task('waiting').microtasks.some((m) => /waiting and for how long/.test(m.text)));
  },
  faithful: () => {
    assert.ok(task('check').microtasks.some((m) => /leaving something out/.test(m.text)));
    assert.equal(reaches('review', {avoid: 'check'}), false);
    assert.equal(reaches('done', {blocked: (h) => (h.from === 'check' && h.when === 'passes') || h.from === 'stuck'}), false);
    assert.equal(reaches('draft', {blocked: (h) => h.when === 'has text'}), false);
  },
  short: () => {
    assert.ok(task('check').microtasks.some((m) => /25/.test(m.text)));
    assert.equal(reaches('done', {avoid: 'check'}), false);
    assert.ok(reaches('stuck'));
    // Only you can pass a sentence the model check refused.
    assert.equal(task('stuck').actorType, 'HitL');
  },
  one: () => {
    assert.equal(reaches('done', {avoid: 'check'}), false);
    // Blocked route: still failing goes to you, who can fix or drop but not approve.
    assert.ok(reaches('stuck'));
    // Only you can pass a sentence the model check refused.
    assert.equal(task('stuck').actorType, 'HitL');
  },
};

describe('intents', () => {
  for (const key of Object.keys(graph.intents)) {
    it(graph.intents[key].title, () => {
      assert.ok(tests[key], `no test for ${key}`);
      tests[key]();
    });
  }
});

describe('shape', () => {
  it('gives every outcome one path, and every task a way on or an ending', () => {
    for (const t of graph.tasks) {
      if (t.outcomes) assert.deepEqual(next(t.id).map((h) => h.when).sort(), [...t.outcomes].sort(), t.id);
      assert.ok(t.end || next(t.id).length, t.id);
      assert.ok(reaches(t.id), t.id);
    }
  });
});
