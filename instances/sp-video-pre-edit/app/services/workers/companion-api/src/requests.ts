/**
 * Requests to edit a video, and the upload of their files to R2. A recording is far larger than
 * one request to a Worker may be, so it arrives in parts and an interrupted upload can carry on.
 */
import type {D1Database} from './d1';
import {HttpError, jsonBody, jsonResponse, text} from './http';

export const PART_BYTES = 20 * 1024 * 1024;
const VIDEO_LIMIT_BYTES = 10 * 1024 * 1024 * 1024;
const TRANSCRIPT_LIMIT_BYTES = 5 * 1024 * 1024;

export interface UploadedPart {
  partNumber: number;
  etag: string;
}

interface MultipartUpload {
  uploadId: string;
  uploadPart(partNumber: number, value: ArrayBuffer): Promise<UploadedPart>;
  complete(parts: UploadedPart[]): Promise<{size: number}>;
  abort(): Promise<void>;
}

export interface VideoBucket {
  createMultipartUpload(key: string): Promise<MultipartUpload>;
  resumeMultipartUpload(key: string, uploadId: string): MultipartUpload;
  put(key: string, value: ArrayBuffer): Promise<unknown>;
  delete(key: string): Promise<void>;
  get(key: string, options?: {range: {offset: number; length: number}}):
    Promise<{text(): Promise<string>; body: ReadableStream} | null>;
}

interface Row {
  id: string;
  topic: string;
  instructions: string | null;
  video_name: string;
  video_size: number;
  upload_id: string;
  transcript_name: string | null;
  transcript_saved: number;
  status: 'uploading' | 'ready';
  created_by: string;
  created_at: string;
  /** When the Zoom meeting it came from began. */
  zoom_start?: string | null;
}

export const videoKey = (id: string) => `requests/${id}/source`;
export const transcriptKey = (id: string) => `requests/${id}/transcript`;
const stored = ['cuts', 'words', 'choices'];
export const storedKey = (id: string, name: string) => `requests/${id}/${name}`;
const partCount = (size: number) => Math.ceil(size / PART_BYTES);

/** Returns null when the path is not a request route. */
export async function handleRequests(
  request: Request,
  db: D1Database,
  bucket: VideoBucket,
  author: string,
  /** Whether a container in Cloudflare does the work when no helper is running. */
  cloud = false
): Promise<Response | null> {
  const path = new URL(request.url).pathname;
  if (path === '/api/requests') {
    if (request.method === 'GET') return list(db);
    if (request.method === 'POST') return create(await jsonBody(request), db, bucket, author);
    return null;
  }
  if (path === '/api/renderer' && request.method === 'PUT') {
    await saveJson(bucket, HELPER_KEY, {seenAt: Date.now()});
    return jsonResponse({seen: true});
  }
  const match = path.match(/^\/api\/requests\/([^/]+)(?:\/(transcript|complete|cuts|words|choices|source|render|transcribe|propose|videos(?:\/(\d+)(?:\/(complete|\d+))?)?|parts\/(\d+)))?$/);
  if (!match) return null;
  const [, id, action, version, step, part] = match;
  const row = await db.prepare('SELECT * FROM edit_requests WHERE id = ?').bind(id).first<Row>();
  if (!row) throw new HttpError(404, 'request-not-found');

  if (!action && request.method === 'DELETE') return remove(db, bucket, row);
  if (stored.includes(action) && request.method === 'GET') return getStored(bucket, row, action);
  if (stored.includes(action) && request.method === 'PUT') {
    return putStored(await jsonBody(request), bucket, row, action);
  }
  if (action?.startsWith('videos')) {
    if (request.method === 'GET') return version ? play(request, bucket, row, Number(version)) : listVersions(bucket, row);
    return version ? addVersion(request, bucket, row, Number(version), step) : null;
  }
  if (action === 'source' && request.method === 'GET') return download(bucket, row);
  if (action === 'propose' && request.method === 'POST') return askForCuts(request, db, bucket, row, cloud);
  if (action === 'render' || action === 'transcribe' || action === 'propose') return job(request, bucket, row, action, cloud);
  if (action === 'transcript' && request.method === 'GET') return zoomTranscript(bucket, row);
  // A finished upload is the master copy, and is never written over.
  if (row.status !== 'uploading') throw new HttpError(409, 'already-uploaded');
  if (part && request.method === 'PUT') return putPart(request, db, bucket, row, Number(part));
  if (action === 'transcript' && request.method === 'PUT') return putTranscript(request, db, bucket, row);
  if (action === 'complete' && request.method === 'POST') return complete(db, bucket, row);
  return null;
}

