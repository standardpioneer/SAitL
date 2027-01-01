/** A pretend Zoom, the real tables in SQLite and a pretend bucket, to import against. */
import {vi} from 'vitest';
import {runZoomCheck, type ZoomEnv} from '../src/zoom';
import type {VideoBucket} from '../src/requests';

declare const process: {getBuiltinModule(id: string): any};
const {DatabaseSync} = process.getBuiltinModule('node:sqlite');
const {readFileSync} = process.getBuiltinModule('node:fs');

function database() {
  const sqlite = new DatabaseSync(':memory:');
  for (const file of ['0005_requests.sql', '0006_instructions.sql', '0007_zoom.sql']) {
    sqlite.exec(readFileSync(new URL(`../migrations/${file}`, import.meta.url), 'utf8'));
  }
  const statement = (sql: string, values: unknown[] = []): any => ({
    bind: (...bound: unknown[]) => statement(sql, bound),
    first: async () => sqlite.prepare(sql).get(...values) ?? null,
    all: async () => ({results: sqlite.prepare(sql).all(...values)}),
    run: async () => sqlite.prepare(sql).run(...values),
  });
  return {
    sqlite,
    prepare: (sql: string) => statement(sql),
    batch: async (statements: any[]) => Promise.all(statements.map((entry) => entry.run())),
  };
}

export const file = (id: string, type: string, start: string, body: string, view?: string) =>
  ({id, file_type: type, recording_type: view, recording_start: start, body, file_size: body.length, status: 'completed'});

export const meeting = (uuid: string, files: ReturnType<typeof file>[]) =>
  ({uuid, topic: 'Deploying a page', start_time: '2026-12-30T15:00:00Z', recording_files: files});

export function standIn() {
  const db = database();
  const objects = new Map<string, Uint8Array>();
  const bucket = {
    get: async (key: string) => objects.has(key)
      ? {text: async () => new TextDecoder().decode(objects.get(key))} : null,
    put: async (key: string, value: ArrayBuffer) => void objects.set(key, new Uint8Array(value)),
    delete: async (key: string) => void objects.delete(key),
    createMultipartUpload: async (key: string) => {
      const parts: Uint8Array[] = [];
      return {
        uploadPart: async (partNumber: number, value: ArrayBuffer) => {
          parts[partNumber - 1] = new Uint8Array(value);
          return {partNumber, etag: 'e'};
        },
        complete: async () => {
          const all = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
          parts.reduce((at, part) => (all.set(part, at), at + part.length), 0);
          objects.set(key, all);
          return {size: all.length};
        },
        abort: async () => {},
      };
    },
  } as unknown as VideoBucket & {put(key: string, value: ArrayBuffer): Promise<void>};

  const zoom = {meetings: [] as ReturnType<typeof meeting>[], deleted: [] as string[], short: ''};
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const at = new URL(url);
    if (at.pathname === '/oauth/token') return Response.json({access_token: 't'});
    if ((init?.headers as Record<string, string>)?.authorization !== 'Bearer t') return new Response('no', {status: 401});
    if (init?.method === 'DELETE') {
      zoom.deleted.push(`${at.pathname}${at.search}`);
      return new Response(null, {status: 204});
    }
    if (at.pathname.startsWith('/v2/users/')) {
      return Response.json({meetings: zoom.meetings.map((entry) => ({...entry, recording_files:
        entry.recording_files.map(({body, ...rest}) => ({...rest, download_url: `https://zoom.us/rec/${rest.id}`}))}))});
    }
    const id = at.pathname.split('/').pop();
    const found = zoom.meetings.flatMap((entry) => entry.recording_files).find((entry) => entry.id === id)!;
    return new Response(zoom.short === id ? found.body.slice(0, -1) : found.body);
  });

  const env: ZoomEnv = {DB: db as never, ZOOM_ACCOUNT_ID: 'a', ZOOM_CLIENT_ID: 'b', ZOOM_CLIENT_SECRET: 'c',
    ALLOWED_USERS: 'owner@example.com'};
  return {
    env, bucket, objects, zoom, db,
    /** A whole check, however many pieces it takes. */
    check: async () => { while (await runZoomCheck(env, bucket)); },
    videos: () => db.sqlite.prepare('SELECT * FROM edit_requests ORDER BY topic').all() as any[],
    text: (key: string) => new TextDecoder().decode(objects.get(key)),
  };
}
