export const schema: Record<string, unknown>;
export const system: string;
export const BATCH: number;
export function windows(seconds: number[], longest?: number): {from: number; to: number}[];
export function judge(
  all: {from: number; to: number}[],
  how: {
    topic: string;
    words: [number, string, number][];
    picturesOf: (window: {from: number; to: number}) => Promise<string[]>;
    ask: (content: unknown) => Promise<never>;
  }
): Promise<{from: number; to: number; what: string}[]>;
