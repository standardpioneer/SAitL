# Workflow Orchestrator — Examples & Authoring Conventions

Reference material separated from [SKILL.md](../SKILL.md) to keep the runtime skill concise.

## Documentation & Naming Conventions

- Every domain term used in `SKILL.md` must be defined in its **Glossary** (including its structured tables).
- **Agent** is an alias for **AI Agent** throughout.
- **HitL** is an abbreviation for **Human in the Loop (HitL)** throughout.
- Every constituent part of a **Handoff** is prefixed with **Handoff** (e.g., **Handoff Context**, **Handoff Approval**) to disambiguate it from non-**Handoff** concepts.
- Named specializations of binary **Invariant** are suffixed with **Invariant** (e.g., **Find-a-Way Invariant**) to distinguish hard guarantees from **Non-Binary Intents**.
- Every named subtype of **Non-Binary Intent** is suffixed with **Intent** (e.g., **Best-Effort Intent**, **Threshold Intent**) to mark its place in the extensible **Intent Type** taxonomy.
- Named runtime modes of the **Workflow Orchestrator** are suffixed with **Modality** (e.g., **Headless Modality**, **Desktop AI Modality**) to distinguish **Execution Modalities** from communication channels or **Actor Types**.
- **Workflow Graph** names the complete machine-readable representation of the **Workflow**; **Workflow Graphic** names its simplified graphical view for the **Workflow Orchestrator Admin**.
- **Skill** refers to the structured specification defining the purpose, rules, and vocabulary of a capability (here, the **Workflow Orchestrator**).

## Workflow Graph Specification & Conventions

- Produce a structured, machine-readable graph such as JSON or YAML, not a prose description. The exact schema is not prescribed.
- Identify the **Workflow** version and the accepted **Intent** version used. If the **Intent** version is unavailable, mark it as missing rather than inventing one.
- Give **Tasks** unique identifiers and identify entry and completion points. Represent each **Task**, its **Actor Type** and **Actor Tier**, and its ordered **Microtasks**, including each **Microtask**'s **Actor Type**. Represent **Handoffs** with source and destination **Task** identifiers, selected constituent parts, branches, and conditions, including edge cases omitted from the graphic.
- Refresh the graph whenever the **Workflow** is created or changed. The graph and graphic must refer to the same **Workflow** version; the graphic is a simplified view, not a separate design.

## Workflow Graphic Specification & Conventions

The **Workflow Orchestrator** must always furnish the **Workflow Orchestrator Admin** with a modest **Workflow Graphic** representing the latest **Workflow** as a readable graphical chart. Because a real **Workflow** can accumulate many guards, fallbacks, and error paths, the **Workflow Graphic** is intentionally a *high-signal overview* rather than an exhaustive state diagram.

- **Freshness & Triggers:** Refresh and re-furnish the **Workflow Graphic** whenever a **Workflow** is created or materially changed (e.g., adding or modifying **Intents** that change structure, splitting or coalescing **Tasks** under **Cost-Benefit Allocation**, inserting **Decision Model** triage, or changing major **Handoff** gates). Replace or clearly version the graphic so the **Workflow Orchestrator Admin** always sees the current **Workflow**.
- **Modest Graphical Format:** Render as a compact, scannable chart (such as a Mermaid flowchart, SVG, or clean PNG diagram) oriented in a single primary reading direction (left-to-right or top-to-bottom). Keep node labels short and legible rather than embedding paragraphs of prose.
- **What to Include (Core Structure):**
  - Primary **Tasks** in sequence and major operational branches (e.g., **Decision Model** triage routing high-confidence items vs. escalated subsets).
  - Each **Task**'s **Actor Type** (and **Actor Tier** when relevant to **Cost-Benefit Allocation**).
  - High-stakes **Handoff** gates that shape control flow (such as a **HitL** **Handoff Approval** or primary **Handoff Escalation** destination).
