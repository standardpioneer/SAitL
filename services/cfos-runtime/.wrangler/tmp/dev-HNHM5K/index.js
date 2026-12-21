var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// src/outer-loop-do.ts
function json(data, status = 200) {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" }
  });
}
__name(json, "json");
function makeCorrelationKey() {
  const stamp = (/* @__PURE__ */ new Date()).toISOString().replace(/[:.]/g, "-");
  const bytes = new Uint8Array(2);
  crypto.getRandomValues(bytes);
  const suffix = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${stamp}_${suffix}`;
}
__name(makeCorrelationKey, "makeCorrelationKey");
var OuterLoopDO = class {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
  }
  ctx;
  env;
  static {
    __name(this, "OuterLoopDO");
  }
  initialized = false;
  ensureSchema() {
    if (this.initialized) return;
    this.ctx.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS control_lease (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        owner TEXT NOT NULL DEFAULT 'desktop',
        harness_version TEXT NOT NULL DEFAULT 'v0',
        harness_json TEXT NOT NULL DEFAULT '{}',
        git_commit TEXT NOT NULL DEFAULT 'unknown',
        git_branch TEXT NOT NULL DEFAULT 'unknown',
        managed_api_url TEXT NOT NULL,
        alarm_interval_sec INTEGER NOT NULL DEFAULT 15,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS cfos_cycles (
        correlation_key TEXT PRIMARY KEY,
        origin TEXT NOT NULL,
        mode TEXT NOT NULL,
        harness_version TEXT NOT NULL,
        status TEXT NOT NULL,
        summary TEXT NOT NULL,
        git_commit TEXT NOT NULL,
        git_branch TEXT NOT NULL DEFAULT 'unknown',
        pending_intents_detected INTEGER NOT NULL DEFAULT 0,
        sub_agent_telemetry_json TEXT,
        assertions_json TEXT,
        recorded_at TEXT NOT NULL,
        exported_to_desktop INTEGER NOT NULL DEFAULT 0
      );
    `);
    const existing = this.ctx.storage.sql.exec("SELECT COUNT(*) as c FROM control_lease WHERE id = 1").one();
    if (Number(existing.c) === 0) {
      this.ctx.storage.sql.exec(
        `INSERT INTO control_lease
          (id, owner, harness_version, harness_json, git_commit, git_branch, managed_api_url, alarm_interval_sec, updated_at)
         VALUES (1, 'desktop', 'v0', '{}', 'unknown', 'unknown', ?, 15, ?)`,
        this.env.DEFAULT_MANAGED_API_URL,
        (/* @__PURE__ */ new Date()).toISOString()
      );
    }
    this.initialized = true;
  }
  getLease() {
    return this.ctx.storage.sql.exec("SELECT * FROM control_lease WHERE id = 1").one();
  }
  async executeAutonomousCycle(trigger) {
    const lease = this.getLease();
    const correlationKey = makeCorrelationKey();
    const apiBase = lease.managed_api_url || this.env.DEFAULT_MANAGED_API_URL;
    const allowedEmail = this.env.DEFAULT_ALLOWED_USER;
    const deniedEmail = this.env.DEFAULT_DENIED_USER;
    const assertions = [];
    let pendingIntentsDetected = 0;
    try {
      const inboxRes = await fetch(`${apiBase}/api/intent-inbox`, {
        headers: { "X-Dev-Access-Email": allowedEmail }
      });
      if (inboxRes.ok) {
        const inboxData = await inboxRes.json();
        pendingIntentsDetected = (inboxData.intents || []).filter((i) => i.status === "pending").length;
      }
    } catch {
    }
    const allowedMe = await fetch(`${apiBase}/api/me`, { headers: { "X-Dev-Access-Email": allowedEmail } });
    const deniedMe = await fetch(`${apiBase}/api/me`, { headers: { "X-Dev-Access-Email": deniedEmail } });
    assertions.push({
      id: "INV-04",
      name: "whitelist_enforced",
      passed: allowedMe.status === 200 && deniedMe.status === 403,
      detail: `allowed=${allowedMe.status}, unauthorized=${deniedMe.status}`
    });
    const subAgentId = this.env.SUB_AGENT_DO.idFromName("hello-worker");
    const subAgentStub = this.env.SUB_AGENT_DO.get(subAgentId);
    const subRes = await subAgentStub.fetch("https://sub-agent.internal/run", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        correlationKey,
        apiBaseUrl: apiBase,
        accessEmail: allowedEmail,
        gitCommit: lease.git_commit,
        instanceName: this.env.INSTANCE_NAME || "SAITL Hello World"
      })
    });
    if (!subRes.ok) {
      throw new Error(`SubAgentDO failed (${subRes.status}): ${await subRes.text()}`);
    }
    const subAgentTelemetry = await subRes.json();
    assertions.push({
      id: "HW-01",
      name: "sub_agent_telemetry_returned",
      passed: subAgentTelemetry.status === "ok" && subAgentTelemetry.correlation_key === correlationKey && Number.isInteger(subAgentTelemetry.private_do_cycle_id),
      detail: `private_do_cycle_id=${subAgentTelemetry.private_do_cycle_id}, host=${subAgentTelemetry.runtime_host}`
    });
    const recordsRes = await fetch(`${apiBase}/api/records`, {
      headers: { "X-Dev-Access-Email": allowedEmail }
    });
    const { records } = await recordsRes.json();
    const found = records.find((r) => r.correlation_key === correlationKey);
    assertions.push({
      id: "INV-03",
      name: "managed_record_persisted_in_d1",
      passed: Boolean(found),
      detail: found ? `record_id=${found.id}` : "not found in D1"
    });
    const coachRes = await fetch(`${apiBase}/api/intent-coach/check`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "X-Dev-Access-Email": allowedEmail
      },
      body: JSON.stringify({ text: "Add a button to change the SQL query in D1" })
    });
    const coachData = await coachRes.json();
    assertions.push({
      id: "HW-02",
      name: "intent_coach_detects_how_to",
      passed: coachData.classification === "how-to",
      detail: `classification=${coachData.classification}`
    });
    const allPassed = assertions.every((a) => a.passed);
    const status = allPassed ? "passed" : "failed";
    const intentNotice = pendingIntentsDetected > 0 ? ` [${pendingIntentsDetected} pending HITL intent(s) waiting for Desktop pull]` : "";
    const summary = allPassed ? `Autonomous CFOS DO cycle (${trigger}) passed (${assertions.length}/${assertions.length} assertions). SubAgentDO record #${subAgentTelemetry.managed_record_id} written to D1.${intentNotice}` : `Autonomous CFOS DO cycle (${trigger}) FAILED (${assertions.filter((a) => a.passed).length}/${assertions.length}) \u2014 rollback anchor ${lease.git_commit}.${intentNotice}`;
    const recordedAt = (/* @__PURE__ */ new Date()).toISOString();
    this.ctx.storage.sql.exec(
      `INSERT INTO cfos_cycles
        (correlation_key, origin, mode, harness_version, status, summary, git_commit, git_branch,
         pending_intents_detected, sub_agent_telemetry_json, assertions_json, recorded_at, exported_to_desktop)
       VALUES (?, 'cfos', 'saitl-cfos', ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
      correlationKey,
      lease.harness_version,
      status,
      summary,
      lease.git_commit,
      lease.git_branch,
      pendingIntentsDetected,
      JSON.stringify(subAgentTelemetry),
      JSON.stringify(assertions),
      recordedAt
    );
    await fetch(`${apiBase}/api/cycles`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "X-Dev-Access-Email": allowedEmail
      },
      body: JSON.stringify({
        correlation_key: correlationKey,
        mode: "saitl-cfos",
        status,
        summary,
        sub_agent_telemetry: subAgentTelemetry,
        git_commit: lease.git_commit
      })
    });
    return {
      correlation_key: correlationKey,
      origin: "cfos",
      mode: "saitl-cfos",
      harness_version: lease.harness_version,
      golden_suite: null,
      status,
      summary,
      pending_intents_detected: pendingIntentsDetected,
      rollback_anchor: {
        commit: lease.git_commit,
        branch: lease.git_branch,
        dirty: false
      },
      sub_agent_telemetry: subAgentTelemetry,
      assertions,
      recorded_at: recordedAt
    };
  }
  /**
   * Real Cloudflare Durable Object Alarm handler.
   * Fires autonomously on schedule ONLY while Control Lease `owner === 'cfos'`.
   */
  async alarm() {
    this.ensureSchema();
    const lease = this.getLease();
    if (lease.owner !== "cfos") {
      return;
    }
    try {
      await this.executeAutonomousCycle("alarm");
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const correlationKey = makeCorrelationKey();
      this.ctx.storage.sql.exec(
        `INSERT INTO cfos_cycles
          (correlation_key, origin, mode, harness_version, status, summary, git_commit, git_branch,
           pending_intents_detected, sub_agent_telemetry_json, assertions_json, recorded_at, exported_to_desktop)
         VALUES (?, 'cfos', 'saitl-cfos', ?, 'failed', ?, ?, ?, 0, NULL, '[]', ?, 0)`,
        correlationKey,
        lease.harness_version,
        `CFOS DO alarm cycle error: ${msg}`,
        lease.git_commit,
        lease.git_branch,
        (/* @__PURE__ */ new Date()).toISOString()
      );
    }
    const refreshed = this.getLease();
    if (refreshed.owner === "cfos" && refreshed.alarm_interval_sec > 0) {
      await this.ctx.storage.setAlarm(Date.now() + refreshed.alarm_interval_sec * 1e3);
    }
  }
  async fetch(request) {
    this.ensureSchema();
    const url = new URL(request.url);
    const method = request.method.toUpperCase();
    if (url.pathname === "/status" && method === "GET") {
      const lease = this.getLease();
      const nextAlarm = await this.ctx.storage.getAlarm();
      const stats = this.ctx.storage.sql.exec(
        `SELECT
             COUNT(*) as total,
             SUM(CASE WHEN origin = 'desktop' THEN 1 ELSE 0 END) as from_desktop,
             SUM(CASE WHEN origin = 'cfos' THEN 1 ELSE 0 END) as from_cfos,
             SUM(CASE WHEN origin = 'cfos' AND exported_to_desktop = 0 THEN 1 ELSE 0 END) as unexported_cfos
           FROM cfos_cycles`
      ).one();
      const subAgentStub = this.env.SUB_AGENT_DO.get(this.env.SUB_AGENT_DO.idFromName("hello-worker"));
      const subStatsRes = await subAgentStub.fetch("https://sub-agent.internal/stats");
      const subStats = subStatsRes.ok ? await subStatsRes.json() : null;
      return json({
        lease: {
          owner: lease.owner,
          harness_version: lease.harness_version,
          git_commit: lease.git_commit,
          git_branch: lease.git_branch,
          managed_api_url: lease.managed_api_url,
          alarm_interval_sec: lease.alarm_interval_sec,
          next_alarm: nextAlarm ? new Date(nextAlarm).toISOString() : null,
          updated_at: lease.updated_at
        },
        do_cycle_counts: {
          total: Number(stats.total || 0),
          from_desktop: Number(stats.from_desktop || 0),
          from_cfos: Number(stats.from_cfos || 0),
          unexported_cfos: Number(stats.unexported_cfos || 0)
        },
        sub_agent_do: subStats
      });
    }
    if (url.pathname === "/handoff/import" && method === "POST") {
      const body = await request.json();
      const harness = body.harness || {};
      const harnessVersion = String(harness.version || "v0");
      const gitCommit = body.git_commit || "unknown";
      const gitBranch = body.git_branch || "unknown";
      const managedApiUrl = body.managed_api_url || this.env.DEFAULT_MANAGED_API_URL;
      const alarmIntervalSec = typeof body.alarm_interval_sec === "number" ? body.alarm_interval_sec : 15;
      const now = (/* @__PURE__ */ new Date()).toISOString();
      let importedCount = 0;
      for (const cyc of body.desktop_cycles || []) {
        if (!cyc.correlation_key) continue;
        const exists = this.ctx.storage.sql.exec("SELECT COUNT(*) as c FROM cfos_cycles WHERE correlation_key = ?", cyc.correlation_key).one();
        if (Number(exists.c) === 0) {
          this.ctx.storage.sql.exec(
            `INSERT INTO cfos_cycles
              (correlation_key, origin, mode, harness_version, status, summary, git_commit, git_branch,
               pending_intents_detected, sub_agent_telemetry_json, assertions_json, recorded_at, exported_to_desktop)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
            cyc.correlation_key,
            cyc.origin || "desktop",
            cyc.mode || "saitl-desktop",
            cyc.harness_version || harnessVersion,
            cyc.status || "passed",
            cyc.summary || "",
            cyc.rollback_anchor?.commit || gitCommit,
            cyc.rollback_anchor?.branch || gitBranch,
            Number(cyc.pending_intents_detected || 0),
            cyc.sub_agent_telemetry ? JSON.stringify(cyc.sub_agent_telemetry) : null,
            cyc.assertions ? JSON.stringify(cyc.assertions) : "[]",
            cyc.recorded_at || now
          );
          importedCount++;
        }
      }
      this.ctx.storage.sql.exec(
        `UPDATE control_lease
         SET owner = 'cfos',
             harness_version = ?,
             harness_json = ?,
             git_commit = ?,
             git_branch = ?,
             managed_api_url = ?,
             alarm_interval_sec = ?,
             updated_at = ?
         WHERE id = 1`,
        harnessVersion,
        JSON.stringify(harness),
        gitCommit,
        gitBranch,
        managedApiUrl,
        alarmIntervalSec,
        now
      );
      let nextAlarmIso = null;
      if (alarmIntervalSec > 0) {
        const nextTs = Date.now() + alarmIntervalSec * 1e3;
        await this.ctx.storage.setAlarm(nextTs);
        nextAlarmIso = new Date(nextTs).toISOString();
      } else {
        await this.ctx.storage.deleteAlarm();
      }
      const totalRow = this.ctx.storage.sql.exec("SELECT COUNT(*) as total FROM cfos_cycles").one();
      return json({
        ok: true,
        owner: "cfos",
        harness_version: harnessVersion,
        git_commit: gitCommit,
        imported_desktop_cycles: importedCount,
        total_cycles_in_do: Number(totalRow.total || 0),
        alarm_interval_sec: alarmIntervalSec,
        next_alarm: nextAlarmIso
      });
    }
    if (url.pathname === "/handoff/export" && method === "POST") {
      await this.ctx.storage.deleteAlarm();
      const now = (/* @__PURE__ */ new Date()).toISOString();
      this.ctx.storage.sql.exec(
        "UPDATE control_lease SET owner = 'desktop', updated_at = ? WHERE id = 1",
        now
      );
      const rows = this.ctx.storage.sql.exec("SELECT * FROM cfos_cycles ORDER BY recorded_at ASC").toArray();
      const newCfosCycles = [];
      const allCycles = rows.map((row) => {
        const env = {
          correlation_key: String(row.correlation_key),
          origin: row.origin || "cfos",
          mode: row.mode || "saitl-cfos",
          harness_version: String(row.harness_version),
          golden_suite: null,
          status: String(row.status),
          summary: String(row.summary),
          pending_intents_detected: Number(row.pending_intents_detected || 0),
          rollback_anchor: {
            commit: String(row.git_commit || "unknown"),
            branch: String(row.git_branch || "unknown"),
            dirty: false
          },
          sub_agent_telemetry: row.sub_agent_telemetry_json ? JSON.parse(String(row.sub_agent_telemetry_json)) : null,
          assertions: row.assertions_json ? JSON.parse(String(row.assertions_json)) : [],
          recorded_at: String(row.recorded_at)
        };
        if (row.origin === "cfos" && Number(row.exported_to_desktop) === 0) {
          newCfosCycles.push(env);
        }
        return env;
      });
      this.ctx.storage.sql.exec(
        "UPDATE cfos_cycles SET exported_to_desktop = 1 WHERE origin = 'cfos' AND exported_to_desktop = 0"
      );
      const lease = this.getLease();
      return json({
        ok: true,
        owner: "desktop",
        exported_at: now,
        harness_version: lease.harness_version,
        git_commit: lease.git_commit,
        new_cfos_cycles_count: newCfosCycles.length,
        new_cfos_cycles: newCfosCycles,
        total_cycles_in_do: allCycles.length
      });
    }
    if (url.pathname === "/trigger" && method === "POST") {
      const lease = this.getLease();
      const body = await request.json().catch(() => ({}));
      if (lease.owner !== "cfos" && !body.force) {
        return json(
          {
            error: "Control Lease is currently owned by 'desktop'. Run `pnpm handoff:to-cfos` first.",
            owner: lease.owner
          },
          409
        );
      }
      const cycle = await this.executeAutonomousCycle("manual");
      return json({ ok: true, cycle });
    }
    return json({ error: `Not found in OuterLoopDO: ${method} ${url.pathname}` }, 404);
  }
};

