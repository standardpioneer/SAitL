import {computed, signal} from '@lit-labs/signals';
import {resolveBackendUrl} from '../utils/companion-app-backend-url.js';
import {loadWorkflow} from './workflow.store.js';

export interface ProposedChange {
  kind: 'added' | 'changed' | 'retired';
  statement: string;
  steps: string[];
  does: string;
  needsNewStep: boolean;
  clashes: Array<{with: string; why: string}>;
}
export interface Proposal {
  intentVersion: number;
  changes: ProposedChange[];
  record: object;
}

const proposalSignal = signal<Proposal | null>(null);
const busySignal = signal(false);
const errorSignal = signal<string | null>(null);

export const redesignState = computed(() => ({
  proposal: proposalSignal.get(),
  busy: busySignal.get(),
  error: errorSignal.get(),
}));

async function send(path: string, method: 'POST' | 'PUT', body: object): Promise<any> {
  const response = await fetch(resolveBackendUrl(path), {
    method,
    credentials: 'include',
    headers: {Accept: 'application/json', 'Content-Type': 'application/json'},
    body: JSON.stringify(body),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw new Error(String(payload?.error ?? response.status));
  return payload;
}

async function guarded(failure: string, work: () => Promise<void>): Promise<void> {
  busySignal.set(true);
  errorSignal.set(null);
  try {
    await work();
  } catch (error) {
    console.error(error);
    errorSignal.set(failure);
  } finally {
    busySignal.set(false);
  }
}

export const requestProposal = () =>
  guarded('No proposal could be made just now. Your intent is saved. Press the button to try again.', async () => {
    const result = await send('/api/workflow/proposal', 'POST', {});
    proposalSignal.set(result.needed ? result : null);
    if (!result.needed) await loadWorkflow();
  });

export const acceptProposal = () =>
  guarded('The change was not saved. The proposal is still here; press Accept again.', async () => {
    await send('/api/workflow', 'PUT', proposalSignal.get()!.record);
    proposalSignal.set(null);
    await loadWorkflow();
  });

export function discardProposal(): void {
  proposalSignal.set(null);
  errorSignal.set(null);
}
