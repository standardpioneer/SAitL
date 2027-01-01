/**
 * Brings Zoom cloud recordings into the app and, when that is switched on, clears from Zoom each meeting
 * that is certainly stored. One file is copied for each call, so that a long night is a series of short
 * pieces of work, each with a fresh Zoom token.
 */
import type {D1Database} from './d1';
import {HttpError, jsonResponse} from './http';
import {PART_BYTES, readJson, saveJson, transcriptKey, videoKey, type UploadedPart, type VideoBucket} from './requests';

export interface ZoomEnv {
  DB: D1Database;
  ZOOM_ACCOUNT_ID?: string;
  ZOOM_CLIENT_ID?: string;
  ZOOM_CLIENT_SECRET?: string;
  /** Whose recordings: an email or user ID. Without it, the first approved user. */
  ZOOM_USER?: string;
  ZOOM_NIGHTLY?: string;
  ZOOM_DELETE?: string;
  ALLOWED_USERS?: string;
}

export interface ZoomCheck {
  state: 'waiting' | 'working' | 'failed' | null;
  message: string;
  /** When the last check ended. */
  checkedAt: string | null;
  /** What the last check, or the one under way, has done. */
  imported: number;
  cleared: number;
  /** The last day the schedule asked for a check. */
  night?: string;
}

interface ZoomFile {
  id: string;
  file_type: string;
  recording_type?: string;
  recording_start: string;
  file_size: number;
  download_url: string;
  status?: string;
}

interface Meeting {
  uuid: string;
  topic: string;
  start_time: string;
  recording_files: ZoomFile[];
}

const CHECK = 'zoom/check';
/** How far back to look. The overlap covers a missed night, or a recording Zoom had not finished. */
const DAYS = 7;
/** 09:00 UTC is the small hours in the Americas. */
const NIGHT_HOUR = 9;
/** The video with the screen and whoever is speaking is wanted most. */
const views = ['shared_screen_with_speaker_view', 'shared_screen_with_gallery_view', 'shared_screen',
  'active_speaker', 'speaker_view'];

export const zoomConfigured = (env: ZoomEnv) =>
  Boolean(env.ZOOM_ACCOUNT_ID && env.ZOOM_CLIENT_ID && env.ZOOM_CLIENT_SECRET);

export async function zoomCheck(bucket: VideoBucket): Promise<ZoomCheck> {
  return (await readJson<ZoomCheck>(bucket, CHECK))
    ?? {state: null, message: '', checkedAt: null, imported: 0, cleared: 0};
}

const save = (bucket: VideoBucket, check: ZoomCheck) => saveJson(bucket, CHECK, check);

async function ask(bucket: VideoBucket, night?: string): Promise<ZoomCheck> {
  const check = await zoomCheck(bucket);
  const next: ZoomCheck = check.state === 'waiting' || check.state === 'working'
    ? {...check, night: night ?? check.night}
    : {...check, state: 'waiting', message: '', imported: 0, cleared: 0, night: night ?? check.night};
  await save(bucket, next);
  return next;
}

/** Asks for the night's check, once a day, when that is switched on. */
export async function askNightly(env: ZoomEnv, bucket: VideoBucket, now = new Date()): Promise<void> {
  if (env.ZOOM_NIGHTLY !== 'on' || !zoomConfigured(env) || now.getUTCHours() < NIGHT_HOUR) return;
  const today = now.toISOString().slice(0, 10);
  if ((await zoomCheck(bucket)).night !== today) await ask(bucket, today);
}

/** GET tells how things stand; POST asks for a check now. */
export async function handleZoom(request: Request, env: ZoomEnv, bucket: VideoBucket): Promise<Response | null> {
  if (new URL(request.url).pathname !== '/api/zoom') return null;
  if (request.method !== 'GET' && request.method !== 'POST') return null;
  if (request.method === 'POST' && !zoomConfigured(env)) throw new HttpError(409, 'zoom-not-set-up');
  const check = request.method === 'POST' ? await ask(bucket) : await zoomCheck(bucket);
  return jsonResponse({
    ...check, configured: zoomConfigured(env), nightly: env.ZOOM_NIGHTLY === 'on', deleting: env.ZOOM_DELETE === 'on',
  });
}

async function answer(response: Response, doing: string): Promise<Response> {
  if (response.ok) return response;
  throw new Error(`Zoom answered ${response.status} to ${doing}: ${(await response.text()).slice(0, 200)}`);
}

