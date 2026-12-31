export interface Transcript { sourceSeconds: number; speakers: string[]; words: [number, string, number][] }
export interface Cut { from: number; to: number; why: string; what: string }
export const system: string;
export const schema: Record<string, unknown>;
export function lines(transcript: {speakers: string[]; words: [number, string, number][]}): string;
export function tidy(cuts: Cut[], sourceSeconds: number): Cut[];
export function promptFor(
  transcript: Transcript,
  request: {topic: string; instructions?: string | null; intents?: string[]; previous?: Cut[]}
): string;
export function proposalFrom(
  answer: {cuts: Cut[]; judgmentCalls: string[]; kinds?: {phrase: string; remove: boolean}[]},
  sourceSeconds: number
): {sourceSeconds: number; cuts: Cut[]; judgmentCalls: string[]; words: []; kinds: {phrase: string; remove: boolean}[]};
