/**
 * Copies one instance's D1 rows, R2 objects and KV keys into another's, and compares the two.
 * copy-instance.ts runs it on this computer with `wrangler dev`, and it is never deployed.
 * The SOURCE_ bindings are only read.
 */

/** Tables that D1 and Wrangler keep for themselves. */
const internal = /^(sqlite_|_cf_|d1_)/;
/** Written by a migration or raised by the smoke test, so a new instance may already have rows. */
const seeded = new Set(['intent_collection']);

const quote = (name) => `"${name.replaceAll('"', '""')}"`;

async function sha256(value) {
  const bytes = typeof value === 'string' ? new TextEncoder().encode(value) : value;
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function tableNames(db) {
  const {results} = await db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all();
  return results.map((row) => row.name).filter((name) => !internal.test(name)).sort();
}

async function rowsOf(db, table) {
  return (await db.prepare(`SELECT * FROM ${quote(table)}`).all()).results;
}

/** Entry name to fingerprint. A row's name is its content, so that order does not matter. */
async function readTable(db, table) {
  const rows = await rowsOf(db, table);
  const entries = rows.map((row) => JSON.stringify(Object.entries(row).sort(([a], [b]) => (a < b ? -1 : 1))));
  return Object.fromEntries(entries.map((entry) => [entry, '']));
}

async function listObjects(bucket) {
  const keys = [];
  let cursor;
  do {
    const page = await bucket.list({cursor});
    keys.push(...page.objects.map((object) => object.key));
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return keys;
}

async function listKeys(kv) {
  const keys = [];
  let cursor;
  do {
    const page = await kv.list({cursor});
    keys.push(...page.keys);
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return keys;
}

async function readBucket(bucket) {
  const entries = {};
  for (const key of await listObjects(bucket)) {
    const object = await bucket.get(key);
    entries[key] = await sha256(await object.arrayBuffer()) +
      JSON.stringify([object.httpMetadata ?? {}, object.customMetadata ?? {}]);
  }
  return entries;
}

async function readNamespace(kv) {
  const entries = {};
  for (const {name, metadata, expiration} of await listKeys(kv)) {
    const value = await kv.get(name, 'arrayBuffer');
    // A key can be listed for a moment after it is gone.
    if (value !== null) entries[name] = await sha256(value) + JSON.stringify([metadata ?? null, expiration ?? null]);
  }
  return entries;
}

/** Every part of both instances, as {name, source, target}. */
async function readBoth(env) {
  const sourceTables = await tableNames(env.SOURCE_DB);
  const targetTables = await tableNames(env.TARGET_DB);
  const missing = sourceTables.filter((table) => !targetTables.includes(table));
  if (missing.length) throw new Error(`The target database has no table ${missing.join(', ')}`);
  const parts = [];
  for (const table of sourceTables) {
    parts.push({
      name: `D1 ${table}`,
      table,
      source: await readTable(env.SOURCE_DB, table),
      target: await readTable(env.TARGET_DB, table),
    });
  }
  parts.push({name: 'R2 objects', source: await readBucket(env.SOURCE_BUCKET), target: await readBucket(env.TARGET_BUCKET)});
  parts.push({name: 'KV keys', source: await readNamespace(env.SOURCE_KV), target: await readNamespace(env.TARGET_KV)});
  return parts;
}

const same = (a, b) => Object.keys(a).length === Object.keys(b).length &&
  Object.entries(a).every(([key, value]) => b[key] === value);

const summarise = (parts) => parts.map(({name, source, target}) => ({
  name,
  source: Object.keys(source).length,
  target: Object.keys(target).length,
  same: same(source, target),
}));

/** Refuses when the target holds anything the source does not, so a copy never overwrites work. */
function assertSafe(parts) {
  const own = parts.filter(({table, source, target}) => !seeded.has(table) &&
    Object.entries(target).some(([key, value]) => source[key] !== value));
  if (own.length) {
    throw new Error(`The target already has its own data in ${own.map(({name}) => name).join(', ')}. ` +
      'Nothing was copied.');
  }
}

async function copyTable(env, table) {
  const rows = await rowsOf(env.SOURCE_DB, table);
  if (!rows.length) return;
  // One batch is one transaction, and bound values are not held to the SQL statement limit.
  await env.TARGET_DB.batch(rows.map((row) => {
    const columns = Object.keys(row);
    return env.TARGET_DB.prepare(`INSERT OR REPLACE INTO ${quote(table)} (${columns.map(quote).join(', ')}) ` +
      `VALUES (${columns.map(() => '?').join(', ')})`).bind(...Object.values(row));
  }));
}

async function copy(env) {
  assertSafe(await readBoth(env));
  for (const table of await tableNames(env.SOURCE_DB)) await copyTable(env, table);
  for (const key of await listObjects(env.SOURCE_BUCKET)) {
    const object = await env.SOURCE_BUCKET.get(key);
    await env.TARGET_BUCKET.put(key, object.body, {
      httpMetadata: object.httpMetadata,
      customMetadata: object.customMetadata,
    });
  }
  for (const {name, metadata, expiration} of await listKeys(env.SOURCE_KV)) {
    const value = await env.SOURCE_KV.get(name, 'arrayBuffer');
    if (value !== null) await env.TARGET_KV.put(name, value, {metadata, expiration});
  }
}

export default {
  async fetch(request, env) {
    const {pathname} = new URL(request.url);
    try {
      if (pathname === '/copy' && request.method === 'POST') await copy(env);
      else if (pathname !== '/compare') return new Response('Not found', {status: 404});
      return Response.json({parts: summarise(await readBoth(env))});
    } catch (error) {
      return Response.json({error: error.message}, {status: 500});
    }
  },
};
