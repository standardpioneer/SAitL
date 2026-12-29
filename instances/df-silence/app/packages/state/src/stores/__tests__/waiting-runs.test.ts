import {describe, expect, it} from 'vitest';
import type {Run} from '@df/types';
import {waitedFor, waitingRuns} from '../../utils/waiting-runs.js';

const run = (status: Run['status'], updatedAt: string) => ({id: status, status, updatedAt}) as Run;

describe('waiting runs', () => {
  it('lists only what the person must move on, the longest waiting first', () => {
    const runs = [run('review', '2026-01-02T00:00:00Z'), run('done', '2026-01-01T00:00:00Z'),
      run('dropped', '2026-01-01T00:00:00Z'), run('stuck', '2026-01-01T00:00:00Z')];
    expect(waitingRuns(runs).map((entry) => entry.status)).toEqual(['stuck', 'review']);
  });

  it('says how long in whole units', () => {
    const since = '2026-01-01T00:00:00Z';
    const after = (seconds: number) => waitedFor(since, Date.parse(since) + seconds * 1000);
    expect([after(30), after(60), after(7200), after(172_800)])
      .toEqual(['less than a minute', '1 minute', '2 hours', '2 days']);
  });
});
