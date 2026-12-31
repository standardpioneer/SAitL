type Change = {from: number; to: number};
type Steps = {steps: (Change & {what: string})[]; changes?: Change[]; looked?: number[]};

export function unchecked(
  transcript: {sourceSeconds: number; words: [number, string, number][]},
  cuts: (Change & {why: string; what: string})[],
  choices: never,
  list: Steps
): Change[];
