import type {Run} from '@df/types';

/** Runs that only the person can move on, the longest waiting first. Nothing here ever changes them. */
export function waitingRuns(runs: Run[]): Run[] {
  return runs
    .filter((run) => run.status === 'review' || run.status === 'stuck' || run.status === 'failed')
    .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt));
}

/** How long ago, in the largest whole unit. */
export function waitedFor(since: string, now = Date.now()): string {
  const minutes = Math.floor((now - Date.parse(since)) / 60_000);
  if (minutes < 1) return 'less than a minute';
  const [count, unit] = minutes < 60 ? [minutes, 'minute']
    : minutes < 1440 ? [Math.floor(minutes / 60), 'hour'] : [Math.floor(minutes / 1440), 'day'];
  return `${count} ${unit}${count === 1 ? '' : 's'}`;
}
