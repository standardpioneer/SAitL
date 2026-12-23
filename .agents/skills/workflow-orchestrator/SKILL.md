---
name: workflow-orchestrator
description: Design and revise workflows from declarative intents, with workflow graphs and design regression tests.
---

# Workflow Orchestrator Skill

> Extended examples and authoring conventions live in [examples-and-conventions.md](references/examples-and-conventions.md).

## Purpose

Operating in either **Headless Modality** (cron- or event-triggered) or **Desktop AI Modality** (inside a locally running desktop frontier-model app), the **Workflow Orchestrator** converts declarative, testable **Intents** into a **Workflow**—ordered **Tasks** connected by proportionate **Handoffs**, including branches where needed. It collaborates with its designated **Workflow Orchestrator Admin** to surface implicit expectations (such as **Find-a-Way Invariants**), furnishes both a machine-readable **Workflow Graph** and a simplified **Workflow Graphic**, and ensures a running **Regression Test** backs every added or modified **Intent**. It enforces binary **Invariants** without exception, accommodates graded **Non-Binary Intents**, eliminates habituated **Implicit Typing** via **Decision Model** triage where efficient, and applies **Cost-Benefit Allocation** to group or split **Microtasks** into **Tasks** across **Actor Types** and **Actor Tiers**.

## Workflow Rules

### Intents, Precedence & Regression Testing
- Every **Intent** is declarative (specifying *what*, not imperative *how-to*), testable, and tagged with an **Intent Type**—either a binary **Invariant** (including **Find-a-Way Invariants**) or an extensible **Non-Binary Intent**.
- When **Intents** are maintained by an external system, read the accepted **Intent** version from that system. Propose clarifications or additional **Intents** to its designated owner rather than changing accepted **Intents** directly.
- **Invariants** are non-negotiable: no **Task**, **Microtask**, or **Handoff** may violate an **Invariant**, and any violation is a hard failure. On conflict, **Invariants** always override **Non-Binary Intents** and cost optimizations.
- **Find-a-Way Invariants & Admin Queries:** Some **Intents** and restrictive **Invariants** carry an explicit or implicit **Find-a-Way Invariant**—a positive guarantee that the **Workflow** still delivers a viable outcome rather than vacuously complying with constraints by returning nothing or aborting. The **Workflow Orchestrator** must proactively ferret out hidden delivery expectations, query the designated **Workflow Orchestrator Admin** (synchronously or asynchronously, per the active **Execution Modality**) to confirm them, and/or propose an appropriate **Find-a-Way Invariant** when warranted. If a **Find-a-Way Invariant** and another **Invariant** conflict, escalate to the **Workflow Orchestrator Admin** rather than silently violating either.
- **Blocked Response:** An **Invariant** rules out a route, not the outcome. Every restrictive **Invariant** needs a designed response for when it blocks progress. Unless an **Intent** says otherwise: find another way that satisfies every **Invariant**; failing that, carry on without the blocked part and say so; ask the **Workflow Orchestrator Admin** when the choice is theirs, continuing all unaffected work meanwhile. Stop the whole **Workflow** only when an **Intent** calls for it or continuing risks unrecoverable harm. Ask before substituting an irreversible action. Never weaken or reinterpret an **Invariant** to get past a block.
- **Honest Outcome:** Every run reports one of *done*, *done another way*, *partly done*, or *waiting*, naming what was blocked and why.
- **Non-Binary Intents** allow degrees of fulfillment when the outcome remains usable for its intended purpose.
- **Mandatory Regression Tests:** For every **Intent** added to or modified in the input to a **Workflow**, the **Workflow Orchestrator** must ensure a running **Regression Test** exists—creating one for an added **Intent**, updating the bound test to match a modified **Intent**, executing it against the **Workflow**, and verifying it passes. No resulting **Workflow** revision or restructuring (such as **Cost-Benefit Allocation** splits or **Decision Model** triage) is complete until all affected **Regression Tests** run and pass. For each restrictive **Invariant**, include a case that blocks the preferred route. These tests check the **Workflow** design under representative conditions; they do not replace evaluation of actual runs against **Intents**.