// ../../sub-agents/hello-worker/core.mjs
async function executeHelloWorkerCore({
  correlationKey,
  apiBaseUrl,
  accessEmail = "pete@datafundamentals.io",
  runtimeMode = "headless-desktop-dry-run",
  sourceLabel = "sub-agent:hello-worker",
  instanceName = "SAITL Hello World"
}) {
  const startedAt = Date.now();
  const recordedAt = (/* @__PURE__ */ new Date()).toISOString();
  const response = await fetch(`${apiBaseUrl}/api/records`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "X-Dev-Access-Email": accessEmail
    },
    body: JSON.stringify({
      title: `${instanceName} Heartbeat (${correlationKey})`,
      payload: JSON.stringify({
        message: `${instanceName} operational (runtime: ${runtimeMode}).`,
        sub_agent: "hello-worker",
        runtime_mode: runtimeMode,
        recorded_at: recordedAt
      }),
      source: sourceLabel,
      correlation_key: correlationKey
    })
  });
  if (!response.ok) {
    const errBody = await response.text();
    throw new Error(`Managed Services write failed (${response.status}): ${errBody}`);
  }
  const { record } = await response.json();
  const durationMs = Date.now() - startedAt;
  return {
    sub_agent: "hello-worker",
    correlation_key: correlationKey,
    status: "ok",
    managed_record_id: record.id,
    duration_ms: durationMs,
    recorded_at: recordedAt,
    runtime_mode: runtimeMode
  };
}
__name(executeHelloWorkerCore, "executeHelloWorkerCore");

