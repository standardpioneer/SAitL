import {describe, expect, it} from 'vitest';
import type {TimedTranscript} from '@df/types';
import {buildItems, isRemoved, keptIntervals, noChoices, paint, wordTypes} from '../marks.js';

const transcript: TimedTranscript = {
  sourceSeconds: 20,
  speakers: ['A'],
  words: [[0, 'Um,', 0], [1, 'we', 0], [2, 'we', 0], [3, 'you', 0], [4, 'know,', 0], [5, 'like', 0]],
  pauses: [[6, 12]],
};
const blocks = [{from: 0, to: 3, why: 'Chit-chat', what: ''}];

const removed = (choices = noChoices()) => {
  const items = buildItems(transcript, blocks, choices.custom);
  return items.map((item, i) => isRemoved(item, i, choices, wordTypes(choices)));
};

describe('marks', () => {
  it('covers the whole video once', () => {
    const items = buildItems(transcript, blocks);
    expect(items.reduce((sum, item) => sum + item.to - item.from, 0)).toBe(20);
  });

  it('removes what has a reason switched on, and leaves "like" until asked', () => {
    expect(removed()).toEqual([true, true, true, true, true, false, true]);
  });

  it('still drops the um when its block is restored', () => {
    expect(removed({...noChoices(), switched: {'block:0': false}}).slice(0, 3)).toEqual([true, true, false]);
  });

  it('lets a person overrule a single word, and add their own', () => {
    expect(removed({...noChoices(), items: {'0': 'keep'}, custom: ['like']}).slice(0, 1)).toEqual([false]);
    expect(removed({...noChoices(), custom: ['like']})[5]).toBe(true);
  });

  it('joins what is left into stretches of the source', () => {
    const items = buildItems(transcript, blocks);
    const out = items.map((item, i) => isRemoved(item, i, noChoices(), wordTypes(noChoices())));
    expect(keptIntervals(items, out)).toEqual([[5, 6]]);
  });

  it('cuts a stretch at once, and restoring it leaves its um out', () => {
    const items = buildItems(transcript, []);
    const types = wordTypes(noChoices());
    const cut = {...noChoices(), items: paint(items, noChoices(), types, [0, 1, 2], true)};
    expect(cut.items).toEqual({'0': 'cut', '1': 'cut', '2': 'cut'});
    expect(paint(items, cut, types, [0, 1, 2], false)).toEqual({});
    const inBlock = buildItems(transcript, blocks);
    expect(paint(inBlock, noChoices(), types, [0, 2], false)).toEqual({'2': 'keep'});
  });
});
