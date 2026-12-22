This document is largely void, it's ideas migrated elsewhere. 

Revisit this document primarily for these:

- the video-pipeline example. It’s a concrete multi-agent use case that could help test the new skills.
- Other details—such as retry budgets and partial-result policies (since evolved to a find-a-way invariant still in the early stages)

---

# SAitL Skill Seed Specification

> **Temporary refactoring notice:** This is a historical design reference, not the current architecture. Its "Settled" labels and implementation prescriptions require re-evaluation. For current component boundaries, use [SAitL Architecture](.agents/rules/saitl_architecture.md#current-component-boundaries).
>
> **Document Purpose:** Source specification for **SAitL (Supervising Agent in the Loop)**, structured for downstream decomposition into modular `SKILL.md` files across the three-tier SAitL skill stack.
>
> **Status Legend:**
> - `[Settled]` — Agreed architectural contract ready for immediate skill authoring.
> - `[Draft — Needs Definition]` — Core concept in active design; working definition provided for refinement before locking.
> - `[Deferred — Iterative Discovery]` — Intentionally left open for empirical iteration or future phases; downstream skills must treat as pluggable/configurable rather than hardcoding assumptions.

---

## 1. Executive Framing & Core Principles `[Settled]`

**SAitL (Supervising Agent in the Loop)** is a reusable, intent-driven template and skill system for building, testing, operating, and evolving multi-agent business workflows without collapsing under prompt bloat, state drift, or cross-agent coupling.

### Core Inversion: Test by Intent ("What", Not "How")
- Humans specify **Intent** (declarative *what* outcomes, priorities, and acceptance examples), not imperative implementation steps (*how*).
- Direct out-of-band edits to execution agents or their outputs are prohibited. Submit all behavioral changes to the **Supervising Agent** (via **SAitL Desktop** or the **SAitL Companion App**) so updates ripple consistently across sub-agents, tests, and UI.
- SAitL continuously tests the system against **all active intents** across every iteration so new capabilities never silently regress previously satisfied intents.

### Three-Tier Skill Architecture
SAitL specifications are intentionally layered so universal mechanics stay clean and reusable:
1. **`SAitL Universal Skill`** — Core, domain- and organization-agnostic skills defining the Supervising Agent, Intent Ingestion/Coaching, Sub-Agent Runtime, Companion App contract, Cycle Telemetry, Cross-Model Code Review, and Injectable RSI.
2. **`SAitL Corporate Standard Addendum`** — Organization-specific defaults layered on top of the Universal Skill (e.g., preferred UI frameworks such as Solid/Lit web components over React, starter scaffolds such as `df-bucket-locator`, naming conventions, notification providers, and formatting standards).
3. **`SAitL Specific Addendum`** — Per-use-case skills, domain heuristics, and intent entries for one concrete SAitL instance (e.g., Video-Making Pipeline, Hourly Logger).

### Operational Boundary: Always-Beta Scope `[Settled]`
- By definition, a self-modifying agentic system is **always beta**—in the worst case, a change can break execution (mitigated by automatic rollback to last known working state).
- **Never deploy SAitL for life-critical or zero-failure-tolerance systems** (e.g., banking, shopping carts/payment flows, or medical systems).

---

## 2. Canonical Glossary & Ontology

> **Maintenance Convention:** Keep the tables below concise and scannable. Whenever a term outgrows a brief table row, add a `[more details](docs/terms/<term>.md)` link to a dedicated external Markdown file rather than bloating the table.

### 2.1 Settled Terms `[Settled]`

| Term | Definition |
| :--- | :--- |
| **SAitL** | *Supervising Agent in the Loop.* Both the overall pattern and a specific **Supervising Agent** governing a single business use case. *(Note: SA-ITL is an intentional word-play on H-ITL, emphasizing that the Supervising Agent plays much of the same role as a Human, in this design.)* |
| **SAitL Standard Configuration** | The complete interworking group for a use case: one **Supervising Agent**, its **SAitL Sub-Agents**, its **SAitL Companion App**, and its **SAitL Managed Services**. |
| **SAitL Hello World Configuration** | A fully operational **SAitL Standard Configuration** where all machinery (Supervising Agent, Inner Loop, Companion App, Managed Services, logging) runs end-to-end, but no material business intent or use-case features are engaged yet. Serves as the starting baseline for the Progressive Intent Loop. |
| **SAitL Desktop** | SAitL running inside a local frontier AI client (Claude Code, Codex, Antigravity, Copilot, etc.) directed interactively by a human admin rather than schedules/events. Ideal for initial creation, debugging, admin, and iterative trial-and-error on intent changes. |
| **SAitL CFOS** | SAitL deployed onto **Cloudflare OS** and triggered autonomously by schedules (cron) or external events/messages. Long-term primary production runtime. |
| **SAitL Portability Handoff (`Desktop ↔ CFOS`)** | The bidirectional workflow for migrating a SAitL instance from **SAitL Desktop** to **SAitL CFOS** (*Transfer & Deploy*) and pulling it back into **SAitL Desktop** when debugging or heavy intent iteration is needed. *(Concrete sync/handoff mechanics are `[Deferred]`.)* |
| **DO (Durable Object)** | Cloudflare stateful compute unit backed by embedded SQLite. Used **exclusively** for agent-private runtime state (cycle logs, git metadata)—never for shared domain data. |
| **SAitL Sub-Agent** | A headless, isolated, **non-RSI** Inner-Loop worker coded by, managed by, and running under SAitL. Scoped to a narrow responsibility ("smallest reasonable agent") to keep context small and allow cheaper/smaller models. Persists its own cycle/git logs in its DO and reports them back to SAitL upon completion. |
| **SAitL Companion App** | The default RBAC or white-list secured web application for humans to interact with **SAitL Managed Services** (CRUD, team sharing, HITL review/approval) and optionally submit intent updates or system-fix requests (`[FIX THE SYSTEM HERE]`) back to the Supervising Agent. Always a conventional app—never a gadget/sub-agent. |
| **SAitL Companion App Deployment** | Physical build and deployment of a **SAitL Companion App** (e.g., JS bundles onto target hosts/static hosting). |
| **SAitL Managed Services** | Shared external persistence and infrastructure accessed by both SAitL Sub-Agents and the human team via the Companion App (Cloudflare D1, R2, KV as defaults; conceptually cloud-agnostic). Explicitly distinct from any agent's private DO SQLite. |
| **HITL (Human In The Loop)** | Any human who manages, feeds inputs to, authors intent for, reviews outputs from, or consumes **SAitL Managed Services**. Operates in two hats (often the same person): *HITL Operator/Consumer* (via Companion App) and *HITL Admin/Intent Owner* (via SAitL Desktop or Companion App intent ingress). |
| **Cycle** | A single tracked execution/LLM turn capturing prompt + prior context, model identifier, response, and generated/modified artifact diffs (e.g., `server.js`, `client.js`, skill files). |
| **Cycle Correlation Key** | A parent-generated timestamp/run ID passed from the Supervising Agent down to every invoked **SAitL Sub-Agent** so distributed cycle logs and git commits can be joined for cross-agent root-cause diagnosis and regression testing. |
| **SAitL CFOS Cycle Data** | Per-cycle request/response/artifact records persisted in **DO SQLite** when running on **SAitL CFOS**. |
| **SAitL Desktop Cycle Data** | Per-cycle request/response/artifact records persisted in local **JSON** when running on **SAitL Desktop**. |
| **Cycle Telemetry Return** | The structured completion payload a **SAitL Sub-Agent** sends back up to **SAitL** containing its Cycle Data, git commit reference, and execution outcome so the Supervising Agent can execute regression tests and RSI over sub-agent work. |
| **Decision Model (`System-1` / `JEV-style Model`)** | A fast, ultra-low-cost classification/typing/routing model invoked ahead of frontier LLMs in both Supervising Agent and Sub-Agent flows whenever discrete routing or typing decisions can prevent unnecessary expensive LLM calls. |
| **Progressive Intent Loop** | The capacity to work with any amount of provided intent, from zero to 100% complete. SAitL immediately ships a working **SAitL Hello World Configuration** if zero intent is provided, letting the HITL react to concrete behavior and iteratively append missing intent, as it is provided - either in small iterations, or all at once. |
| **Intent Coach (`What-Not-How Guard`)** | The Supervising Agent flags imperative "How-to" user input, infers the underlying declarative "What" (Intent), confirms it with the user, and progressively trains humans to think in Intents/OKRs. |
| **Resource-Gap Escalation** | A structured halt triggered when SAitL cannot start or test a cycle because HITL-expected files, data, credentials, or test resources are missing—routing an actionable request back to the HITL via the Companion App / notification channel. |
| **Cross-Model Code Review** | The Supervising Agent requires a lightweight code review by a **different model** from the one that generated the code. |
| **Injectable RSI Pass** | Practical, cycle-level Recursive Self-Improvement running *between* Cycle *N* and Cycle *N+1*. Grades persisted Cycle Data strictly against declared **SAitL Intent** (never inventing unstated goals) and proposes targeted updates to skills, prompts, or code. |
| **Golden Suite (Regression Test Inputs)** | *(Origin: `.agents/rules/SAitL_architecture.md`.)* Representative input payloads and test resources curated to verify that new Intent additions or RSI mutations do not break established baseline behaviors. |

### 2.2 Terms Under Active Definition `[Draft — Needs Definition]`

| Term | Working Definition (Draft — To Be Refined Together) |
| :--- | :--- |
| **SAitL Intent** *(or **SAitL Intent Ledger**)* | The canonical, versioned collection of declarative "What" outcomes, boundaries, OKR-like priorities, and acceptance examples defining a SAitL use case. On each cycle, SAitL derives concrete, ephemeral testable assertions and evaluation rubrics from this ledger for regression testing and RSI. *(Exact schema, layering, and compaction mechanics remain open to refinement.)* |
| **SAitL Cycle Decision Policy** *(Working name for the multi-factor cycle filter / squish matrix)* | The multi-factor evaluation and disposition policy governing how SAitL grades a cycle and decides what to do next—replacing brittle binary pass/fail rules. Coordinates multiple interacting factors: (1) intent fidelity / "good enough" thresholds, (2) re-run triggers and token-budget ceilings, (3) artifact/side-effect handling (atomic discard vs. partial-meal preservation vs. junk cleanup), (4) release/promotion mode, and (5) HITL escalation priority and notification channel. *(Formal factor matrix deferred pending dedicated design pass.)* |

---

## 3. System Architecture & Topology

### 3.1 Logical Layers `[Settled]`

```text
┌───────────────────────────────────────────────────────────────────────┐
│                         HITL (Human In The Loop)                      │
│   • Declares/refines Intent ("What")   • Feeds inputs & reviews HITL  │
└──────────────────┬─────────────────────────────────┬──────────────────┘
                   │ Interactive Dev/Admin           │ Daily Ops / Review /
                   │ (SAitL Desktop)                 │ Optional Intent Input
                   ▼                                 ▼
┌─────────────────────────────────────┐   ┌─────────────────────────────┐
│      SAitL (Supervising Agent)      │◄──┤    SAitL Companion App      │
│ • Intent Ledger & Intent Coach      │   │ • Secured CRUD over Services   │
│ • Design Doc & Sub-Agent Compiler   │   │ • HITL Review & Approvals   │
│ • Cross-Model Code Review           │   │ • [FIX THE SYSTEM] Ingress  │
│ • Regression Tests & Injectable RSI │   │ • Resource-Gap Alerts       │
│ • Cycle Storage (DO SQLite / JSON)  │   └──────────────┬──────────────┘
└──────────────────┬──────────────────┘                  │
                   │ Invokes w/ Cycle Correlation Key    │ Reads / Writes
                   │ Receives Cycle Telemetry Return     │ Shared Domain State
                   ▼                                     ▼
┌─────────────────────────────────────┐   ┌─────────────────────────────┐
│     SAitL Sub-Agents (Inner Loop)   │──►│   SAitL Managed Services    │
│ • Headless, isolated, non-RSI       │   │ • Shared DB (D1 default)    │
│ • Smallest reasonable scope/context │   │ • Shared Object Store (R2)  │
│ • Private DO SQLite (cycle/git log) │   │ • Shared KV / Queues        │
│ • Dedicated per-sub-agent Git repo  │   │   (Never inside a DO)       │
└─────────────────────────────────────┘   └─────────────────────────────┘
```

### 3.2 Storage & Repository Layout `[Settled — Tentative Pending Iteration]`
Proposes a file-based specification structure, dual-mode runtime telemetry, and per-component Git boundaries:

1. **Specification & Intent Store (Supervising Agent Git Repo):**
   - `supervising-agent/core-invariants.yaml` — Hard binary circuit breakers (e.g., max 5 non-negotiable rules).
   - `supervising-agent/entries/` — Append-only atomic intent, failure-mode, and negative-pattern records with structured YAML frontmatter (`id`, `type`, `layer`, `weight`, `status`, `supersedes`).
   - `supervising-agent/golden-suite/` — Curated regression test inputs and test resources.
   - `supervising-agent/compiled/` — Generated execution and evaluation harnesses (`harness-vN.json`) compiled from active entries.
   - Skill stack files: `SAitL Universal Skill`, `SAitL Corporate Standard Addendum`, and `SAitL Specific Addendum`.
2. **Runtime Cycle Telemetry (Dual-Mode):**
   - **SAitL CFOS:** Persisted in **DO SQLite** (one DO for the Supervising Agent + one DO per SAitL Sub-Agent), keyed by `Cycle Correlation Key` (timestamp) for LLM cycles and by commit hash for git logs.
   - **SAitL Desktop:** Persisted in local **JSON** files mirroring the same cycle schema (`correlation_key`, `model`, `prompt_with_context`, `response`, `artifact_diffs`, `git_commit`).
   - **Upward Aggregation:** Upon completion, every **SAitL Sub-Agent** sends a **Cycle Telemetry Return** payload back to the Supervising Agent so it has full visibility for cross-agent regression testing and RSI.
3. **Code Repositories:**
   - **Supervising Agent:** Dedicated Git repo holding intent, skill addenda, compiled harnesses, and orchestration metadata.
   - **Each SAitL Sub-Agent:** Its own isolated Git repository (independent inputs/outputs/code).
   - **SAitL Companion App:** Its own conventional pre-AI Git repository (`server.js`/`client.js` or org-standard web bundle).
4. **Shared Domain Data:**
   - Strictly external in **SAitL Managed Services** (default Cloudflare R2 for media/files, D1 for relational metadata, KV for lightweight state). Never stored inside a DO.

### 3.3 Model Routing & Cost Optimization Heuristic `[Settled]`
- **Decision / System-1 (`JEV-style`) Models:** Both the Supervising Agent and Sub-Agent workflows should proactively deploy fast, low-cost Decision / System-1 models wherever discrete typing, classification, pre-filtering, or routing decisions can avoid invoking expensive frontier LLMs.
- **Tiered Sub-Agent Models:** Because **SAitL Sub-Agents** are intentionally kept narrow with small contexts ("smallest reasonable agent"), default to smaller/cheaper models for repetitive sub-agent execution, reserving frontier models for Supervising Agent design compilation, complex intent grading, and Cross-Model Code Review.

---

## 4. Core Operational Workflows

### 4.1 Progressive Intent Loop `[Settled]`
To support any level of initial specification—from zero intent to 100% complete—without stalling on waterfall design:
1. **Never Block on Sparse Intent:** SAitL must never stall its creation workflow due to thin or incomplete initial intent specs.
2. **Ship Hello World Immediately:** Given zero or minimal intent, SAitL compiles and stands up a fully operational **SAitL Hello World Configuration** (Supervising Agent + minimal Inner Loop + empty/minimal Companion App + Managed Services wiring) that works reliably even if it has almost no domain features yet.
3. **Observe & Iterate:** The HITL exercises the working system and iteratively appends or refines Intent—either in small increments or all at once.
4. **Loop & Regression-Test:** SAitL ingests the new Intent, re-compiles affected Sub-Agents and Companion App pieces, runs regression checks against *all* prior intents, and ships the next working increment.

### 4.2 Intent Ingestion & the Intent Coach (`What-Not-How Guard`) `[Settled]`
Because thinking in declarative Intents/OKRs is unnatural for most humans (especially engineers trained to issue imperative instructions), SAitL embeds active coaching at every intent ingress point (**SAitL Desktop** and **SAitL Companion App**):
1. **Detect Imperative Drift:** When a human submits a new requirement, classify (ideally via a low-cost **Decision Model** first) whether the request is framed as declarative *What* (Intent) or imperative *How-to* (implementation steps).
2. **Flag & Translate (Kick-Back Pattern):** If the input reads as *How-to*, pause ingestion and respond with a gentle coaching prompt:
   > *"I am trying to figure out the 'What' from your request — it is reading a bit more like a 'How-to.' My best guess is that your intent ('What') is: `[inferred declarative outcome]`. Is that correct? Getting this right will help me self-test better going forward."*
3. **Confirm & Record:** Once confirmed or adjusted by the HITL, append the normalized declarative entry to `supervising-agent/entries/`, checking for logical conflicts against `core-invariants.yaml` (halting for human resolution if a core invariant conflict occurs).
4. **Dual Ingress Rule:** Intent entries may originate from either **SAitL Desktop** or the **SAitL Companion App** (e.g., `[FIX THE SYSTEM HERE]` review notes), but *both* channels write exclusively through the Supervising Agent’s intent ingestion pipeline.

### 4.3 Pre-Flight Resource Check & Resource-Gap Escalation `[Settled]`
1. Before executing an Inner-Loop task or regression test, verify that all HITL-supplied prerequisites (input files, seed data, credentials, or test resources) are present in **SAitL Managed Services** or `golden-suite/`.
2. If required human-provided resources are missing, **do not burn retry tokens**. Immediately trigger a **Resource-Gap Escalation**:
   - Record the specific missing inputs and why they block the cycle.
   - Surface an actionable request to the HITL via the **SAitL Companion App** (and configured notification channel—e.g., daily digest vs. urgent push/SMS—governed by the **SAitL Cycle Decision Policy**).
   - Resume automatically once the HITL supplies the missing resource.

### 4.4 Compilation by the Supervising Agent, Cross-Model Code Review & Sub-Agent Execution `[Settled]`
1. **Compile:** Transform active Intent entries + `SAitL Corporate Standard Addendum` + `SAitL Specific Addendum` into a Design Document, target Sub-Agent specs/code, Companion App updates, and `compiled/harness-vN.json`.
   - *Optional Topology Review Hook `[Deferred / Configurable]`:* When an intent change causes the Supervising Agent to dynamically split, merge, or re-allocate responsibilities across Sub-Agents, optionally pause for a brief HITL Design Document sanity check (configurable trade-off between pure Intent abstraction and preventing structural misunderstandings).
2. **Cross-Model Code Review:** Before deploying/running newly generated or modified Sub-Agent or Companion App code, run a lightweight automated code review using a **different LLM model** than the authoring model.
3. **Dispatch Sub-Agents:** Generate a `Cycle Correlation Key` and invoke headless **SAitL Sub-Agents** against **SAitL Managed Services**.
4. **Collect Telemetry:** Each Sub-Agent persists its own cycle + git metadata in its DO and returns a **Cycle Telemetry Return** payload to the Supervising Agent upon completion.
5. **Evaluate & Decide:** Grade outputs against Hard Assertions (`core-invariants.yaml` + blocking intents) and multi-factor intent rubrics, apply the **SAitL Cycle Decision Policy**, and run **Golden Suite** regression checks against all previously satisfied intents.

### 4.5 Injectable RSI Pass (Between Cycles) `[Settled]`
1. **Trigger:** Runs *between* Cycle *N* completion and Cycle *N+1* initiation (e.g., between scheduled runs or between interactive desktop turns).
2. **Inputs:** Persisted Cycle Data (Supervising Agent + Sub-Agent Cycle Telemetry Returns), active **SAitL Intent**, and current skill/code artifacts.
3. **Strict Intent Boundary:** RSI optimizes **strictly against explicitly declared Intent**—it must never invent unstated optimization goals.
4. **Outputs:** Targeted improvement proposals injected into the next cycle (updating skill rules, refining sub-agent prompts/code, or compacting accumulated failure-mode entries when thresholds are exceeded).

### 4.6 Rollback to Last Known Good & "On-the-Hook" HITL Contract `[Settled]`
1. **Implicit Intent-Change Contract ("On the Hook"):** Submitting an intent change carries an implicit contract that the HITL will be available for any required deployment intervention. If the HITL fails to complete their required intervention, SAitL automatically rolls back the pending intent change until they do.
2. **Universal Failure Rollback:** Any failure during an RSI pass, deployment, or other system modification triggers an automatic rollback to the **last known working version** until the change is verified and deployed cleanly—implying Cloudflare version/deployment rollback controls on **SAitL CFOS**.

---

## 5. Deferred & Open Design Modules `[Deferred — Iterative Discovery]`

Downstream skills must expose clean interfaces/placeholders for these areas rather than hardcoding premature solutions:

1. **Formal `SAitL Intent` Schema & Compaction Rules (`[Draft — Needs Definition]`):**
   - Exact representation of declarative intent entries, examples ("good enough" vs. "perfect"), OKR-style priority weighting, and how ephemeral cycle tests are derived and compacted over time.
2. **Multi-Factor `SAitL Cycle Decision Policy` (`[Draft — Needs Definition]`):**
   - Replaces simple binary pass/fail and defers resolving the tension between **ephemeral atomic sandbox discard** and **partial-meal preservation / periodic "reject-but-release" runs**.
   - Must model multiple interacting factors cleanly:
     - Intent quality tier (hard invariant fail vs. good enough vs. polish opportunity)
     - Retry budget & token-cost cutoff (when to stop paying for retries and escalate to HITL)
     - Re-run artifact hygiene (what to keep aside as done vs. garbage-collecting junk from failed retries)
     - Release/promotion disposition (block, release-for-this-period-with-HITL-approval, accept-with-review, auto-promote)
     - HITL notification urgency & channel (silent log, daily email digest, Companion App queue, urgent SMS/push—including for **Resource-Gap Escalations**)
3. **Bidirectional `SAitL Desktop ↔ SAitL CFOS` Portability Protocol (`[Deferred]`):**
   - Long-term target is seamless round-tripping between local frontier clients (JSON cycle logs, local workspace) and **Cloudflare OS** (DO SQLite, scheduled/event triggers, Managed Services).
   - Beyond the persistence mismatch (JSON vs. DO SQLite), additional runtime/auth/sub-agent handoff mismatches will be discovered empirically during prototyping.
4. **Stateless LLM Churn Guardrails (`[Deferred — Future Feature]`):**
   - Preventing stateless LLM sessions from needlessly rewriting already-working sub-agents or entire codebases during small intent edits (e.g., canonical access points, bounded cycle lookback). Intentionally excluded from the current initiative.
5. **Dynamic Workload-Split HITL Review Policy (`[Open Trade-off]`):**
   - Whether/when humans should review the Supervising Agent's dynamic decisions on splitting work across Sub-Agents/clients between runs (arguments for: catches structural misunderstandings early; arguments against: leaks "How" back into the HITL).
6. **`SAitL Desktop` Dry-Run Execution of Sub-Agents (`[Deferred — Prototype Discovery]`):**
   - How **SAitL Desktop** dry-run tests Sub-Agents prior to a `Desktop → CFOS` handoff. Current leaning: run each sub-agent's skill *internally* inside **SAitL Desktop** rather than invoking already-deployed CFOS sub-agents—acknowledging open trade-offs around unforeseen side effects, deployment parity, and rollback complexity.

---

## 6. Reference Use Cases (For `SAitL Specific Addendum` & Onboarding)

Onboarding and teaching SAitL must lead with concrete running examples rather than abstract architecture lectures:

1. **Minimal No-Tools Demo — `Hourly Logger`:**
   - Single headless **SAitL Sub-Agent** writing hourly log entries to **SAitL Managed Services**, paired with an initially minimal/un-deployed **SAitL Companion App**.
   - Demonstrates declarative intent vs. assumption (e.g., explicitly declaring *"run at exactly the same time every day"* rather than expecting RSI to guess timing accuracy).
2. **Multi-Agent Production Pipeline — `Video-Making Pipeline`:**
   - **Intent examples:** Never store massive dead-air files; ensure screen sizes remain readable on laptops; deliver an "almost perfect" dry-run video for HITL (keeping only the last usable take, allowing reasonable audio choppiness); auto-insert title blocks even if HITL adjusts them later.
   - **Sub-Agents (headless, isolated):**
     1. *Raw Video Maintainer* — ingests raw video to R2, trims dead air/pauses, resizes, creates raw transcripts, logs metadata to D1.
     2. *Topical Sorter-Finder* — extracts requested topics from transcripts into a shared topics DB (D1), tracks fulfillment status, maps matching timestamp segments across all raw video.
     3. *Dry-Run Video Assembler* — compiles rough-cut dry-run videos per unfulfilled topic for HITL review.
   - **SAitL Companion App:** Team sharing, raw video upload/labeling, manual topic CRUD, dry-run HITL review queue, and `[FIX THE SYSTEM HERE]` intent feedback.
   - **Guiding Standard:** *"Good enough is the standard"*—optimizing for rapid turnaround over perfection so the team stays resilient to fast-moving upstream platform changes.

---

## 7. Recommended Downstream Skill Decomposition Map

This seed is structured to decompose cleanly into modular `SKILL.md` files:

| Skill Layer | Proposed Skill Module | Scope & Responsibilities |
| :--- | :--- | :--- |
| **Universal** | `SAitL-bootstrap` | Stand up a working **SAitL Hello World Configuration**; run the **Progressive Intent Loop** (0%→100% intent). |
| **Universal** | `SAitL-intent-coach` | Ingest intent from **SAitL Desktop** or **SAitL Companion App**; run the **What-Not-How Guard**; maintain `supervising-agent/entries/` and `core-invariants.yaml`. |
| **Universal** | `SAitL-supervising-agent` | Compile active intents + addenda into Design Doc, Sub-Agent specs/code, and test harnesses; enforce **Cross-Model Code Review** and **Decision Model** pre-routing; run **Golden Suite** regression tests. |
| **Universal** | `SAitL-sub-agent` | Scaffold and run headless, non-RSI **SAitL Sub-Agents** with private DO SQLite cycle/git logging, external **SAitL Managed Services** I/O, and **Cycle Telemetry Return**. |
| **Universal** | `SAitL-companion-app` | Define the RBAC CRUD + HITL review + `[FIX THE SYSTEM HERE]` intent-ingress + **Resource-Gap Escalation** contract (UI framework & scaffold supplied by Corporate Standard Addendum). |
| **Universal** | `SAitL-rsi-cycle` | Execute **Injectable RSI Passes** between Cycle *N* and Cycle *N+1* strictly bounded to declared **SAitL Intent**; integrate with the pluggable **SAitL Cycle Decision Policy**. |
| **Universal** | `SAitL-hitl-guide` | Human-facing skill/guide teaching HITL Operators and Admins how to author Intent (OKR mindset), respond to Resource-Gap Escalations, and steer the Progressive Intent Loop. |
| **Universal** | `SAitL-portability` *(stub/pluggable)* | Interface contract for **SAitL Portability Handoff (`Desktop ↔ CFOS`)**; fleshed out through empirical iteration. |
| **Corporate Addendum** | `SAitL-corp-standards` | Organization defaults (e.g., Solid/Lit web components, no React; `datafundamentals/dF` `df-bucket-locator` Companion App scaffold; preferred LLM/Decision Model providers; notification backends). |
| **Specific Addendum** | `SAitL-instance-<name>` | Use-case-specific intents, domain heuristics, and Golden Suite resources (e.g., `SAitL-instance-hourly-logger`, `SAitL-instance-video-pipeline`). |
