export const PROMPT: string;
export interface Cue { from: number; to: number; name: string }
export function cuesFrom(text: string): Cue[];
export function silencesFrom(report: string, sourceSeconds: number): [number, number][];
export function assemble(input: {
  sourceSeconds: number;
  cues: Cue[];
  spoken: {at: number; text: string}[];
  silences: [number, number][];
}): {sourceSeconds: number; speakers: string[]; words: [number, string, number][]; pauses: [number, number][]};
export function ranAway(words: string[], seconds: number): boolean;