// src/sub-agent-do.ts
function json2(data, status = 200) {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" }
  });
}
__name(json2, "json");
var SubAgentDO = class {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
  }
  ctx;
  env;
  static {
    __name(this, "SubAgentDO");
  }
  initialized = false;
  ensureSchema() {
    if (this.initialized) return;
    this.ctx.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS private_cycles (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        correlation_key TEXT NOT NULL,
        status TEXT NOT NULL,
        managed_record_id INTEGER,
        git_commit TEXT,
        duration_ms INTEGER NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS git_commits (
        commit_hash TEXT PRIMARY KEY,
        recorded_at TEXT NOT NULL
      );
    `);
    this.initialized = true;
  }
  async fetch(request) {
    this.ensureSchema();
    const url = new URL(request.url);
    if (url.pathname === "/stats" && request.method === "GET") {
      const countRow = this.ctx.storage.sql.exec("SELECT COUNT(*) as total FROM private_cycles").one();
      const recent = this.ctx.storage.sql.exec("SELECT * FROM private_cycles ORDER BY id DESC LIMIT 5").toArray();
      return json2({
        sub_agent: "hello-worker",
        runtime_host: "saitl-cfos-do",
        private_cycle_count: Number(countRow.total || 0),
        recent_private_cycles: recent
      });
    }
    if (url.pathname === "/run" && request.method === "POST") {
      const body = await request.json();
      const apiBaseUrl = body.apiBaseUrl || this.env.DEFAULT_MANAGED_API_URL;
      const accessEmail = body.accessEmail || this.env.DEFAULT_ALLOWED_USER;
      const gitCommit = body.gitCommit || "unknown";
      const instanceName = body.instanceName || this.env.INSTANCE_NAME || "SAITL Hello World";
      const core = await executeHelloWorkerCore({
        correlationKey: body.correlationKey,
        apiBaseUrl,
        accessEmail,
        runtimeMode: "headless-cfos-do",
        sourceLabel: "sub-agent:hello-worker:cfos-do",
        instanceName
      });
      this.ctx.storage.sql.exec(
        "INSERT OR IGNORE INTO git_commits (commit_hash, recorded_at) VALUES (?, ?)",
        gitCommit,
        core.recorded_at
      );
      this.ctx.storage.sql.exec(
        `INSERT INTO private_cycles (correlation_key, status, managed_record_id, git_commit, duration_ms, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        body.correlationKey,
        core.status,
        core.managed_record_id,
        gitCommit,
        core.duration_ms,
        core.recorded_at
      );
      const idRow = this.ctx.storage.sql.exec("SELECT last_insert_rowid() as id").one();
      return json2({
        ...core,
        runtime_host: "saitl-cfos-do",
        private_do_db: "cfos:SubAgentDO:sqlite",
        private_do_cycle_id: Number(idRow.id),
        git_commit: gitCommit
      });
    }
    return json2({ error: "Not found in SubAgentDO" }, 404);
  }
};

