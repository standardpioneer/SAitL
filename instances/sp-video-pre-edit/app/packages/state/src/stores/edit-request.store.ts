import {computed, signal} from '@lit-labs/signals';
import type {CutList, EditChoices, EditRequest, TimedTranscript, StepList, EditRequestInput, EditRequestState, VideoVersion, JobStatus} from '@df/types';
import {resolveBackendUrl} from '../utils/companion-app-backend-url.js';
import {fetchWithStartupRetry} from '../utils/fetch-with-startup-retry.js';

const itemsSignal = signal<EditRequest[]>([]);
const sendingSignal = signal<EditRequestState['sending']>(null);
const errorSignal = signal<string | null>(null);
const retryDelaysMs = [1000, 3000, 8000];

export const editRequestState = computed<EditRequestState>(() => ({
  items: itemsSignal.get(),
  sending: sendingSignal.get(),
  error: errorSignal.get(),
}));

const messages: Record<string, string> = {
  unauthorized: 'You are not signed in as an approved user.',
  'video-too-large': 'That video is over 10 GB, the most this app takes.',
  'transcript-too-large': 'That transcript is over 5 MB. Check that it is the transcript and not the video.',
  'empty-transcript': 'That transcript file is empty.',
};

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(resolveBackendUrl(path), {credentials: 'include', ...init});
  const payload = (await response.json().catch(() => null)) as (T & {error?: string}) | null;
  if (!response.ok) {
    const code = payload?.error ?? '';
    throw new Error(messages[code] ?? `The server answered ${response.status} ${code}`.trim());
  }
  return payload as T;
}

/** Sending the same part again is harmless, so a failure is tried again. */
async function sendAgainOnFailure(path: string, body: Blob): Promise<void> {
  for (let attempt = 0; ; attempt++) {
    try {
      await call(path, {method: 'PUT', body});
      return;
    } catch (error) {
      if (attempt >= retryDelaysMs.length) throw error;
      await new Promise((resolve) => setTimeout(resolve, retryDelaysMs[attempt]));
    }
  }
}

export async function loadEditRequests(): Promise<void> {
  try {
    const response = await fetchWithStartupRetry(resolveBackendUrl('/api/requests'), {credentials: 'include'});
    if (!response.ok) throw new Error(`Your videos could not be listed (${response.status}).`);
    itemsSignal.set((await response.json()) as EditRequest[]);
  } catch (error) {
    errorSignal.set((error as Error).message);
  }
}

/** Null when no cuts have been proposed for this video. */
export async function loadCutList(id: string): Promise<CutList | null> {
  return call<CutList | null>(`/api/requests/${id}/cuts`);
}

/** Null until a word-timed transcript has been made. */
export async function loadTimedTranscript(id: string): Promise<TimedTranscript | null> {
  return call<TimedTranscript | null>(`/api/requests/${id}/words`);
}

/** Null until the picture has been looked at. */
export async function loadSteps(id: string): Promise<StepList | null> {
  return call<StepList | null>(`/api/requests/${id}/steps`);
}

export async function loadLookStatus(id: string): Promise<JobStatus> {
  return call<JobStatus>(`/api/requests/${id}/look`);
}

export async function loadEditChoices(id: string): Promise<EditChoices | null> {
  return call<EditChoices | null>(`/api/requests/${id}/choices`);
}

export async function saveEditChoices(id: string, choices: EditChoices): Promise<void> {
  await call(`/api/requests/${id}/choices`, {
    method: 'PUT', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(choices),
  });
}

export async function loadVideoVersions(id: string): Promise<VideoVersion[]> {
  return call<VideoVersion[]>(`/api/requests/${id}/videos`);
}

export const videoVersionUrl = (id: string, n: number) => resolveBackendUrl(`/api/requests/${id}/videos/${n}`);

export async function loadRenderStatus(id: string): Promise<JobStatus> {
  return call<JobStatus>(`/api/requests/${id}/render`);
}

export async function askForVersion(id: string): Promise<JobStatus> {
  return call<JobStatus>(`/api/requests/${id}/render`, {method: 'POST'});
}

export async function loadProposeStatus(id: string): Promise<JobStatus> {
  return call<JobStatus>(`/api/requests/${id}/propose`);
}

/** Asks for new cuts to suit what is described. */
export async function askForCuts(id: string, instructions: string): Promise<JobStatus> {
  return call<JobStatus>(`/api/requests/${id}/propose`, {
    method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({instructions}),
  });
}

export async function loadTranscribeStatus(id: string): Promise<JobStatus> {
  return call<JobStatus>(`/api/requests/${id}/transcribe`);
}

/** Asks for another try after one that failed. */
export async function askForTranscript(id: string): Promise<JobStatus> {
  return call<JobStatus>(`/api/requests/${id}/transcribe`, {method: 'POST'});
}

/** Sends what is missing of a request: the transcript, then the video's parts. */
async function send(request: EditRequest, video: File, transcript: File | null): Promise<void> {
  const base = `/api/requests/${request.id}`;
  const count = Math.ceil(video.size / request.partSize);
  const sent = new Set(request.sentParts);
  const bytesOf = (part: number) => Math.min(request.partSize, video.size - (part - 1) * request.partSize);
  let sentBytes = [...sent].reduce((sum, part) => sum + bytesOf(part), 0);
  const progress = () => sendingSignal.set({id: request.id, sentBytes, totalBytes: video.size});

  progress();
  if (transcript) {
    await call(`${base}/transcript?name=${encodeURIComponent(transcript.name)}`, {method: 'PUT', body: transcript});
  }
  for (let part = 1; part <= count; part++) {
    if (sent.has(part)) continue;
    const start = (part - 1) * request.partSize;
    await sendAgainOnFailure(`${base}/parts/${part}`, video.slice(start, start + request.partSize));
    sentBytes += bytesOf(part);
    progress();
  }
  await call(`${base}/complete`, {method: 'POST'});
}

async function sending(work: () => Promise<void>): Promise<boolean> {
  errorSignal.set(null);
  try {
    await work();
    return true;
  } catch (error) {
    errorSignal.set((error as Error).message);
    return false;
  } finally {
    await loadEditRequests();
    sendingSignal.set(null);
  }
}

/** True when everything arrived. What was typed is saved before any file is sent. */
export async function createEditRequest(input: EditRequestInput): Promise<boolean> {
  return sending(async () => {
    sendingSignal.set({id: null, sentBytes: 0, totalBytes: input.video.size});
    const request = await call<EditRequest>('/api/requests', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        topic: input.topic,
        instructions: input.instructions,
        videoName: input.video.name,
        videoSize: input.video.size,
        transcriptName: input.transcript?.name,
      }),
    });
    await send(request, input.video, input.transcript);
  });
}

export async function resumeEditRequest(id: string, video: File, transcript: File | null): Promise<boolean> {
  const request = itemsSignal.get().find((item) => item.id === id);
  if (!request) return false;
  if (video.name !== request.videoName || video.size !== request.videoSize) {
    errorSignal.set(`That is a different file. To carry on, choose ${request.videoName} unchanged.`);
    return false;
  }
  return sending(() => send(request, video, transcript));
}

export async function removeEditRequest(id: string): Promise<void> {
  errorSignal.set(null);
  try {
    await call(`/api/requests/${id}`, {method: 'DELETE'});
  } catch (error) {
    errorSignal.set((error as Error).message);
  }
  await loadEditRequests();
}