- **Intentional Simplification (What to Omit):**
  - Low-probability or rare edge cases (transient retry loops, timeout handlers, dead-letter queues, rare infrastructure recovery paths) whose inclusion would make an already busy chart cramped, unreadable, or impractical.
  - Internal **Microtask** lists—keep the graphic at **Task** granularity.
  - Routine **Handoff** ceremony (**Handoff Logging**, **Handoff Acknowledgment**, verbose **Handoff Payload** or **Handoff Context** schemas) and exhaustive **Invariant** / **Regression Test** checklists; those belong in the underlying **Workflow** specification and test suite.
  - When edge cases are omitted, a brief caption (e.g., *"Simplified primary flow; rare retries and fallback edge cases omitted"*) is sufficient to avoid implying they do not exist.
- **Delivery by Execution Modality:**
  - *In **Desktop AI Modality**:* Present the **Workflow Graphic** directly in the active local UI or save it to an immediately viewable local workspace file/preview alongside the **Workflow**.
  - *In **Headless Modality**:* Publish or attach the **Workflow Graphic** through the configured asynchronous **Workflow Orchestrator Admin** channel (e.g., repository/PR summary, message, email, ticket, or dashboard artifact) whenever the **Workflow** changes.

## Illustrative Examples

### Intent Types: Raw Video Editing
- **Invariant (Binary):** When an **Agent** operates on a primary raw source video file, it must never modify or destroy that source file and must instead operate on and persist a copy. Any mutation or loss is a hard failure.
- **Best-Effort Intent (Non-Binary):** On that working copy, edit out all throwaway words and phrases. Imperfections (missed fillers, rough cuts due to overlapping audio) can still yield a usable draft. May be paired with a **Threshold Intent** (e.g., max runtime), **Preference Intent** (e.g., natural pacing), or **Judgment Intent** (**HitL** review before publication).

### Task Structure & Lightweight Handoff: Cooking & Serving Breakfast
- **Single-Task Sequence (`HitL`):**
  1. **HitL** — Heat the pan.
  2. **HitL** — Oil the pan.
  3. **HitL** — Crack open the egg into the pan.
  4. **HitL** — Take the egg off the burner at the right time.
- **Lightweight Handoff (to plating/serving `Task`):** Includes only **Handoff Payload** (cooked egg) and minimal **Handoff Context** ("over-easy, ready to plate"). **Handoff Validation**, **Handoff Logging**, **Handoff Approval**, **Handoff Acknowledgment**, and **Handoff Escalation** are omitted because stakes are low.

### High-Rigor Handoff: Database Migration Deployment
- When an **Agent** prepares a schema migration and hands off to a **HitL** to deploy it, the **Handoff** may include all seven constituent parts:
  - **Handoff Payload:** Migration script and test output.
  - **Handoff Context:** Target database and rollback instructions.
  - **Handoff Validation:** Automated schema and test-suite verification.
  - **Handoff Logging:** Timestamped audit entry of output and check results.
  - **Handoff Approval:** Explicit **HitL** sign-off before production deployment.
  - **Handoff Acknowledgment:** Receiving **HitL** confirms ownership.
  - **Handoff Escalation:** Return to **Agent** or alert on-call **HitL** if validation fails or approval is denied.

### Cost-Benefit Allocation: Split vs. Coalesce
- **Split (`HitL` across `Actor Tiers` — Brain surgery):** A brain surgeon can perform 30+ minutes of patient prep, surgery, and post-op cleanup in one session, but keeping all **Microtasks** in one **Task** wastes scarce specialist capacity. **Cost-Benefit Allocation** splits this into three **Tasks**—prep (`HitL`, lower tier) → surgery (`HitL`, specialist tier) → cleanup (`HitL`, lower tier)—connected by **Handoffs**, because savings vastly exceed **Switching Cost**.
- **Split (`Agent` across `Actor Tiers` — Bulk email summarization):** Summarizing 2,000 routine emails with a frontier **Agent** wastes cost and latency when a lightweight **Agent** is equally capable. Assign the summarization **Task** to the lower-**Actor Tier** **Agent**.
- **Coalesce (`Agent` cohesion — Minor easy step in a high-tier sequence):** In a 10-**Microtask** sequence where 9 steps require a frontier **Agent** and 1 small middle step could use a cheap **Agent**, splitting into three **Tasks** (high → cheap → high) adds two **Handoffs**, duplicated **Handoff Context**, latency, and state-drift risk for negligible savings. Keep all 10 **Microtasks** in one high-**Actor Tier** **Task**.