// src/index.ts
function json3(data, status = 200) {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" }
  });
}
__name(json3, "json");
var src_default = {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/cfos/health" && request.method === "GET") {
      return json3({
        ok: true,
        service: "saitl-cfos-runtime",
        environment: env.ENVIRONMENT,
        timestamp: (/* @__PURE__ */ new Date()).toISOString()
      });
    }
    if (url.pathname.startsWith("/cfos/")) {
      const instanceKey = url.searchParams.get("instance") || "default";
      const doId = env.OUTER_LOOP_DO.idFromName(instanceKey);
      const stub = env.OUTER_LOOP_DO.get(doId);
      const forwardUrl = new URL(request.url);
      forwardUrl.pathname = url.pathname.replace(/^\/cfos/, "") || "/";
      return stub.fetch(new Request(forwardUrl.toString(), request));
    }
    return json3(
      {
        service: "saitl-cfos-runtime",
        endpoints: [
          "GET /cfos/health",
          "GET /cfos/status",
          "POST /cfos/handoff/import",
          "POST /cfos/handoff/export",
          "POST /cfos/trigger"
        ]
      },
      200
    );
  }
};

// ../../../../../.local/lib/node_modules/wrangler/templates/middleware/middleware-ensure-req-body-drained.ts
var drainBody = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } finally {
    try {
      if (request.body !== null && !request.bodyUsed) {
        const reader = request.body.getReader();
        while (!(await reader.read()).done) {
        }
      }
    } catch (e) {
      console.error("Failed to drain the unused request body.", e);
    }
  }
}, "drainBody");
var middleware_ensure_req_body_drained_default = drainBody;

