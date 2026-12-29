// Run with: node --test instances/df-recipe/workflow/workflow.test.mjs
// Checks the design's shape, not a real run.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {describe, it} from 'node:test';

const graph = JSON.parse(readFileSync(new URL('./workflow.json', import.meta.url), 'utf8'));
const task = (id) => graph.tasks.find((t) => t.id === id);
const next = (id) => graph.handoffs.filter((h) => h.from === id);

/** Whether `to` can be reached from the start without passing `avoid`. */
function reaches(to, avoid) {
  const seen = new Set();
  const queue = graph.tasks.filter((t) => t.entry).map((t) => t.id);
  while (queue.length) {
    const id = queue.pop();
    if (seen.has(id) || id === avoid) continue;
    seen.add(id);
    queue.push(...next(id).map((h) => h.to));
  }
  return seen.has(to);
}

const tests = {
  approved: () => {
    // Shopping is reachable only through your approval.
    assert.equal(reaches('shop', 'approve'), false);
    assert.equal(task('approve').actorType, 'HitL');
    assert.deepEqual(graph.handoffs.filter((h) => h.to === 'shop' && h.from !== 'another').map((h) => [h.from, h.when]), [['approve', 'approve']]);
  },
  scaled: () => {
    // No list reaches you without being scaled and checked.
    for (const id of ['scale', 'check']) assert.equal(reaches('approve', id), false, id);
    assert.equal(task('scale').actorTier, 'code');
  },
  more: () => {
    assert.ok(next('shop').some((h) => h.when === 'still short' && h.to === 'another'));
    assert.deepEqual(next('another').map((h) => h.to), ['shop']);
    // Only you can end a run while short, and it is not recorded as done.
    assert.equal(task('shop').actorType, 'HitL');
    assert.notEqual(task('stopped').end, 'done');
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