async function list(db: D1Database): Promise<Response> {
  const [requests, parts] = await db.batch([
    db.prepare(`SELECT *, (SELECT meeting_start FROM zoom_files WHERE request_id = edit_requests.id LIMIT 1)
      AS zoom_start FROM edit_requests ORDER BY created_at DESC, id`),
    db.prepare('SELECT request_id, part_number FROM edit_request_parts'),
  ]);
  const sent = (parts.results ?? []) as unknown as Array<{request_id: string; part_number: number}>;
  return jsonResponse(((requests.results ?? []) as unknown as Row[]).map((row) =>
    view(row, sent.filter((part) => part.request_id === row.id).map((part) => part.part_number))));
}

function view(row: Row, sentParts: number[]) {
  return {
    id: row.id,
    topic: row.topic,
    instructions: row.instructions,
    videoName: row.video_name,
    videoSize: row.video_size,
    transcriptName: row.transcript_name,
    transcriptSaved: Boolean(row.transcript_saved),
    status: row.status,
    partSize: PART_BYTES,
    sentParts,
    createdAt: row.created_at,
    zoomStart: row.zoom_start ?? null,
  };
}

async function create(
  body: Record<string, unknown>,
  db: D1Database,
  bucket: VideoBucket,
  author: string
): Promise<Response> {
  const size = body.videoSize;
  if (!Number.isInteger(size) || (size as number) < 1) throw new HttpError(400, 'invalid-videoSize');
  if ((size as number) > VIDEO_LIMIT_BYTES) throw new HttpError(413, 'video-too-large');
  const optional = (value: unknown, field: string, max: number) =>
    value === undefined || value === null || value === '' ? null : text(value, field, 0, max) || null;
  const id = crypto.randomUUID();
  const topic = text(body.topic, 'topic', 1, 300);
  const instructions = optional(body.instructions, 'instructions', 2000);
  const videoName = text(body.videoName, 'videoName', 1, 300);
  const transcriptName = optional(body.transcriptName, 'transcriptName', 300);
  const upload = await bucket.createMultipartUpload(videoKey(id));
  const row: Row = {
    id, topic, instructions, video_name: videoName, video_size: size as number,
    upload_id: upload.uploadId, transcript_name: transcriptName, transcript_saved: 0,
    status: 'uploading', created_by: author, created_at: new Date().toISOString(),
  };
  await db
    .prepare(`INSERT INTO edit_requests (id, topic, instructions, video_name, video_size, upload_id,
      transcript_name, transcript_saved, status, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind(row.id, row.topic, row.instructions, row.video_name, row.video_size, row.upload_id,
      row.transcript_name, row.transcript_saved, row.status, row.created_by, row.created_at)
    .run();
  return jsonResponse(view(row, []), 201);
}

async function putPart(
  request: Request,
  db: D1Database,
  bucket: VideoBucket,
  row: Row,
  partNumber: number
): Promise<Response> {
  const count = partCount(row.video_size);
  if (partNumber < 1 || partNumber > count) throw new HttpError(400, 'invalid-part');
  const bytes = await request.arrayBuffer();
  const expected = partNumber === count ? row.video_size - PART_BYTES * (count - 1) : PART_BYTES;
  if (bytes.byteLength !== expected) throw new HttpError(400, 'wrong-part-size');
  const upload = bucket.resumeMultipartUpload(videoKey(row.id), row.upload_id);
  const {etag} = await upload.uploadPart(partNumber, bytes);
  await db
    .prepare(`INSERT INTO edit_request_parts (request_id, part_number, etag) VALUES (?, ?, ?)
      ON CONFLICT (request_id, part_number) DO UPDATE SET etag = excluded.etag`)
    .bind(row.id, partNumber, etag)
    .run();
  return jsonResponse({partNumber});
}

async function putTranscript(
  request: Request,
  db: D1Database,
  bucket: VideoBucket,
  row: Row
): Promise<Response> {
  const name = text(new URL(request.url).searchParams.get('name'), 'transcriptName', 1, 300);
  const bytes = await request.arrayBuffer();
  if (!bytes.byteLength) throw new HttpError(400, 'empty-transcript');
  if (bytes.byteLength > TRANSCRIPT_LIMIT_BYTES) throw new HttpError(413, 'transcript-too-large');
  await bucket.put(transcriptKey(row.id), bytes);
  await db
    .prepare('UPDATE edit_requests SET transcript_name = ?, transcript_saved = 1 WHERE id = ?')
    .bind(name, row.id)
    .run();
  return jsonResponse({saved: true});
}

async function complete(db: D1Database, bucket: VideoBucket, row: Row): Promise<Response> {
  const {results} = await db
    .prepare('SELECT part_number, etag FROM edit_request_parts WHERE request_id = ? ORDER BY part_number')
    .bind(row.id)
    .all<{part_number: number; etag: string}>();
  if ((results?.length ?? 0) !== partCount(row.video_size)) throw new HttpError(409, 'parts-missing');
  const upload = bucket.resumeMultipartUpload(videoKey(row.id), row.upload_id);
  const object = await upload.complete(results!.map((part) => ({partNumber: part.part_number, etag: part.etag})));
  if (object.size !== row.video_size) throw new HttpError(500, 'size-mismatch');
  // A transcript that never arrived is not waited for: it is optional.
  await db.prepare(`UPDATE edit_requests SET status = 'ready' WHERE id = ?`).bind(row.id).run();
  return jsonResponse({status: 'ready'});
}

async function getStored(bucket: VideoBucket, row: Row, name: string): Promise<Response> {
  const stored = await bucket.get(storedKey(row.id, name));
  return jsonResponse(stored ? JSON.parse(await stored.text()) : null);
}

async function putStored(
  body: Record<string, unknown>,
  bucket: VideoBucket,
  row: Row,
  name: string
): Promise<Response> {
  const problem = name === 'cuts' ? !validCuts(body)
    : name === 'words' ? !Array.isArray(body.words) || !Array.isArray(body.pauses) || !Array.isArray(body.speakers)
    : !body.switched || !body.items || !Array.isArray(body.custom) || typeof body.note !== 'string';
  if (problem) throw new HttpError(400, `invalid-${name}`);
  await bucket.put(storedKey(row.id, name), new TextEncoder().encode(JSON.stringify(body)).buffer as ArrayBuffer);
  return jsonResponse({saved: true});
}

/** Time-saving cuts must be in order, apart, and inside the video, or the new length is wrong. */
function validCuts({sourceSeconds, cuts, judgmentCalls, words}: Record<string, unknown>): boolean {
  if (!Array.isArray(cuts) || !Array.isArray(judgmentCalls) || !Array.isArray(words)) return false;
  let end = 0;
  for (const cut of cuts as {from: number; to: number; soundOnly?: boolean}[]) {
    const within = cut.from >= (cut.soundOnly ? 0 : end) && cut.to > cut.from && cut.to <= (sourceSeconds as number);
    if (!within) return false;
    if (!cut.soundOnly) end = cut.to;
  }
  return true;
}

export interface Version {
  n: number;
  seconds: number;
  bytes: number;
  createdAt: string;
  choices: unknown;
}

export const versionKey = (id: string, n: number) => `requests/${id}/videos/${n}`;

export async function versions(bucket: VideoBucket, row: {id: string}): Promise<Version[]> {
  const list = await bucket.get(storedKey(row.id, 'videos'));
  return list ? JSON.parse(await list.text()) : [];
}

async function listVersions(bucket: VideoBucket, row: Row): Promise<Response> {
  return jsonResponse(await versions(bucket, row));
}

/**
 * A made video is as hard to send as a recording, so it too arrives in parts: start, send each part,
 * then finish. A new version never takes the place of an earlier one.
 */
async function addVersion(
  request: Request,
  bucket: VideoBucket,
  row: Row,
  n: number,
  step: string | undefined
): Promise<Response> {
  const list = await versions(bucket, row);
  if (list.some((entry) => entry.n === n)) throw new HttpError(409, 'version-exists');
  const key = versionKey(row.id, n);
  if (request.method === 'POST' && !step) {
    return jsonResponse({uploadId: (await bucket.createMultipartUpload(key)).uploadId, partSize: PART_BYTES}, 201);
  }
  const uploadId = text(new URL(request.url).searchParams.get('upload'), 'upload', 1, 2000);
  const upload = bucket.resumeMultipartUpload(key, uploadId);
  if (request.method === 'PUT' && step && step !== 'complete') {
    return jsonResponse(await upload.uploadPart(Number(step), await request.arrayBuffer()));
  }
  if (request.method !== 'POST' || step !== 'complete') throw new HttpError(404, 'not-found');
  const body = await jsonBody(request);
  const {parts, seconds, choices} = body as {parts: UploadedPart[]; seconds: number; choices: unknown};
  if (!Array.isArray(parts) || !parts.length) throw new HttpError(400, 'invalid-parts');
  const {size} = await upload.complete(parts);
  await saveJson(bucket, storedKey(row.id, 'videos'),
    [...list, {n, seconds, bytes: size, createdAt: new Date().toISOString(), choices}]);
  return jsonResponse({n}, 201);
}

/** Sends the part of the video a player asks for, so that it can jump about. */
async function play(request: Request, bucket: VideoBucket, row: Row, n: number): Promise<Response> {
  const entry = (await versions(bucket, row)).find((version) => version.n === n);
  if (!entry) throw new HttpError(404, 'version-not-found');
  const range = request.headers.get('Range')?.match(/^bytes=(\d*)-(\d*)$/);
  let start = 0;
  let end = entry.bytes - 1;
  if (range && (range[1] || range[2])) {
    if (!range[1]) start = Math.max(0, entry.bytes - Number(range[2]));
    else {
      start = Number(range[1]);
      if (range[2]) end = Math.min(end, Number(range[2]));
    }
  }
  if (start > end) throw new HttpError(416, 'range-not-satisfiable');
  const object = await bucket.get(versionKey(row.id, n), {range: {offset: start, length: end - start + 1}});
  if (!object) throw new HttpError(404, 'version-not-found');
  return new Response(object.body, {
    status: range ? 206 : 200,
    headers: {
      'Accept-Ranges': 'bytes',
      'Content-Type': 'video/mp4',
      'Content-Length': String(end - start + 1),
      ...(range ? {'Content-Range': `bytes ${start}-${end}/${entry.bytes}`} : {}),
    },
  });
}

const HELPER_KEY = 'requests/renderer-seen';
/** The helper reports every 20 seconds; after this long without a word it is taken to be stopped. */
const HELPER_QUIET_MS = 60_000;

export async function saveJson(bucket: VideoBucket, key: string, value: unknown): Promise<void> {
  await bucket.put(key, new TextEncoder().encode(JSON.stringify(value)).buffer as ArrayBuffer);
}

export async function readJson<T>(bucket: VideoBucket, key: string): Promise<T | null> {
  const stored = await bucket.get(key);
  return stored ? (JSON.parse(await stored.text()) as T) : null;
}

export async function helperRunning(bucket: VideoBucket): Promise<boolean> {
  const helper = await readJson<{seenAt: number}>(bucket, HELPER_KEY);
  return Boolean(helper && Date.now() - helper.seenAt < HELPER_QUIET_MS);
}

export interface Job {
  state: 'waiting' | 'working' | 'failed' | null;
  message: string;
  /** Who is doing it, and when they last said so, so that the Mac and the cloud do not both. */
  by?: 'helper' | 'cloud';
  at?: number;
}

async function download(bucket: VideoBucket, row: Row): Promise<Response> {
  const object = row.status === 'ready' ? await bucket.get(videoKey(row.id)) : null;
  if (!object) throw new HttpError(404, 'no-source');
  return new Response(object.body, {
    headers: {'Content-Type': 'application/octet-stream', 'Content-Length': String(row.video_size)},
  });
}

async function zoomTranscript(bucket: VideoBucket, row: Row): Promise<Response> {
  const object = row.transcript_saved ? await bucket.get(transcriptKey(row.id)) : null;
  if (!object) throw new HttpError(404, 'no-transcript');
  return new Response(object.body, {headers: {'Content-Type': 'text/plain; charset=utf-8'}});
}

/**
 * Work on a recording: a version to render, the words to transcribe or cuts to propose again: POST by a person to ask
 * for it, PUT by the helper as it goes.
 */
async function job(
  request: Request,
  bucket: VideoBucket,
  row: Row,
  name: string,
  cloud: boolean
): Promise<Response> {
  const key = storedKey(row.id, name);
  let current = (await readJson<Job>(bucket, key)) ?? {state: null, message: ''};
  if (request.method === 'POST' && current.state !== 'waiting' && current.state !== 'working') {
    current = {state: 'waiting', message: ''};
    await saveJson(bucket, key, current);
  } else if (request.method === 'PUT') {
    const body = await jsonBody(request);
    if (!['working', 'failed', 'done'].includes(body.state as string)) throw new HttpError(400, 'invalid-state');
    current = {
      state: body.state === 'done' ? null : (body.state as Job['state']),
      message: String(body.message ?? ''),
      by: 'helper',
      at: Date.now(),
    };
    await saveJson(bucket, key, current);
  }
  return jsonResponse({
    ...current,
    // What the screens ask is whether anything will do the work.
    helperRunning: cloud || (await helperRunning(bucket)),
    ...(name === 'transcribe' ? {done: Boolean(await bucket.get(storedKey(row.id, 'words')))} : {}),
  });
}

/** New cuts to suit what the person now describes. The words have to be there first. */
async function askForCuts(
  request: Request,
  db: D1Database,
  bucket: VideoBucket,
  row: Row,
  cloud: boolean
): Promise<Response> {
  const body = await jsonBody(request);
  const instructions = body.instructions ? text(body.instructions, 'instructions', 0, 2000) || null : null;
  if (!(await bucket.get(storedKey(row.id, 'words')))) throw new HttpError(409, 'not-transcribed');
  const current = await readJson<Job>(bucket, storedKey(row.id, 'propose'));
  if (current?.state === 'waiting' || current?.state === 'working') throw new HttpError(409, 'already-asked');
  await db.prepare('UPDATE edit_requests SET instructions = ? WHERE id = ?').bind(instructions, row.id).run();
  await saveJson(bucket, storedKey(row.id, 'propose'), {state: 'waiting', message: ''});
  return jsonResponse({state: 'waiting', message: '', helperRunning: cloud || (await helperRunning(bucket))}, 202);
}

async function remove(db: D1Database, bucket: VideoBucket, row: Row): Promise<Response> {
  if (row.status === 'uploading') {
    // An upload Cloudflare has already given up on cannot be aborted, and need not be.
    await bucket.resumeMultipartUpload(videoKey(row.id), row.upload_id).abort().catch(() => {});
  }
  await bucket.delete(videoKey(row.id));
  await bucket.delete(transcriptKey(row.id));
  for (const {n} of await versions(bucket, row)) await bucket.delete(versionKey(row.id, n));
  await bucket.delete(storedKey(row.id, 'videos'));
  await bucket.delete(`requests/${row.id}/render`);
  await bucket.delete(`requests/${row.id}/transcribe`);
  await bucket.delete(`requests/${row.id}/propose`);
  // Left by the screen check that videos once had.
  await bucket.delete(`requests/${row.id}/look`);
  await bucket.delete(storedKey(row.id, 'steps'));
  for (const name of stored) await bucket.delete(storedKey(row.id, name));
  await db.batch([
    db.prepare('DELETE FROM edit_request_parts WHERE request_id = ?').bind(row.id),
    db.prepare('DELETE FROM edit_requests WHERE id = ?').bind(row.id),
  ]);
  return jsonResponse({removed: true});
}
