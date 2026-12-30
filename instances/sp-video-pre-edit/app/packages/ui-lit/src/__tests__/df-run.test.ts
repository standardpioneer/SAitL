import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {createEditRequest, editRequestState, loadEditRequests, resumeEditRequest} from '@df/state';
import type {EditRequest} from '@df/types';

let items: EditRequest[];
let sent: string[];
let failParts: boolean;

beforeEach(() => {
  items = [];
  sent = [];
  failParts = false;
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
    const {pathname} = new URL(url);
    if (!init.method) return Response.json(items);
    sent.push(`${init.method} ${pathname.replace('/api/requests', '')}`);
    if (failParts && pathname.includes('/parts/')) return Response.json({error: 'internal-server-error'}, {status: 500});
    return Response.json({id: 'r', partSize: 4, sentParts: []});
  }));
});
afterEach(() => vi.unstubAllGlobals());

const video = new File(['0123456789'], 'a.mp4');
const input = {video, transcript: new File(['WEBVTT'], 'a.vtt'), topic: 'Deploying', instructions: ''};

describe('uploading a video', () => {
  it('saves the request, then the transcript, then every part', async () => {
    expect(await createEditRequest(input)).toBe(true);
    expect(sent).toEqual(['POST ', 'PUT /r/transcript', 'PUT /r/parts/1', 'PUT /r/parts/2', 'PUT /r/parts/3', 'POST /r/complete']);
  });

  it('says so when a part keeps failing', async () => {
    vi.useFakeTimers();
    failParts = true;
    const result = createEditRequest(input);
    await vi.runAllTimersAsync();
    expect(await result).toBe(false);
    expect(editRequestState.get().error).toContain('500');
    vi.useRealTimers();
  });

  it('carries on with only the missing parts, and only with the same file', async () => {
    items = [{id: 'r', videoName: 'a.mp4', videoSize: 10, partSize: 4, sentParts: [1, 2]} as EditRequest];
    await loadEditRequests();
    expect(await resumeEditRequest('r', new File(['x'], 'b.mp4'), null)).toBe(false);
    expect(await resumeEditRequest('r', video, null)).toBe(true);
    expect(sent).toEqual(['PUT /r/parts/3', 'POST /r/complete']);
  });
});