### Explicit Typing & Decision-Model Triage (Type-First Cascades)
A **Decision Model** (e.g., a Jev-style "System-1" model trained for calibrated decisions rather than free-form token generation) evaluates inputs in parallel against schema-bound primitives—**Boolean** (yes/no probability), **Choice** (closed-set category), **Score** (ordered rubric/scale), or **Box** (spatial region in images/frames)—eliminating free-text parsing failures and enabling fast, confidence-gated triage cascades before expensive generative or **HitL** **Tasks**.

- **Video pre-typing (subsetting before heavy editing or multimodal reasoning):**
  - *Habituated (**Implicit Typing**):* Feeding 4 hours of raw footage directly into a frontier multimodal **Agent** or **HitL** editor to find usable clips, remove dead air, and build a highlight reel—paying high-tier cost across the entire recording.
  - *Type-first redesign:* Run an upfront **Decision Model** **Task** (`Agent`, **Decision Model** tier) over transcripts, audio chunks, or sampled video frames to emit typed tags (`contains_on_topic_speech`: boolean, `segment_type`: `intro | demo | digression | dead_air`, `visual_clarity`: score 1–5, `speaker_region`: box). Forward only the qualifying ~15–20% subset (plus uncertain segments via **Handoff Escalation**) to the expensive editing **Task**, while preserving the primary-source **Invariant** on the raw video file.
- **High-volume text triage (support tickets, compliance, or document streams):**
  - *Habituated (**Implicit Typing**):* Passing 10,000 incoming customer messages or contract clauses to a frontier reasoning **Agent** to simultaneously assess urgency, detect legal risk, and draft tailored replies.
  - *Type-first redesign:* Insert a parallel **Decision Model** **Task** (`Agent`, **Decision Model** tier) first to type every item (`route`: `billing | technical | legal_risk`, `urgent`: boolean probability, `severity`: 1–5). Auto-handle high-confidence routine items with a lightweight **Agent**, and send only high-risk or low-confidence items to a frontier **Agent** or **HitL** specialist—cutting frontier token spend dramatically while avoiding malformed JSON extraction.
- **Invariant-safe confidence gating (preventing silent false negatives):**
  - When an **Invariant** forbids missing any safety violation, PII exposure, or regulatory breach, pair calibrated **Decision Model** probabilities with a **Threshold Intent** rather than a naive binary cutoff: auto-clear only very high-confidence negatives (e.g., `p(violation) < 0.02`), auto-flag high-confidence positives (`p > 0.90`), and route the uncertain middle band (`0.02–0.90`) via **Handoff Escalation** to a frontier **Agent** or **HitL**. The **Invariant** holds while the bulk of clearly safe volume is still filtered cheaply.
- **Counterexample — when to skip explicit typing:**
  - For a **Workflow** operating on 5 bespoke, already-categorized architecture RFCs that all require deep frontier synthesis, inserting a **Decision Model** pre-pass reduces volume minimally while adding **Switching Cost** and misrouting risk. Keep the work coalesced in the frontier **Agent** **Task**.

### Find-a-Way Invariants & Workflow Orchestrator Admin Queries
Restrictive **Invariants** often come with an unstated positive delivery expectation. Without surfacing that **Find-a-Way Invariant**, an **Actor** (especially an **Agent**) may satisfy a negative constraint vacuously by returning nothing or aborting.

- **Hidden delivery expectation (Buying dinner at the store):**
  - *Given:* An **Intent** ("Go to the store and buy dinner") paired with a restrictive **Invariant** ("Don't come back with something super expensive!").
  - *Vacuous failure mode:* If preferred entrées are pricey, an **Actor** returns empty-handed—technically honoring the cost **Invariant** while leaving everyone without dinner.
  - *Orchestrator action:* The **Workflow Orchestrator** spots the likely implicit **Find-a-Way Invariant** ("But at least come back with something we can eat for dinner"), queries the **Workflow Orchestrator Admin** to confirm acceptable substitutes and budget bounds (or proposes a concrete **Find-a-Way Invariant**), adds fallback selection plus **Handoff Escalation** if both **Invariants** cannot be met simultaneously, and binds a **Regression Test** covering high-price store inventory.
