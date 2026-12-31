import type {Cut, EditChoices, StepList, TimedTranscript, WordKind} from '@df/types';

/** A word or a silence, with the stretch of the video that goes if it is removed. */
export interface Item {
  from: number;
  to: number;
  text: string;
  speaker: number;
  pause: boolean;
  /** Which block it is in, or -1. */
  block: number;
  /** The throwaway and pause reasons on it. */
  types: string[];
}

export interface WordType {
  key: string;
  label: string;
  /** Whether it is removed until someone says otherwise. */
  on: boolean;
}

/** Words that are often real speech start switched off. */
const builtIn: (WordType & {match?: string[]})[] = [
  {key: 'um', label: '"um", "uh", "er", "ah", "hmm"', on: true, match: ['um', 'uh', 'er', 'ah', 'eh', 'hmm']},
  {key: 'stutter', label: 'Stutters and doubled words', on: true},
  {key: 'you know', label: '"you know"', on: true, match: ['you know']},
  {key: 'i mean', label: '"I mean"', on: true, match: ['i mean']},
  {key: 'pause', label: 'Silences of 2 seconds or more', on: true},
  {key: 'like', label: '"like"', on: false, match: ['like']},
  {key: 'so', label: '"so"', on: false, match: ['so']},
  {key: 'right', label: '"right"', on: false, match: ['right']},
  {key: 'okay', label: '"okay"', on: false, match: ['okay', 'ok']},
  {key: 'yeah', label: '"yeah"', on: false, match: ['yeah']},
];

export const noChoices = (): EditChoices => ({switched: {}, items: {}, custom: [], note: ''});

export const wordTypes = (choices: EditChoices): WordType[] => [
  ...builtIn,
  ...choices.custom.map((phrase) => ({key: `own:${phrase}`, label: `"${phrase}" (yours)`, on: true})),
];

