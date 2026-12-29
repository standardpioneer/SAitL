export * from './df-segmented-button.js';
export * from './df-upload-link.js';
export * from './cf-auth.types.js';
export * from './companion-app.types.js';
export * from './example-sql-crud.types.js';
export * from './example-kv-crud.types.js';
export * from './example-storage-crd.types.js';
export * from './intent.types.js';
export * from './workflow.types.js';

export type RunStatus = 'working' | 'review' | 'stuck' | 'failed' | 'done' | 'dropped';

export interface RunDraft {
  /** Set when the person approved it although the check objected. */
  overruled?: boolean;
  sentence: string;
  words: number;
  problems: string[];
  leftOut: string[];
  drafter: string;
  checker: string;
  /** What the person asked for before this draft, if they asked for a change. */
  advice?: string;
}

export interface Run {
  id: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  workflowVersion: number;
  intentVersion: number;
  note: string;
  status: RunStatus;
  drafts: RunDraft[];
  /** What the person last asked for; empty if nothing. */
  advice: string;
}
