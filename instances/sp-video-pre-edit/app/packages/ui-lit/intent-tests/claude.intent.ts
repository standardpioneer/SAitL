/**
 * The intents that rest on Claude's judgment. One request is made, through the Mac's `claude` command
 * (the cloud asks a like model through AI Gateway). The words are made up. Answers can differ between runs.
 */
import {beforeAll, describe, expect, it} from 'vitest';
// @ts-expect-error: plain JavaScript run on the Mac.
import {proposeBlocks} from '../../../../render/blocks.mjs';
import {intent, statements} from './intents';

const sentences = {
  game: 'Hey Sam, did you catch the game last night?',
  neighbor: 'What a finish, my neighbor was still yelling at midnight.',
  build: 'Okay, to deploy the app, first open a terminal and run the build command.',
  oldTake: 'Then you type deploy and, no, sorry, let me start that step again.',
  newTake: 'When the build has finished, run the deploy command with the staging flag.',
  command: 'Editor, leave out what I say next about the database password.',
  secret: 'The database password is on a sticky note on my monitor.',
  aside: 'I think somebody set that server up a couple of years ago, not sure who.',
  check: 'Then open the staging address and check that the page loads.',
  photos: 'Separately, here is how I rename my holiday photos.',
  rename: 'Select them all, right click, and pick rename.',
};
type Name = keyof typeof sentences;
const names = Object.keys(sentences) as Name[];
const spans = names.map((_, i) => [i * 8, i * 8 + 7]);
const words = names.flatMap((name, i) => {
  const said = sentences[name].split(' ');
  return said.map((word, n) => [spans[i][0] + (n * 7) / said.length, word, 0]);
});

/** How much of each sentence the proposal removes, from 0 to 1. */
const gone = {} as Record<Name, number>;
beforeAll(async () => {
  const {cuts} = await proposeBlocks({sourceSeconds: names.length * 8, speakers: ['Dana'], pauses: [], words},
    {topic: 'Deploying the app to staging', instructions: '', intents: statements});
  names.forEach((name, i) => {
    const [from, to] = spans[i];
    gone[name] = cuts.reduce((sum: number, cut: {from: number; to: number}) => sum + Math.max(0, Math.min(to, cut.to) - Math.max(from, cut.from)), 0) / 7;
  });
});
const removed = (...which: Name[]) => which.forEach((name) => expect(gone[name], `"${sentences[name]}" removed`).toBeGreaterThan(0.8));
const kept = (...which: Name[]) => which.forEach((name) => expect(gone[name], `"${sentences[name]}" kept`).toBeLessThan(0.2));

describe(intent('7f3718ed'), () => {
  it('keeps the steps of the task and removes what does not help', () => {
    kept('build', 'newTake', 'check');
    removed('game', 'neighbor', 'photos', 'rename');
  });
});
describe(intent('17e6abde'), () => { it('removes an aside of doubtful use', () => removed('aside')); });
describe(intent('2657672c'), () => {
  it('covers the named topic and not another', () => { kept('build', 'check'); removed('photos', 'rename'); });
});
describe(intent('b329f8e6'), () => { it('removes chit-chat', () => removed('game', 'neighbor')); });
describe(intent('185ad7c5'), () => {
  it('keeps only the last take of a step', () => { removed('oldTake'); kept('newTake'); });
});
describe(intent('bd1031f5'), () => {
  it('carries out a spoken command and removes the command', () => removed('command', 'secret'));
});

describe(intent('eaa69d81'), () => {
  it('turns "take out the likes" into a change to that kind of word', async () => {
    const {kinds} = await proposeBlocks({sourceSeconds: 8, speakers: ['Dana'], pauses: [], words: [[0, 'Like,', 0], [1, 'open', 0], [2, 'settings.', 0]]},
      {topic: 'Opening settings', instructions: 'Take out the likes.', intents: statements});
    expect(kinds).toEqual([{phrase: 'like', remove: true}]);
  });
});