const plain = (word: string) => word.toLowerCase().replace(/[^a-z0-9' -]/g, '').replace(/-+$/, '');

export function buildItems(transcript: TimedTranscript, blocks: Cut[], custom: string[] = []): Item[] {
  const items: Item[] = [
    ...transcript.words.map(([from, text, speaker]) => ({from, text, speaker, pause: false})),
    ...transcript.pauses.map(([from, to]) => ({from, text: `${Math.round(to - from)}s silence`, speaker: -1, pause: true})),
  ]
    .sort((a, b) => a.from - b.from)
    .map((item) => ({...item, to: 0, block: -1, types: item.pause ? ['pause'] : ([] as string[])}));

  // Each item runs to the start of the next, so removed time is never counted twice.
  items.forEach((item, i) => {
    item.to = items[i + 1]?.from ?? transcript.sourceSeconds;
    item.block = blocks.findIndex((cut) => item.from >= cut.from && item.from < cut.to);
  });
  if (items.length) items[0].from = 0;

  const said = items.map((item) => (item.pause ? '' : plain(item.text)));
  const phrases = [
    ...builtIn.flatMap((type) => (type.match ?? []).map((phrase) => ({key: type.key, words: phrase.split(' ')}))),
    ...custom.map((phrase) => ({key: `own:${phrase}`, words: phrase.split(/\s+/).map(plain)})),
  ];
  items.forEach((item, i) => {
    if (item.pause) return;
    for (const {key, words} of phrases) {
      if (words.every((word, n) => said[i + n] === word)) {
        words.forEach((_, n) => items[i + n].types.push(key));
      }
    }
    const next = items[i + 1];
    const doubled = next && !next.pause && next.speaker === item.speaker && said[i] !== '' && said[i] === said[i + 1];
    if (doubled || /[a-z]-$/i.test(item.text)) item.types.push('stutter');
  });
  // A phrase said twice in a row, as in "we need to we need to": the first time goes.
  for (let length = 4; length >= 2; length--) {
    for (let i = 0; i + length * 2 <= items.length; i++) {
      const twice = Array.from({length}, (_, n) => [i + n, i + length + n]).every(([a, b]) =>
        said[a] !== '' && said[a] === said[b] && items[a].speaker === items[i].speaker && items[b].speaker === items[i].speaker);
      // "years and years and" is said for effect, not by accident.
      if (!twice || (said[i + length - 1] === 'and' && said[i] !== 'and')) continue;
      for (let n = i; n < i + length; n++) if (!items[n].types.includes('stutter')) items[n].types.push('stutter');
    }
  }
  return items;
}

/**
 * Takes up what a description said about words wherever they are said, such as "take out the likes".
 * Each such wish is taken up once, so that a box ticked or unticked afterwards stays as you left it.
 */
export function heed(choices: EditChoices, kinds: WordKind[]): EditChoices {
  const fresh = kinds.filter(({phrase, remove}) => choices.heard?.[phrase] !== remove);
  if (!fresh.length) return choices;
  const switched = {...choices.switched};
  const custom = [...choices.custom];
  const heard = {...choices.heard};
  for (const {phrase, remove} of fresh) {
    const known = builtIn.find((type) => type.key === phrase || type.match?.includes(phrase));
    if (!known && !custom.includes(phrase)) custom.push(phrase);
    switched[known?.key ?? `own:${phrase}`] = remove;
    heard[phrase] = remove;
  }
  return {...choices, switched, custom, heard, before: {switched: choices.switched, custom: choices.custom}};
}

export const blockKey = (index: number) => `block:${index}`;

export const isOn = (choices: EditChoices, key: string, types: WordType[]): boolean =>
  choices.switched[key] ?? (key.startsWith('block:') || Boolean(types.find((type) => type.key === key)?.on));

/** Removed if any reason on it is switched on. A choice about the single item always wins. */
export function isRemoved(item: Item, index: number, choices: EditChoices, types: WordType[]): boolean {
  const own = choices.items[index];
  if (own) return own === 'cut';
  if (item.block >= 0 && isOn(choices, blockKey(item.block), types)) return true;
  return item.types.some((key) => isOn(choices, key, types));
}

/** The stretches of the source that are left, with neighbours joined. */
export function keptIntervals(items: Item[], removed: boolean[]): [number, number][] {
  const kept: [number, number][] = [];
  items.forEach((item, i) => {
    if (removed[i] || item.to <= item.from) return;
    const last = kept[kept.length - 1];
    if (last && item.from - last[1] < 0.001) last[1] = item.to;
    else kept.push([item.from, item.to]);
  });
  return kept;
}

/**
 * Cuts or restores a stretch at once. Restoring leaves the ums and silences inside it marked, so that
 * bringing back a sentence does not bring back its throwaway words.
 */
export function paint(
  items: Item[], choices: EditChoices, types: WordType[], indices: number[], cut: boolean
): EditChoices['items'] {
  const next = {...choices.items};
  for (const i of indices) {
    delete next[i];
    if (cut) next[i] = 'cut';
    else {
      const item = items[i];
      const onItsOwn = item.types.some((key) => isOn(choices, key, types));
      if (!onItsOwn && isRemoved(item, i, {...choices, items: next}, types)) next[i] = 'keep';
    }
  }
  return next;
}

/** The stretches of the steps that are not otherwise kept: there the picture stays and the sound goes. */
export function silenced(kept: [number, number][], steps: {from: number; to: number}[]): [number, number][] {
  const out: [number, number][] = [];
  let reached = 0;
  for (const step of [...steps].sort((a, b) => a.from - b.from)) {
    let from = Math.max(reached, step.from);
    for (const [a, b] of kept) {
      if (b <= from || a >= step.to) continue;
      if (a > from) out.push([from, a]);
      from = b;
    }
    if (from < step.to) out.push([from, step.to]);
    reached = Math.max(reached, step.to);
  }
  return out;
}

/** The stretches that go as whole sections: blocks with nothing in them kept. */
export function dropped(items: Item[], removed: boolean[]): [number, number][] {
  const partly = new Set(items.filter((_, i) => !removed[i]).map((item) => item.block));
  return keptIntervals(items, items.map((item) => item.block < 0 || partly.has(item.block)));
}

/**
 * Where a step on screen may not take the picture with it: what is kept anyway, and the whole sections
 * that are removed. A step is only looked for, and only kept silently, outside these.
 */
export function settled(items: Item[], removed: boolean[]): [number, number][] {
  return [...keptIntervals(items, removed), ...dropped(items, removed)].sort((a, b) => a[0] - b[0]);
}

/** The screen changes that the cuts as they stand make worth looking at, and that have not been. */
export function unchecked(
  transcript: TimedTranscript, blocks: Cut[], saved: EditChoices | null, list: StepList
): {from: number; to: number}[] {
  const choices = saved ?? noChoices();
  const items = buildItems(transcript, blocks, choices.custom);
  const types = wordTypes(choices);
  const hidden = settled(items, items.map((item, i) => isRemoved(item, i, choices, types)));
  const looked = new Set(list.looked);
  return (list.changes ?? []).filter((change) => !looked.has(change.from) && silenced(hidden, [change]).length > 0);
}
