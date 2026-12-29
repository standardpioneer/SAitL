/** One use of the process: a recipe and a number of guests, up to an approved shopping list. */
export interface RunItem {
  /** The recipe line it came from. */
  line: string;
  name: string;
  unit: string;
  /** The recipe's amount: one number, a range as two, or null where the recipe gives none. */
  amount: number[] | null;
  /** The amount to buy, as text, worked out by the server. */
  scaled?: string;
  /** What was marked at the shop now being visited. */
  mark?: {got: 'enough' | 'some' | 'none'; amount?: number[]};
  /** How much was brought from earlier shops, where the recipe gives an amount. */
  found?: number;
  /** Enough has been found. */
  done?: boolean;
  /** What is still to get, as text, worked out by the server. */
  need?: string;
}

export interface RunProblem {
  kind: 'amount' | 'missing';
  line: string;
  /** For an amount: which item it is about. */
  item?: number;
}

export interface Run {
  id: string;
  recipe: string;
  guests: number;
  /** How many the recipe serves; null until it is read or typed. */
  servings: number | null;
  items: RunItem[] | null;
  problems: RunProblem[];
  /** 'approved' is being shopped for; 'done' has everything; 'stopped' ended while short. */
  status: 'saved' | 'needs-servings' | 'fix' | 'ready' | 'approved' | 'done' | 'stopped' | 'dropped';
  /** Which shop this is, from 1. */
  shop?: number;
  intentVersion: number;
  workflowVersion: number | null;
}