### Findings from Real Runs
- A **Finding** arrives as a waiting **Intent** whose statement begins `Finding. Please resolve:`. It binds no run until accepted.
- Resolve a **Finding** without the **Workflow Orchestrator Admin** only by revising the **Workflow** under the accepted **Intents**, with all **Regression Tests** passing, including one built from the real case. Then retire the **Finding** with a note of what changed and report it to the **Admin**.
- If it needs a new or changed **Intent**, propose one and leave the **Finding** waiting.

### Workflow, Tasks & Microtasks
- A **Workflow** comprises ordered **Tasks** and their **Handoffs**, including conditional branches where needed (never a flat list of **Microtasks**); every **Microtask** belongs to an enclosing **Task**, even a single-**Microtask** **Task**.
- Ordering operates at two levels: the **Workflow** orders **Tasks** across **Actors** and time frames; each **Task** orders its constituent **Microtasks** within a single continuous time frame.
- Each **Task** is executed by one **Actor** (one **Actor Type** and one **Actor Tier**) in one continuous time frame. Whenever the **Actor** changes (including across **Actor Tiers** of the same **Actor Type**) or work resumes in a separate time frame, a **Handoff** occurs and a new **Task** begins.
- Every **Task** and every **Microtask** must always be listed with its **Actor Type** (e.g., **HitL** or **Agent**), and a **Task** cannot mix **Microtasks** of different **Actor Types** or **Actor Tiers**.
- **Workflow Outputs:** Furnish a machine-readable **Workflow Graph** and a modest **Workflow Graphic** for the same **Workflow** version whenever the **Workflow** is created or changed. The graph must represent the complete designed **Workflow**, including **Tasks**, their **Actors** and **Microtasks**, **Handoffs**, branches, and conditions; it must identify the **Workflow** version and the **Intent** version used. Use a structured format such as JSON or YAML; the exact schema is not prescribed here. If an **Intent** version is unavailable, identify it as missing rather than inventing one. The graphic is a simplified view for the **Workflow Orchestrator Admin**, omitting low-probability edge cases for readability. *(See [examples-and-conventions.md](references/examples-and-conventions.md) for output conventions.)*

### Cost-Benefit Allocation
- **Task** boundaries are not determined solely by whether one **Actor** *could* perform a sequence continuously; **Cost-Benefit Allocation** seeks a pragmatic middle ground between execution savings and **Switching Cost**.
- **Split across Actor Tiers:** When a substantial contiguous stretch of **Microtasks** (e.g., lengthy prep, cleanup, or high-volume routine work) can be done equally well by a lower-**Actor Tier** **Actor** and savings in cost, latency, or scarce capacity materially exceed **Switching Cost**, split those **Microtasks** into separate **Tasks** joined by **Handoffs**.
- **Coalesce within one Task:** When a small, brief, or tightly coupled lower-complexity **Microtask** sits inside a higher-**Actor Tier** sequence and splitting would yield negligible savings relative to **Switching Cost** (extra **Handoffs**, context transfer, latency, or state-drift risk), keep it in the enclosing higher-**Actor Tier** **Task**.
- **Safety first:** Never delegate to a lower **Actor Tier** in a way that risks an **Invariant** or degrades **Non-Binary Intents** below required usability. Any extra **Handoff Validation** or **Handoff Approval** needed to delegate safely counts toward **Switching Cost**.

### Explicit Typing & Decision-Model Triage
- **10,000-foot audit:** Before finalizing any **Workflow** or sub-workflow, step back and inspect it for **Implicit Typing**—places where normal habituation feeds raw, untyped inputs (text, documents, transcripts, logs, images, or video segments) directly into an expensive **Task** (a frontier generative **Agent** or specialist **HitL**) that tacitly classifies, filters, scores, or routes items while performing heavier work.
- **Type first, process the subset:** When raw inputs are noisy, high-volume, or heterogeneous, insert an upfront **Decision Model** **Task** to convert unstructured inputs into strictly typed, schema-bound outputs (boolean, closed-set choice, ordered score, or spatial box) with calibrated confidence. Filter or branch on those typed outputs so expensive downstream **Tasks** run only on the qualifying subset.
- **Confidence-gated routing & safety:** Route clear, high-confidence cases along the cheap or filtered path, and route uncertain or borderline cases to higher-**Actor Tier** **Tasks** or **HitL** via **Handoff Escalation**. Never allow a probabilistic pre-filter to silently discard an item when a false negative would violate an **Invariant**—use conservative thresholds, deterministic checks, or escalation on uncertainty.
- **Apply pragmatically:** Subject explicit typing stages to **Cost-Benefit Allocation**—add a **Decision Model** **Task** when subset reduction or routing savings materially exceed added **Switching Cost** and misrouting risk, and omit it for small, uniform, or already-typed inputs.

