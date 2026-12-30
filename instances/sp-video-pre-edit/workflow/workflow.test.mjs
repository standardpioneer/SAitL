// Run with: node --test instances/sp-video-pre-edit/workflow/workflow.test.mjs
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
  helps: () => assert.equal(reaches('deliver', {avoid: 'mark'}), false),
  doubt: () => assert.ok(says('mark', /when in doubt/)),
  topic: () => { assert.equal(reaches('mark', {avoid: 'find'}), false); assert.ok(reaches('nodemo')); },
  chitchat: () => { assert.ok(says('mark', /chit-chat/)); assert.ok(says('check', /chit-chat/)); },
  lasttake: () => assert.ok(says('mark', /last take/)),
  visible: () => { assert.equal(reaches('mark', {avoid: 'screen'}), false); assert.ok(says('mark', /mute and keep the picture/)); },
  commands: () => { assert.ok(says('mark', /editing commands/)); assert.ok(says('check', /commands/)); },
  include: () => assert.ok(says('mark', /marked to be included/)),
  source: () => { assert.equal(reaches('words', {avoid: 'store'}), false); assert.ok(says('render', /leaving the source/)); },
  versions: () => assert.ok(says('render', /new file.*earlier outputs/)),
  // Blocked route: a check that keeps failing still delivers, and nothing before delivery is yours.
  noapproval: () => {
    assert.ok(reaches('deliver', {blocked: (h) => h.when === 'passes'}));
    assert.equal(reaches('deliver', {avoid: 'watch'}), true);
    assert.ok(says('check', /after two, deliver/));
  },
  redo: () => assert.ok(next('watch').some((h) => h.when === 'something wrong' && h.to === 'mark')),
  // The route does not depend on a transcript having been given.
  notranscript: () => assert.ok(says('words', /Make a transcript/)),
  filler: () => { assert.ok(says('mark', /throwaway/)); assert.ok(says('check', /throwaway/)); },
  clean: () => { assert.ok(says('render', /never through one/)); assert.equal(reaches('deliver', {avoid: 'check'}), false); },
  removed: () => assert.ok(says('deliver', /removed and why/)),
  counts: () => assert.ok(says('deliver', /each demonstrator/)),
};

const says = (id, pattern) => task(id).microtasks.some((m) => pattern.test(m.text));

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