// ../../../../../.local/lib/node_modules/wrangler/templates/middleware/middleware-miniflare3-json-error.ts
function reduceError(e) {
  return {
    name: e?.name,
    message: e?.message ?? String(e),
    stack: e?.stack,
    cause: e?.cause === void 0 ? void 0 : reduceError(e.cause)
  };
}
__name(reduceError, "reduceError");
var jsonError = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } catch (e) {
    const error = reduceError(e);
    const body = JSON.stringify(error);
    const headers = {
      "Content-Type": "application/json",
      "MF-Experimental-Error-Stack": "true"
    };
    const encoded = encodeURIComponent(body);
    if (encoded.length <= 8192) {
      headers["MF-Experimental-Error-Stack-Payload"] = encoded;
    }
    return new Response(body, { status: 500, headers });
  }
}, "jsonError");
var middleware_miniflare3_json_error_default = jsonError;

// .wrangler/tmp/bundle-qDIATK/middleware-insertion-facade.js
var __INTERNAL_WRANGLER_MIDDLEWARE__ = [
  middleware_ensure_req_body_drained_default,
  middleware_miniflare3_json_error_default
];
var middleware_insertion_facade_default = src_default;

// ../../../../../.local/lib/node_modules/wrangler/templates/middleware/common.ts
var __facade_middleware__ = [];
function __facade_register__(...args) {
  __facade_middleware__.push(...args.flat());
}
__name(__facade_register__, "__facade_register__");
function __facade_invokeChain__(request, env, ctx, dispatch, middlewareChain) {
  const [head, ...tail] = middlewareChain;
  const middlewareCtx = {
    dispatch,
    next(newRequest, newEnv) {
      return __facade_invokeChain__(newRequest, newEnv, ctx, dispatch, tail);
    }
  };
  return head(request, env, ctx, middlewareCtx);
}
__name(__facade_invokeChain__, "__facade_invokeChain__");
function __facade_invoke__(request, env, ctx, dispatch, finalMiddleware) {
  return __facade_invokeChain__(request, env, ctx, dispatch, [
    ...__facade_middleware__,
    finalMiddleware
  ]);
}
__name(__facade_invoke__, "__facade_invoke__");

