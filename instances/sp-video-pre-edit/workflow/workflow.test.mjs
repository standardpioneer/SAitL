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
  chitchat: () => { assert.ok(says('mark', /chit-chat/)); assert.ok(says('review', /chit-chat/)); },
  lasttake: () => { assert.ok(says('mark', /last take/)); assert.ok(says('review', /old takes/)); },
  commands: () => { assert.ok(says('mark', /editing commands/)); assert.ok(says('review', /commands/)); },
  include: () => { assert.ok(says('mark', /marked to be included/)); assert.ok(says('review', /inclusions/)); },
  visible: () => {
    assert.ok(says('render', /words and short phrases.*picture play on/));
    assert.ok(says('render', /Cut picture and sound.*block, whole turn or long stretch/));
    assert.ok(says('edit', /take the picture/));
  },
  // Nothing in this design reads the picture, before a video is asked for or after.
  screencheck: () => assert.equal(graph.tasks.some((t) => t.actorTier === 'vision model'), false),
  zoomdelete: () => assert.ok(says('import', /certainly stored, delete it from Zoom/)),
  source: () => { assert.equal(reaches('words', {avoid: 'store'}), false); assert.ok(says('render', /leaving the source/)); },
  versions: () => assert.ok(says('render', /new file.*earlier outputs/)),
  asked: () => {
    assert.equal(reaches('render', {blocked: (h) => h.when === 'make the video'}), false);
    assert.equal(next('edit').find((h) => h.when === 'make the video').to, 'render');
  },
  describe: () => { assert.ok(next('edit').some((h) => h.to === 'mark')); assert.ok(says('edit', /your description changed/)); },
  notranscript: () => assert.ok(says('words', /Make a transcript/)),
  filler: () => { assert.ok(says('mark', /throwaway cleanup by default/)); assert.ok(says('edit', /throwaway cleanup/)); },
  anything: () => assert.ok(says('edit', /whole block to one word/)),
  explain: () => assert.ok(says('edit', /editor decides the cuts/)),
  // After you ask, a fix may remake the video but never re-mark it.
  matches: () => { assert.ok(next('check').every((h) => ['render', 'deliver'].includes(h.to))); assert.ok(says('check', /with the editor/)); },
  noclip: () => { assert.ok(says('render', /never through one/)); assert.ok(says('check', /clipped/)); },
  smooth: () => assert.ok(says('render', /Smooth the joins/)),
  removed: () => assert.ok(says('deliver', /removed and why/)),
  counts: () => assert.ok(says('deliver', /each demonstrator/)),
  zoom: () => { assert.ok(task('import').entry); assert.ok(says('import', /any length/)); assert.ok(reaches('edit', {avoid: 'give'})); },
  browser: () => { assert.ok(says('words', /unless you chose/)); assert.ok(says('render', /unless you chose/)); },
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
