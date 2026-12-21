var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// src/index.ts
function json(data, status = 200) {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" }
  });
}
__name(json, "json");
function getAllowedUsers(env) {
  return (env.ALLOWED_USERS || "").split(",").map((u) => u.trim().toLowerCase()).filter(Boolean);
}
__name(getAllowedUsers, "getAllowedUsers");
function resolveIdentity(request, env) {
  const allowed = getAllowedUsers(env);
  const cfEmail = request.headers.get("Cf-Access-Authenticated-User-Email");
  if (env.ENVIRONMENT !== "local") {
    const email2 = (cfEmail || "").trim().toLowerCase();
    return {
      email: email2,
      allowed: Boolean(email2) && allowed.includes(email2),
      mode: "cloudflare-access"
    };
  }
  const devHeader = request.headers.get("X-Dev-Access-Email");
  const email = (devHeader ?? cfEmail ?? env.DEFAULT_LOCAL_USER ?? "").trim().toLowerCase();
  return {
    email,
    allowed: Boolean(email) && allowed.includes(email),
    mode: "local-simulated"
  };
}
__name(resolveIdentity, "resolveIdentity");
function evaluateIntentInput(rawText) {
  const text = rawText.trim();
  const howPatterns = [
    { label: "UI implementation detail", regex: /\b(add a button|put a button|modal|dropdown|css|tailwind|react|div|navbar|sidebar|table column)\b/i },
    { label: "code/API instruction", regex: /\b(write a function|create an endpoint|change the sql|alter table|add a column|refactor|use regex|call fetch|json file|script)\b/i },
    { label: "step-by-step imperative", regex: /\b(first\s+.*then|step\s*1|loop through|parse the|save it to|store it in d1|store it in r2)\b/i },
    { label: "direct framework/tool directive", regex: /\b(use react|install|npm|cron job|setinterval|worker route)\b/i }
  ];
  const matchedSignals = howPatterns.filter((p) => p.regex.test(text)).map((p) => p.label);
  if (matchedSignals.length === 0) {
    return {
      classification: "what",
      matchedSignals: [],
      suggestedWhat: text,
      coachingMessage: null
    };
  }
  const cleaned = text.replace(/^(please\s+)?(add a button to|create an endpoint to|write a function to|change the sql to|update the code to)\s+/i, "").replace(/\b(in d1|in r2|using react|with a modal|via sql)\b/gi, "").replace(/\s{2,}/g, " ").trim();
  const suggestedWhat = cleaned.length > 8 ? `Ensure the system reliably achieves this outcome for the HITL: ${cleaned.charAt(0).toLowerCase()}${cleaned.slice(1).replace(/[.!?]+$/, "")}.` : `Ensure the system reliably achieves the underlying business outcome behind: "${text}".`;
  const coachingMessage = `I am trying to figure out the "What" from your request \u2014 it is reading a bit more like a "How-to" (${matchedSignals.join(", ")}). My best guess is that your intent ("What") is: "${suggestedWhat}" \u2014 is that correct? Getting this right will help me self-test better going forward.`;
  return {
    classification: "how-to",
    matchedSignals,
    suggestedWhat,
    coachingMessage
  };
}
__name(evaluateIntentInput, "evaluateIntentInput");
var src_default = {
  async fetch(request, env) {
    const url = new URL(request.url);
    const { pathname } = url;
    const method = request.method.toUpperCase();
    if (pathname === "/api/health" && method === "GET") {
      return json({
        ok: true,
        service: "saitl-hourly-logger-api",
        environment: env.ENVIRONMENT,
        timestamp: (/* @__PURE__ */ new Date()).toISOString()
      });
    }
    if (!pathname.startsWith("/api/")) {
      return json({ error: "Not found" }, 404);
    }
    const identity = resolveIdentity(request, env);
    if (pathname === "/api/me" && method === "GET") {
      if (!identity.allowed) {
        return json(
          {
            error: "Forbidden: user is not on the SAITL Companion App whitelist.",
            identity
          },
          403
        );
      }
      return json({ identity, allowed_users_in_local: env.ENVIRONMENT === "local" ? getAllowedUsers(env) : void 0 });
    }
    if (!identity.allowed) {
      return json(
        {
          error: "Forbidden: user is not on the SAITL Companion App whitelist.",
          email: identity.email || "(none)"
        },
        403
      );
    }
    try {
      if (pathname === "/api/records" && method === "GET") {
        const { results } = await env.SAITL_DB.prepare(
          "SELECT * FROM managed_records ORDER BY id DESC LIMIT 100"
        ).all();
        return json({ records: results });
      }
      if (pathname === "/api/records" && method === "POST") {
        const body = await request.json();
        const title = (body.title || "").trim();
        const payload = (body.payload || "").trim();
        if (!title || !payload) {
          return json({ error: "Both 'title' and 'payload' are required." }, 400);
        }
        const source = (body.source || "hitl").trim();
        const correlationKey = body.correlation_key ? String(body.correlation_key) : null;
        const insert = await env.SAITL_DB.prepare(
          `INSERT INTO managed_records (title, payload, source, correlation_key, created_by)
           VALUES (?, ?, ?, ?, ?) RETURNING *`
        ).bind(title, payload, source, correlationKey, identity.email).first();
        return json({ record: insert }, 201);
      }
      const recordMatch = pathname.match(/^\/api\/records\/(\d+)$/);
      if (recordMatch) {
        const id = Number(recordMatch[1]);
        if (method === "PATCH") {
          const body = await request.json();
          const existing = await env.SAITL_DB.prepare("SELECT * FROM managed_records WHERE id = ?").bind(id).first();
          if (!existing) return json({ error: "Record not found." }, 404);
          const updated = await env.SAITL_DB.prepare(
            `UPDATE managed_records
             SET title = ?, payload = ?, status = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
             WHERE id = ? RETURNING *`
          ).bind(
            body.title?.trim() || existing.title,
            body.payload?.trim() || existing.payload,
            body.status?.trim() || existing.status,
            id
          ).first();
          return json({ record: updated });
        }
        if (method === "DELETE") {
          const res = await env.SAITL_DB.prepare("DELETE FROM managed_records WHERE id = ?").bind(id).run();
          if (!res.meta.changes) return json({ error: "Record not found." }, 404);
          return json({ deleted: true, id });
        }
      }
      if (pathname === "/api/intent-coach/check" && method === "POST") {
        const body = await request.json();
        const text = (body.text || "").trim();
        if (!text) return json({ error: "'text' is required." }, 400);
        return json(evaluateIntentInput(text));
      }
      if (pathname === "/api/intent-inbox" && method === "GET") {
        const { results } = await env.SAITL_DB.prepare(
          "SELECT * FROM intent_inbox ORDER BY id DESC LIMIT 50"
        ).all();
        return json({ intents: results });
      }
      if (pathname === "/api/intent-inbox" && method === "POST") {
        const body = await request.json();
        const rawText = (body.raw_text || "").trim();
        if (!rawText) return json({ error: "'raw_text' is required." }, 400);
        const coach = evaluateIntentInput(rawText);
        if (coach.classification === "how-to" && !body.confirmed) {
          return json(
            {
              needs_confirmation: true,
              ...coach
            },
            200
          );
        }
        const confirmedWhat = (body.confirmed_what || coach.suggestedWhat || rawText).trim();
        const coached = coach.classification === "how-to" ? 1 : 0;
        const saved = await env.SAITL_DB.prepare(
          `INSERT INTO intent_inbox (raw_text, confirmed_what, coached, submitted_by)
           VALUES (?, ?, ?, ?) RETURNING *`
        ).bind(rawText, confirmedWhat, coached, identity.email).first();
        return json({ needs_confirmation: false, intent: saved }, 201);
      }
      const intentMatch = pathname.match(/^\/api\/intent-inbox\/(\d+)$/);
      if (intentMatch && method === "PATCH") {
        const id = Number(intentMatch[1]);
        const body = await request.json();
        const status = (body.status || "").trim();
        if (!["pending", "ingested", "rolled-back"].includes(status)) {
          return json({ error: "Invalid status." }, 400);
        }
        const updated = await env.SAITL_DB.prepare(
          "UPDATE intent_inbox SET status = ? WHERE id = ? RETURNING *"
        ).bind(status, id).first();
        if (!updated) return json({ error: "Intent entry not found." }, 404);
        return json({ intent: updated });
      }
      if (pathname === "/api/cycles" && method === "GET") {
        const { results } = await env.SAITL_DB.prepare(
          "SELECT * FROM cycle_runs ORDER BY id DESC LIMIT 30"
        ).all();
        return json({ cycles: results });
      }
      if (pathname === "/api/cycles" && method === "POST") {
        const body = await request.json();
        if (!body.correlation_key || !body.status || !body.summary) {
          return json({ error: "'correlation_key', 'status', and 'summary' are required." }, 400);
        }
        const saved = await env.SAITL_DB.prepare(
          `INSERT INTO cycle_runs
            (correlation_key, mode, status, summary, sub_agent_telemetry, missing_resource, git_commit)
           VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING *`
        ).bind(
          body.correlation_key,
          body.mode || "saitl-desktop",
          body.status,
          body.summary,
          body.sub_agent_telemetry ? JSON.stringify(body.sub_agent_telemetry) : null,
          body.missing_resource || null,
          body.git_commit || null
        ).first();
        return json({ cycle: saved }, 201);
      }
      const resolveMatch = pathname.match(/^\/api\/cycles\/(\d+)\/resolve$/);
      if (resolveMatch && method === "POST") {
        const id = Number(resolveMatch[1]);
        const updated = await env.SAITL_DB.prepare(
          "UPDATE cycle_runs SET resolved = 1 WHERE id = ? RETURNING *"
        ).bind(id).first();
        if (!updated) return json({ error: "Cycle not found." }, 404);
        return json({ cycle: updated });
      }
      return json({ error: `No route for ${method} ${pathname}` }, 404);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return json({ error: "Internal Worker error", details: message }, 500);
    }
  }
};

// ../../../../../../../.local/lib/node_modules/wrangler/templates/middleware/middleware-ensure-req-body-drained.ts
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

// ../../../../../../../.local/lib/node_modules/wrangler/templates/middleware/middleware-miniflare3-json-error.ts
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

// .wrangler/tmp/bundle-jhKjpJ/middleware-insertion-facade.js
var __INTERNAL_WRANGLER_MIDDLEWARE__ = [
  middleware_ensure_req_body_drained_default,
  middleware_miniflare3_json_error_default
];
var middleware_insertion_facade_default = src_default;

// ../../../../../../../.local/lib/node_modules/wrangler/templates/middleware/common.ts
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

// .wrangler/tmp/bundle-jhKjpJ/middleware-loader.entry.ts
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
  __INTERNAL_WRANGLER_MIDDLEWARE__,
  middleware_loader_entry_default as default
};
//# sourceMappingURL=index.js.map