async function signIn(env: ZoomEnv): Promise<{authorization: string}> {
  const response = await answer(await fetch('https://zoom.us/oauth/token', {
    method: 'POST',
    headers: {
      authorization: `Basic ${btoa(`${env.ZOOM_CLIENT_ID}:${env.ZOOM_CLIENT_SECRET}`)}`,
      'content-type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({grant_type: 'account_credentials', account_id: env.ZOOM_ACCOUNT_ID!}).toString(),
  }), 'the sign-in');
  return {authorization: `Bearer ${((await response.json()) as {access_token: string}).access_token}`};
}

async function meetings(env: ZoomEnv, headers: {authorization: string}): Promise<Meeting[]> {
  const user = env.ZOOM_USER || env.ALLOWED_USERS?.split(',')[0].trim() || '';
  const day = (ago: number) => new Date(Date.now() - ago * 86_400_000).toISOString().slice(0, 10);
  const found: Meeting[] = [];
  let page = '';
  do {
    const query = new URLSearchParams({from: day(DAYS), to: day(0), page_size: '300', next_page_token: page});
    const response = await answer(await fetch(
      `https://api.zoom.us/v2/users/${encodeURIComponent(user)}/recordings?${query}`, {headers}), 'the list of recordings');
    const body = (await response.json()) as {meetings?: Meeting[]; next_page_token?: string};
    found.push(...(body.meetings ?? []));
    page = body.next_page_token ?? '';
  } while (page);
  return found.sort((a, b) => a.start_time.localeCompare(b.start_time));
}

/**
 * What of a meeting is kept: the best view of each part of its video (a recording stopped and started
 * again has several) and the transcript of each. Null while Zoom is still working on any of it.
 */
export function wanted(meeting: Meeting): {videos: ZoomFile[]; transcripts: ZoomFile[]} | null {
  const files = meeting.recording_files;
  if (files.some((file) => file.status && file.status !== 'completed')) return null;
  const rank = (file: ZoomFile) => {
    const at = views.indexOf((file.recording_type ?? '').replace('(CC)', ''));
    return at < 0 ? views.length : at;
  };
  const best = new Map<string, ZoomFile>();
  for (const file of files.filter((entry) => entry.file_type === 'MP4')) {
    const current = best.get(file.recording_start);
    if (!current || rank(file) < rank(current)) best.set(file.recording_start, file);
  }
  const videos = [...best.values()].sort((a, b) => a.recording_start.localeCompare(b.recording_start));
  return {videos, transcripts: files.filter((file) => file.file_type === 'TRANSCRIPT')};
}

const stored = (db: D1Database, fileId: string) =>
  db.prepare('SELECT request_id FROM zoom_files WHERE file_id = ?').bind(fileId).first<{request_id: string}>();

const record = (db: D1Database, meeting: Meeting, file: ZoomFile, requestId: string, bytes: number) => db
  .prepare(`INSERT INTO zoom_files (file_id, meeting_uuid, meeting_start, request_id, bytes, imported_at)
    VALUES (?, ?, ?, ?, ?, ?)`)
  .bind(file.id, meeting.uuid, meeting.start_time, requestId, bytes, new Date().toISOString());

/** Sends a download into R2 in equal parts, and fails unless all that Zoom says there is arrives. */
async function copy(bucket: VideoBucket, key: string, file: ZoomFile, headers: {authorization: string}): Promise<void> {
  const response = await answer(await fetch(file.download_url, {headers}), 'a download');
  const upload = await bucket.createMultipartUpload(key);
  try {
    const parts: UploadedPart[] = [];
    const part = new Uint8Array(PART_BYTES);
    let filled = 0, total = 0;
    const send = async () => {
      parts.push(await upload.uploadPart(parts.length + 1, part.slice(0, filled).buffer as ArrayBuffer));
      filled = 0;
    };
    const reader = response.body!.getReader();
    for (let next = await reader.read(); !next.done; next = await reader.read()) {
      for (let at = 0; at < next.value.length;) {
        const some = next.value.subarray(at, at + PART_BYTES - filled);
        part.set(some, filled);
        filled += some.length;
        total += some.length;
        at += some.length;
        if (filled === PART_BYTES) await send();
      }
    }
    if (total !== file.file_size) throw new Error(`Zoom says a video is ${file.file_size} bytes and ${total} arrived.`);
    if (filled) await send();
    const object = await upload.complete(parts);
    if (object.size !== file.file_size) throw new Error('A video was not stored whole.');
  } catch (error) {
    await upload.abort().catch(() => {});
    throw error;
  }
}

async function importVideo(
  env: ZoomEnv, bucket: VideoBucket, meeting: Meeting, file: ZoomFile, part: number, parts: number,
  transcript: ZoomFile | undefined, headers: {authorization: string}
): Promise<void> {
  const id = crypto.randomUUID();
  const topic = `${meeting.topic.trim() || 'Zoom meeting'}${parts > 1 ? ` (part ${part})` : ''}`.slice(0, 300);
  const name = `${topic} ${meeting.start_time.slice(0, 10)}`.slice(0, 290);
  await copy(bucket, videoKey(id), file, headers);
  let text: ArrayBuffer | null = null;
  if (transcript) {
    text = await (await answer(await fetch(transcript.download_url, {headers}), 'a transcript')).arrayBuffer();
    if (text.byteLength !== transcript.file_size) throw new Error('A transcript did not arrive whole.');
    await bucket.put(transcriptKey(id), text);
  }
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO edit_requests (id, topic, instructions, video_name, video_size, upload_id,
        transcript_name, transcript_saved, status, created_by, created_at)
        VALUES (?, ?, NULL, ?, ?, '', ?, ?, 'ready', 'zoom', ?)`)
      .bind(id, topic, `${name}.mp4`, file.file_size, text ? `${name}.vtt` : null, text ? 1 : 0, new Date().toISOString()),
    record(env.DB, meeting, file, id, file.file_size),
    ...(text ? [record(env.DB, meeting, transcript!, id, text.byteLength)] : []),
  ]);
}

/** A transcript Zoom finished after its video was brought in. */
async function addTranscript(
  env: ZoomEnv, bucket: VideoBucket, meeting: Meeting, file: ZoomFile, requestId: string,
  headers: {authorization: string}
): Promise<void> {
  const row = await env.DB.prepare('SELECT video_name FROM edit_requests WHERE id = ?')
    .bind(requestId).first<{video_name: string}>();
  // A video you have since deleted needs no transcript.
  if (!row) return void await record(env.DB, meeting, file, requestId, 0).run();
  const text = await (await answer(await fetch(file.download_url, {headers}), 'a transcript')).arrayBuffer();
  if (text.byteLength !== file.file_size) throw new Error('A transcript did not arrive whole.');
  await bucket.put(transcriptKey(requestId), text);
  await env.DB.batch([
    env.DB.prepare('UPDATE edit_requests SET transcript_name = ?, transcript_saved = 1 WHERE id = ?')
      .bind(row.video_name.replace(/\.mp4$/, '.vtt'), requestId),
    record(env.DB, meeting, file, requestId, text.byteLength),
  ]);
}

/** Moves a meeting's cloud recording to Zoom's trash, where Zoom keeps it for 30 days. */
async function clear(env: ZoomEnv, meeting: Meeting, headers: {authorization: string}): Promise<void> {
  // Zoom asks for a UUID holding slashes to be encoded twice.
  const once = encodeURIComponent(meeting.uuid);
  const uuid = meeting.uuid.startsWith('/') || meeting.uuid.includes('//') ? encodeURIComponent(once) : once;
  await answer(await fetch(`https://api.zoom.us/v2/meetings/${uuid}/recordings?action=trash`,
    {method: 'DELETE', headers}), 'a delete');
  await env.DB.prepare('UPDATE zoom_files SET cleared_at = ? WHERE meeting_uuid = ?')
    .bind(new Date().toISOString(), meeting.uuid).run();
}