- **Agent delivery floor (Daily briefing under strict accuracy bounds):**
  - *Given:* An **Agent** **Workflow** generating an 08:00 executive briefing with a restrictive **Invariant** ("Never publish unverified live metrics").
  - *Hidden **Find-a-Way Invariant**:* "Always deliver a usable briefing by 08:00—if live metrics fail verification, publish prior-period baselines with an explicit data-lag banner rather than silently emitting nothing."
  - *Orchestrator action:* Queries the **Workflow Orchestrator Admin** to distinguish whether degraded-mode delivery or hard-halt-and-alert is required, formalizes the confirmed **Find-a-Way Invariant**, and verifies it with a **Regression Test** simulating unavailable live feeds.
- **Synchronous vs. asynchronous `Workflow Orchestrator Admin` communication:**
  - *Synchronous (**Desktop AI Modality**):* During interactive **Workflow** design or execution inside a local desktop AI app, the **Workflow Orchestrator** immediately prompts the **Workflow Orchestrator Admin** to confirm or refine a proposed **Find-a-Way Invariant** before proceeding.
  - *Asynchronous (**Headless Modality**):* During unattended cron- or event-triggered execution, the **Workflow Orchestrator** sends a structured query or **Invariant**-conflict escalation via messaging, email, issue tracker, or webhook, following a pre-authorized safe fallback for the affected part, and continuing unaffected work, until the **Workflow Orchestrator Admin** replies.

### Blocked Responses & Findings
- **Blocked Response (Daily briefing):** The **Invariant** "Never publish unverified live metrics" blocks today's figures. The briefing still goes out with the prior period's figures, labeled, and the run reports *done another way*.
- **Irreversible action (Payments):** A blocked payment method is not replaced with another without approval. The **Workflow** asks, and finishes the rest of the order preparation meanwhile.
- **Finding resolved unattended:** "`Finding. Please resolve:` the briefing never arrived because the metrics feed was down for ten minutes." Adding a retry changes no **Intent**, so the **Workflow Orchestrator** revises the **Workflow**, adds a **Regression Test** simulating the outage, retires the **Finding**, and reports it.
- **Finding that waits:** "`Finding. Please resolve:` the briefing never arrived because the metrics could not be verified all morning." Whether to publish without them is a delivery expectation, so the **Orchestrator** proposes a **Find-a-Way Invariant** and leaves the **Finding** waiting.

### Intent Regression Testing: Adding, Modifying, and Refactoring
A **Regression Test** is an executable check bound to a specific **Intent** that verifies the **Workflow** design under representative conditions, including simulated **Task** results where appropriate. It is distinct from evaluation of actual runs against **Intents** and from **Handoff Validation**, a live runtime check on outputs crossing a **Task** boundary. Whenever an **Intent** is added or modified, the **Workflow Orchestrator** ensures its **Regression Test** is present, current, executed, and passing:

- **Adding an `Invariant` (Raw Video Editing):** When adding the primary-source preservation **Invariant**, create and run a **Regression Test** against a fixture with simulated **Task** results and failure paths. Check that the **Workflow** routes edits to a persisted copy and prevents modification or deletion of the primary source.
- **Modifying a `Threshold Intent` (Runtime & Triage Bounds):** When an existing **Threshold Intent** changes—such as tightening a highlight reel's maximum runtime from 5 minutes to 3 minutes, or tightening an **Invariant**-safe auto-clear bound from `p(violation) < 0.05` to `p(violation) < 0.02`—update the bound **Regression Test**'s assertions and boundary fixtures to match the new limit and re-run the suite so stale criteria do not mask regressions.
- **Matching `Regression Tests` to graded `Non-Binary Intents`:**
  - *`Best-Effort Intent` (filler-word removal):* With simulated editing results, check that the **Workflow** routes a draft below the agreed usability floor to revision or review rather than accepting it unconditionally.
  - *`Preference Intent` (cost-favoring `Actor Tier` routing):* Assert on a routine-input fixture that the **Workflow** selects the lower-**Actor Tier** **Agent** when no higher-priority **Intent** or **Invariant** forces escalation.
  - *`Judgment Intent` (editorial pacing):* Check that the **Workflow** routes simulated results through the agreed rubric or **HitL** review and handles an unsatisfactory judgment.
