import {computed, signal} from '@lit-labs/signals';
import type {Run} from '@df/types';
import {resolveBackendUrl} from '../utils/companion-app-backend-url.js';
import {fetchWithStartupRetry} from '../utils/fetch-with-startup-retry.js';

const runsSignal = signal<Run[]>([]);
const busySignal = signal(false);
const errorSignal = signal<string | null>(null);

export const runState = computed(() => ({
  runs: runsSignal.get(),
  busy: busySignal.get(),
  error: errorSignal.get(),
}));

const messages: Record<string, string> = {
  unauthorized: 'You are not signed in as an approved user.',
  'no-workflow': 'There is no workflow yet, so nothing can be run.',
  'workflow-out-of-date': 'The intents have changed since the workflow was designed. It needs redesigning first.',
  'models-not-configured': 'No model is available to this app.',
  'invalid-note': 'Write a note first, at most 4000 characters.',
  'invalid-comment': 'Write what should be different, or your own sentence, at most 500 characters.',
  'check-failed': 'Your sentence could not be checked just now. It is still in the box; try again.',
};

async function request(path: string, body?: object): Promise<any> {
  const url = resolveBackendUrl(path);
  const headers = {Accept: 'application/json', 'Content-Type': 'application/json'};
  // Only reading is safe to repeat.
  const response = body
    ? await fetch(url, {method: 'POST', credentials: 'include', headers, body: JSON.stringify(body)})
    : await fetchWithStartupRetry(url, {credentials: 'include', headers});
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const code = String(payload?.error ?? response.status);
    throw new Error(messages[code] ?? `Request failed (${code})`);
  }
  return payload;
}

async function guarded(work: () => Promise<void>): Promise<boolean> {
  busySignal.set(true);
  errorSignal.set(null);
  try {
    await work();
    return true;
  } catch (error) {
    errorSignal.set(error instanceof Error ? error.message : 'The request failed');
    return false;
  } finally {
    busySignal.set(false);
  }
}

export async function loadRuns(): Promise<void> {
  try {
    runsSignal.set((await request('/api/runs')).runs);
  } catch (error) {
    errorSignal.set(error instanceof Error ? error.message : 'The request failed');
  }
}

const keep = (run: Run) => runsSignal.set([run, ...runsSignal.get().filter((entry) => entry.id !== run.id)]);

export const startRun = (note: string) => guarded(async () => keep(await request('/api/runs', {note})));

export const decideRun = (id: string, action: 'approve' | 'change' | 'own' | 'drop', comment?: string) =>
  guarded(async () => keep(await request(`/api/runs/${id}/decision`, {action, comment})));

export const retryRun = (id: string) => guarded(async () => keep(await request(`/api/runs/${id}/retry`, {})));