/** Does the next piece of the check that was asked for. True while there is more to do. */
export async function runZoomCheck(env: ZoomEnv, bucket: VideoBucket): Promise<boolean> {
  const check = {...await zoomCheck(bucket), state: 'working' as const};
  await save(bucket, check);
  const headers = await signIn(env);
  const ready = (await meetings(env, headers))
    .map((meeting) => ({meeting, files: wanted(meeting)}))
    .filter((entry) => entry.files?.videos.length);

  for (const {meeting, files} of ready) {
    const {videos, transcripts} = files!;
    for (const [i, video] of videos.entries()) {
      const transcript = transcripts.find((entry) => entry.recording_start === video.recording_start);
      const have = await stored(env.DB, video.id);
      if (!have) {
        await importVideo(env, bucket, meeting, video, i + 1, videos.length, transcript, headers);
        await save(bucket, {...check, imported: check.imported + 1});
        return true;
      }
      if (transcript && !(await stored(env.DB, transcript.id))) {
        await addTranscript(env, bucket, meeting, transcript, have.request_id, headers);
        return true;
      }
    }
  }

  let cleared = 0;
  if (env.ZOOM_DELETE === 'on') {
    for (const {meeting, files} of ready) {
      // Nothing goes unless every part of it, and every transcript, is recorded as stored whole.
      const all = [...files!.videos, ...files!.transcripts];
      if (!(await Promise.all(all.map((file) => stored(env.DB, file.id)))).every(Boolean)) continue;
      await clear(env, meeting, headers);
      cleared += 1;
    }
  }
  await save(bucket, {...check, state: null, message: '', cleared, checkedAt: new Date().toISOString()});
  return false;
}

export async function zoomFailed(bucket: VideoBucket, message: string): Promise<void> {
  await save(bucket, {...await zoomCheck(bucket), state: 'failed', message, checkedAt: new Date().toISOString()});
}