// .wrangler/tmp/bundle-qDIATK/middleware-loader.entry.ts
var __Facade_ScheduledController__ = class ___Facade_ScheduledController__ {
  constructor(scheduledTime, cron, noRetry) {
    this.scheduledTime = scheduledTime;
    this.cron = cron;
    this.#noRetry = noRetry;
  }
  scheduledTime;
  cron;
  static {
    __name(this, "__Facade_ScheduledController__");
  }
  #noRetry;
  noRetry() {
    if (!(this instanceof ___Facade_ScheduledController__)) {
      throw new TypeError("Illegal invocation");
    }
    this.#noRetry();
  }
};
function wrapExportedHandler(worker) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return worker;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  const fetchDispatcher = /* @__PURE__ */ __name(function(request, env, ctx) {
    if (worker.fetch === void 0) {
      throw new Error("Handler does not export a fetch() function.");
    }
    return worker.fetch(request, env, ctx);
  }, "fetchDispatcher");
  return {
    ...worker,
    fetch(request, env, ctx) {
      const dispatcher = /* @__PURE__ */ __name(function(type, init) {
        if (type === "scheduled" && worker.scheduled !== void 0) {
          const controller = new __Facade_ScheduledController__(
            Date.now(),
            init.cron ?? "",
            () => {
            }
          );
          return worker.scheduled(controller, env, ctx);
        }
      }, "dispatcher");
      return __facade_invoke__(request, env, ctx, dispatcher, fetchDispatcher);
    }
  };
}
__name(wrapExportedHandler, "wrapExportedHandler");
function wrapWorkerEntrypoint(klass) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return klass;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  return class extends klass {
    #fetchDispatcher = /* @__PURE__ */ __name((request, env, ctx) => {
      this.env = env;
      this.ctx = ctx;
      if (super.fetch === void 0) {
        throw new Error("Entrypoint class does not define a fetch() function.");
      }
      return super.fetch(request);
    }, "#fetchDispatcher");
    #dispatcher = /* @__PURE__ */ __name((type, init) => {
      if (type === "scheduled" && super.scheduled !== void 0) {
        const controller = new __Facade_ScheduledController__(
          Date.now(),
          init.cron ?? "",
          () => {
          }
        );
        return super.scheduled(controller);
      }
    }, "#dispatcher");
    fetch(request) {
      return __facade_invoke__(
        request,
        this.env,
        this.ctx,
        this.#dispatcher,
        this.#fetchDispatcher
      );
    }
  };
}
__name(wrapWorkerEntrypoint, "wrapWorkerEntrypoint");
var WRAPPED_ENTRY;
if (typeof middleware_insertion_facade_default === "object") {
  WRAPPED_ENTRY = wrapExportedHandler(middleware_insertion_facade_default);
} else if (typeof middleware_insertion_facade_default === "function") {
  WRAPPED_ENTRY = wrapWorkerEntrypoint(middleware_insertion_facade_default);
}
var middleware_loader_entry_default = WRAPPED_ENTRY;
export {
  OuterLoopDO,
  SubAgentDO,
  __INTERNAL_WRANGLER_MIDDLEWARE__,
  middleware_loader_entry_default as default
};
//# sourceMappingURL=index.js.map