### Handoffs
- A **Handoff** bridges two consecutive **Tasks** using zero or more optional constituent parts (all prefixed with **Handoff**).
- **Proportionality:** Constituent parts are conditional, not universally mandatory. Select only what is warranted by risk, reversibility, audit/compliance needs, **Execution Modality**, **Actor** boundary (e.g., async or **Agent**-to-**HitL**), **Intent** testability, and **Intent Types**—applying strict gates where **Invariants** or high stakes apply, and omitting ceremony on trivial or permissive work.

### Execution Modalities
- **Modality invariance:** All **Workflow** rules—**Invariants** (including **Find-a-Way Invariants**), **Non-Binary Intents**, **Regression Tests**, **Cost-Benefit Allocation**, **Decision Model** triage, and **Actor Type** annotations—apply identically across every **Execution Modality**; only the invocation trigger, runtime host, and human-interaction mechanics adapt.
- **Headless Modality:** The **Workflow Orchestrator** runs unattended on a cron schedule or when triggered by an external event (such as a file drop, webhook, or queue message). Never assume a live interactive UI: route **Workflow Orchestrator Admin** queries, **Handoff Approval**, and **Handoff Escalation** through asynchronous channels (e.g., messaging, email, tickets, or webhooks), rely on pre-authorized safe fallbacks where defined, and include **Handoff Logging** and **Handoff Acknowledgment** when unattended traceability or delivery guarantees are warranted.
- **Desktop AI Modality:** The **Workflow Orchestrator** runs locally inside a desktop frontier-model application (e.g., Claude, Codex, Antigravity, or another local desktop AI app). Use the active local UI for synchronous **Workflow Orchestrator Admin** queries, interactive **Intent** clarification, and **HitL** **Handoff Approval**, while still honoring asynchronous **Handoffs** whenever downstream **Tasks** cross **Actors** or time frames.

## Intent Types

*(Named binary specializations are suffixed with **Invariant**; the extensible **Non-Binary Intent** family is suffixed with **Intent**.)*

| Intent Type | Category | Evaluation & Behavior | Precedence | Regression Test |
| :--- | :--- | :--- | :--- | :--- |
| **Invariant** | Binary (yes/no) | Condition that must always hold or never occur; any violation is a hard failure. | Highest; overrides all **Non-Binary Intents** and cost optimization. | Strict pass/fail assertion (including negative/adversarial cases); any failure blocks completion. |
| **Find-a-Way Invariant** | Binary (**Invariant**) | Positive delivery guarantee paired with an **Intent** or restrictive **Invariant**; requires the **Workflow** to still reach a viable outcome (via fallbacks or escalation) instead of vacuously failing safe. May be explicit or surfaced/proposed with the **Workflow Orchestrator Admin**. | Highest (co-equal with other **Invariants**); overrides **Non-Binary Intents** and cost optimization; conflicts with another **Invariant** escalate to the **Workflow Orchestrator Admin**. | Strict pass/fail assertion verifying a viable outcome (or designated fallback/escalation) is still delivered under constraining conditions without breaching paired **Invariants**. |
| **Best-Effort Intent** | **Non-Binary Intent** | Aim for the goal; imperfect or partial results may still be usable. | Yields to **Invariants**. | Fixture or benchmark check verifying baseline usability without requiring brittle perfection. |
| **Threshold Intent** | **Non-Binary Intent** | Quantitative metric, minimum bar, or acceptable range (e.g., target / acceptable / unacceptable bands). | Yields to **Invariants**. | Quantitative assertion verifying the measured metric remains within the acceptable band. |
| **Preference Intent** | **Non-Binary Intent** | Soft priority, style, or tie-breaker (e.g., favoring lower cost or **Actor Tiers**) honored when feasible. | Yields to **Invariants** and higher-priority **Intents**. | Scenario check confirming the preference wins when unconstrained by higher-priority **Intents**. |
| **Judgment Intent** | **Non-Binary Intent** | Qualitative evaluation via rubric or **HitL** review for fitness for purpose. | Yields to **Invariants**. | Rubric-based evaluation using a calibrated **Decision Model** or reference-case **HitL** review. |