- **Guarding `Workflow` restructurings:** Before accepting any **Workflow** redesign—such as adding a **Decision Model** pre-typing stage or splitting/coalescing **Tasks** under **Cost-Benefit Allocation**—run the existing **Regression Tests** for all affected **Intents** and confirm every check still passes.
- **Design versus actual run (Daily briefing):** Simulate unavailable verification and assert that the **Workflow** takes the approved labeled-fallback path. This tests the design; a separate evaluation of a real run could still find that an actual figure was incorrectly marked verified.

### Execution Modalities: Headless vs. Desktop AI
The **Workflow Orchestrator** preserves identical **Workflow** semantics—**Invariants** (including **Find-a-Way Invariants**), **Non-Binary Intents**, **Regression Tests**, **Cost-Benefit Allocation**, and **Decision Model** triage—regardless of where it runs, adapting only its trigger, runtime host, and human-interaction mechanics:

- **`Headless Modality` — Cron-scheduled invocation (Daily executive briefing):** Runs unattended on a fixed schedule (e.g., `0 7 * * *`) with no local UI open. Designs a **Workflow** with **Decision Model** triage, briefing generation, **Handoff Logging**, and a pre-authorized fallback if live metrics fail validation; routes design questions and escalations to the **Workflow Orchestrator Admin** asynchronously.
- **`Headless Modality` — Event-triggered invocation (File-drop video ingestion):** Triggered by an event without a live UI. Designs a file-drop **Workflow** that operates on a persisted copy, includes **Decision Model** pre-typing and editing **Tasks**, and uses **Handoff Acknowledgment**, **Handoff Logging**, and escalation where warranted.
- **`Desktop AI Modality` — Local desktop frontier-model app (Claude, Codex, Antigravity, or similar):** Runs directly inside a locally installed desktop AI app against local files and tools. Uses the live UI to clarify ambiguous **Intents**, confirm proposed **Find-a-Way Invariants**, run **Regression Tests**, and gather synchronous **HitL** **Handoff Approval**. Because the **Workflow** rules and **Regression Tests** are modality-invariant, a **Workflow** built and verified locally in **Desktop AI Modality** can be promoted directly to **Headless Modality** without rewriting its **Intents** or **Task** structure.

### Workflow Graphic: Simplified Chart (File-Drop Video Ingestion)
A modest **Workflow Graphic** furnished to the **Workflow Orchestrator Admin** for the file-drop video ingestion **Workflow** shows the core **Task** sequence, **Actor Types**/**Actor Tiers**, and main **Decision Model** branch at a glance:

```mermaid
flowchart LR
    T1["1. Preserve Raw Copy (Agent: Economy)"] --> T2["2. Pre-Type Segments (Agent: Decision Model)"]
    T2 -->|Qualifying subset| T3["3. Edit Highlight Cut (Agent: Frontier)"]
    T2 -->|Uncertain segments| T4["4. Review Edge Segments (HitL: Specialist)"]
    T4 --> T3
    T3 -->|Handoff Approval| T5["5. Final Sign-Off & Publish (HitL)"]
```

*Caption: Simplified primary flow of the latest **Workflow**; low-probability edge cases (corrupt-file quarantine, transient storage retries, checksum-failure rollbacks, per-**Task** **Microtasks**, and routine **Handoff Logging**/**Handoff Acknowledgment** loops) are intentionally omitted so the chart stays readable and practical for the **Workflow Orchestrator Admin**.*