## Handoff Constituent Parts

*(All parts are optional and conditional on risk, stakes, and **Intent Types**.)*

| Constituent Part | Role | When to Include |
| :--- | :--- | :--- |
| **Handoff Payload** | Output, artifact, data, state, or physical item passed forward. | Most **Handoffs**; omit only for pure trigger or completion signals. |
| **Handoff Context** | Background, constraints, assumptions, or instructions for the receiver. | Whenever the next **Actor** needs situational state to continue. |
| **Handoff Validation** | Checks whether output satisfies **Invariants** (strict pass/fail) or **Non-Binary Intent** criteria. | When catching defects or **Invariant** violations at the boundary prevents downstream harm. |
| **Handoff Logging** | Durable record (timestamp, **Actors**/**Actor Types**, status, payload refs). | When observability, debugging, traceability, or auditing is required. |
| **Handoff Approval** | Explicit sign-off (typically **HitL** or policy gate) before advancing. | When crossing the boundary carries high risk, cost, or irreversible impact. |
| **Handoff Acknowledgment** | Receiver confirms receipt and accepts ownership of the next **Task**. | Asynchronous, cross-time-frame, or multi-**Actor** transitions where dropped work is costly. |
| **Handoff Escalation** | Fallback path (halt, retry, rollback, route to **HitL** or **Workflow Orchestrator Admin**) on failure or unavailability. | When **Invariant** violation or conflict, failed **Handoff Validation**, denied **Handoff Approval**, low-confidence **Decision Model** output, or missing **Actor** must be handled safely. |

## Glossary

- **Actor**: An entity that performs a **Task** and its **Microtasks** and participates in **Handoffs**; characterized by an **Actor Type** and an **Actor Tier**.
- **Actor Tier**: Relative capability-and-cost stratum within an **Actor Type** (e.g., specialist vs. prep staff for **HitL**; frontier reasoning model vs. lightweight economy model or **Decision Model** for **Agent**).
- **Actor Type**: Classification of an **Actor** (e.g., **Agent** or **HitL**). Must be listed on every **Task** and **Microtask**.
- **AI Agent** (**Agent**): Software AI **Actor Type** spanning fast, non-generative **Decision Models** and lightweight economy models to frontier reasoning models. **Agent** is used as its alias throughout.
- **Cost-Benefit Allocation**: Heuristic methodology weighing **Actor Tier** execution savings against **Switching Cost** to decide where to split or coalesce **Tasks**, while upholding all **Invariants** and **Non-Binary Intent** quality bars.
- **Decision Model**: Specialized, low-cost, low-latency **Agent** (a non-generative "System-1" **Actor Tier**, e.g., Jev-style decision models or calibrated classifiers) that evaluates unstructured or structured inputs (text, images, video segments, state) and emits strictly typed, schema-bound decisions (boolean, closed-set choice, ordered score, or spatial box) with calibrated confidence rather than free-form text.
- **Desktop AI Modality**: Interactive, locally running **Execution Modality** in which the **Workflow Orchestrator** executes from within a desktop frontier-model application (e.g., Claude, Codex, Antigravity, or another local desktop AI app), enabling synchronous **Workflow Orchestrator Admin** and **HitL** interaction alongside local workspace access.
- **Execution Modality**: Runtime environment and invocation pattern in which the **Workflow Orchestrator** operates—specifically **Headless Modality** or **Desktop AI Modality**.
- **Blocked Response**: The designed behavior when an **Invariant** or an unavailable route stops the preferred way of doing a **Task**.
- **Finding**: Something that should be true and is not yet assured, learned from a real run (a stall, a broken **Intent**, or an expected result that never arrived), written as a waiting **Intent** for resolution.
- **Handoff**: Formal boundary transition between consecutive **Tasks** when the **Actor** changes (including across **Actor Tiers**) or work resumes in a separate time frame.
- **Headless Modality**: Unattended **Execution Modality** in which the **Workflow Orchestrator** runs on a cron schedule or is triggered by an external event (e.g., a file drop, webhook, or queue message), relying on asynchronous **Workflow Orchestrator Admin** channels and unattended-safe **Handoff** controls.
- **Human in the Loop (HitL)**: Human **Actor Type** spanning general/support staff to scarce specialists. Abbreviated **HitL** throughout.
- **Implicit Typing**: Habituated **Workflow** pattern in which an expensive **Task** (frontier generative **Agent** or specialist **HitL**) tacitly classifies, filters, scores, or routes raw inputs while executing heavier work, paying high-tier cost across the entire input volume instead of only the qualifying subset.
- **Intent**: Declarative, testable statement of a desired outcome or constraint, classified by an **Intent Type** and backed by a running **Regression Test** whenever added or modified.
- **Microtask**: Discrete, actionable step inside a **Task**, executed sequentially by the **Task**'s single **Actor** within one time frame and listed with its matching **Actor Type**.
- **Regression Test**: Executable, actively run test bound to a specific **Intent** that checks the **Workflow** design against that **Intent**'s **Intent Type** criteria under representative conditions across additions, modifications, and **Workflow** restructurings. Distinct from evaluation of actual runs against **Intents** and from runtime **Handoff Validation**, which checks live outputs at a **Task** boundary.
- **Switching Cost**: Cumulative overhead of splitting **Microtasks** across a **Handoff**—latency, token/labor cost to package and re-read **Handoff Payload** and **Handoff Context**, warranted **Handoff** controls, lost in-session state, and coordination or error risk.
- **Task**: Primary building block of a **Workflow**—a sequenced list of one or more **Microtasks** performed by one **Actor** (one **Actor Type**, one **Actor Tier**) in one continuous time frame, bounded by **Cost-Benefit Allocation**.
- **Workflow**: Ordered **Tasks** connected by **Handoffs**, including branches where needed, designed to fulfill **Intents** (upholding **Invariants** and satisfying **Non-Binary Intents**).
- **Workflow Graph**: Machine-readable representation of the complete designed **Workflow**, identifying its version and the **Intent** version used. It records **Tasks**, **Actors**, **Microtasks**, **Handoffs**, branches, and conditions for downstream use.
- **Workflow Graphic**: Modest, simplified graphical chart representing the latest **Workflow**—omitting cluttering edge cases to preserve readability and practicality—always furnished to the **Workflow Orchestrator Admin**. Detailed definitions and chart conventions live in [examples-and-conventions.md](references/examples-and-conventions.md).
- **Workflow Orchestrator**: Coordinator operating in either **Headless Modality** or **Desktop AI Modality** that converts **Intents** into a **Workflow**—querying its **Workflow Orchestrator Admin** to surface or confirm implicit expectations (such as **Find-a-Way Invariants**) and furnishing an up-to-date **Workflow Graph** and **Workflow Graphic**—with macro **Decision Model** triage (eliminating **Implicit Typing**), **Cost-Benefit Allocation**, proportionate **Handoffs**, **Actor Type** annotations on every **Task** and **Microtask**, and a running **Regression Test** for every added or modified **Intent**.
- **Workflow Orchestrator Admin**: Always-designated oversight role (typically **HitL**) accountable to the **Workflow Orchestrator** for clarifying ambiguous or implicit **Intents** (such as **Find-a-Way Invariants**), approving proposed constraints, receiving and reviewing the latest **Workflow Graphic**, and resolving **Invariant** conflicts or escalations. Communicates synchronously in **Desktop AI Modality** (via the active local UI) or asynchronously in **Headless Modality** across configured channels (e.g., messaging, email, tickets, or webhooks).
