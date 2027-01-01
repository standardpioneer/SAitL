# SAitL Architecture

## Harness Neutrality

Nothing in SAitL requires or assumes Claude Code or any other particular desktop AI app.

It must work for any bootcamp student, or anyone who finds it on GitHub, with the app they choose. `.agents/` is the source of rules and skills; folders for one app, such as `.claude/`, are optional extras that point to it. A model that the product itself calls is a separate choice from the desktop app.

## Current Component Boundaries

SAitL keeps intent, workflow design, and supervision distinct:

- **Intent collection:** The Companion App Admin panel is the only place to create or update intents. Each creation or update is reviewed for declarative "what", rather than implementation "how", before acceptance. Accepted intents are stored in Cloudflare D1 and made available to the Workflow Orchestrator and Supervising Agent. Changes to accepted intents flow one way from the Admin panel; neither agent directly changes them. Agents may add findings, which are not accepted intents (see Findings).
- **Workflow Orchestrator:** An independently developed capability that reads accepted intents and designs or revises a workflow. It produces both a machine-readable workflow graph and a graphical view of the same workflow. The graphical view may simplify the graph for readability. It may propose intent clarifications, but accepted intent changes go through the Admin panel.
- **Supervising Agent:** Reads the intent collection and the workflow as distinct inputs. Its primary responsibility is to evaluate every workflow run against every intent in the version used for that run, then handle failures and operational housekeeping. It does not own the intent collection or design the workflow.

The intent collection, workflow, and run records must support version references: a workflow identifies the intent version it was designed against, and a run identifies the workflow and intent versions used. The versioning mechanism and graph schema remain to be designed. The Companion App's flow chart is a first, provisional graph that records its intent version; it is not the Workflow Orchestrator.

## Findings: What Real Runs Teach

A finding is something that should be true and is not yet assured, learned from a real run: a stall, a broken intent, or an expected result that never arrived. To keep one list for the Admin, a finding is written as an intent whose statement begins `Finding. Please resolve:`. The record format is in [docs/INTENT_FORMAT.md](../../docs/INTENT_FORMAT.md).

- An intent is `active`, `waiting`, or `retired`. A finding arrives as `waiting`: visible in the Admin panel, but binding no run.
- The Supervising Agent writes findings; a person may also write one by hand. A stalled run may be unable to report itself, so something separate from the run must notice a missing result.
- Every real stall is recorded. Repeats are counted on the existing finding rather than added again.
- The Workflow Orchestrator may resolve a finding unattended only by revising the workflow under the accepted intents, with every regression test passing, including a new one built from the real case. It then retires the finding with a note of what it did.
- Anything that needs a new or changed intent waits for the Admin. Unanswered findings change no accepted intent.
- When intents conflict, avoiding unrecoverable failure outranks running unattended: stop at that step and call the Admin, while unaffected work continues.

## Operational Boundary

Do not use SAitL for life-critical systems or systems with zero failure tolerance.

## Phase 1 Companion App Source

- Use the latest published default-branch revision of [dF4cf](https://github.com/datafundamentals/dF4cf) when creating a Companion App. Record the exact source commit with the new instance. If the published revision cannot be obtained, report the failure rather than silently using an older copy.
- Create an independent app instance under `instances/<name>/` that can evolve on its own; its history is kept in the SAitL repository. Do not use a live symlink to the dF4cf checkout or automatically pull later upstream changes into an existing instance.
- Preserve the pnpm workspace packages, lockfile, and build tooling needed by the app. A smaller export is acceptable only when its required dependencies and tooling have been verified.
- Configure and verify the instance's own deployment, access, and storage settings before deploying or changing remote resources. Do not reuse the template's existing environment or resources by accident.

## Two Kinds of Testing

- **Workflow regression tests** belong to the Workflow Orchestrator. They check whether the workflow design can satisfy the intents under representative conditions and catch regressions when the workflow changes.
- **Run evaluation** belongs to the Supervising Agent. It checks actual execution and results against every intent in the version used for each run. Checks on individual tasks or handoffs may contribute to this evaluation.

For example, a workflow regression test might check that a briefing workflow routes to an approved fallback when current figures cannot be verified. A run evaluation might find that an actual briefing nevertheless published a figure that was incorrectly marked verified. Passing the former does not prove that every real run will succeed.

## Previous Design (Temporary Reference)

The material below predates the boundaries above and is retained temporarily for the refactor. It is not authoritative where it conflicts with the current boundaries, and its implementation details and claimed guarantees require re-evaluation before use. In particular, do not follow its instructions assigning intent ownership or workflow compilation to the Supervising Agent.

## Executive Summary

This architecture provides a deterministic engineering workflow for building, scaling, and maintaining autonomous AI agent systems over long production lifecycles. It addresses a primary failure mode in enterprise agent deployment: while launching a simple prototype agent is straightforward, evolving that agent to handle hundreds of real-world edge cases, domain rules, and negative constraints typically causes the system to collapse under prompt bloat, silent state drift, and unmanageable file or data entropy.

The workflow resolves this by enforcing a **Test-Driven Development (TDD) inversion** split into two strictly isolated roles:

* **The Supervising Agent (Recursive Self-Improvement / Specification Compiler):** The single source of truth for system intent. All requirements, failure modes, and negative constraints enter exclusively through this layer, which compacts, weights, and compiles them into a formal acceptance test harness prior to execution.
* **The Inner Loop (Stateless Execution Runner):** A disposable worker running inside an ephemeral sandbox. It executes tasks against the compiled harness with zero write access to system specifications or production state until its output clears automated acceptance gates.

By prohibiting direct modifications to the execution layer and forcing all evolution through the Supervising Agent’s compiler, organizations can scale an agent from an initial prototype to 100x its original operational complexity without losing reliability, introducing regressions, or accumulating workspace clutter.

---

## Architectural Motivations

Autonomous software systems fail over extended lifecycles due to four structural problems:

* **Iterative Scope Expansion:** An initial specification inevitably grows into dozens of unstated edge cases, negative constraints, and failure modes once concrete outputs are observed. Appending these discoveries to flat prompts or instruction files degrades model attention and introduces silent contradictions.
* **Fragility of Binary Rules:** Enforcing strict pass/fail logic across all operational heuristics causes autonomous execution loops to stall or enter infinite retry cycles. Systems require a distinction between non-negotiable boundaries and weighted quality trade-offs.
* **Out-of-Band State Drift:** Allowing direct manual edits or hotfixes to execution agents creates divergence between the system's documented intent and its actual runtime behavior.
* **Unbounded Workspace Entropy:** High-speed autonomous iteration generates redundant files, orphaned data, and dead code unless the execution environment enforces strict isolation and garbage collection.

To solve these issues, the architecture enforces **strict unidirectional ingress**. All system intent, constraints, and error corrections enter exclusively through the Supervising Agent’s intent ledger, while the Inner Loop worker attempts to pass the resulting compiled harness.

---

## System Architecture and Storage Layout

The Supervising Agent stores intent as atomic, version-controlled records rather than a single monolithic prompt file.

```text
supervising-agent/
├── core-invariants.yaml        # Layer 1: Hard binary circuit breakers (max 5 rules)
├── entries/                    # Layer 2 & 3: Append-only atomic intent records
│   ├── 001-intent-initial.md
│   ├── 002-wcpgw-constraint.md
│   └── 003-negative-pattern.md
├── regression-fixtures/        # Representative inputs for regression testing
│   └── case-01.json
└── compiled/                   # Generated execution and evaluation harnesses
    └── harness-v1.json
```

Each file in `entries/` uses structured metadata headers to support automated filtering and lifecycle management:

```yaml
---
id: "002"
type: "wcpgw"                 # intent | wcpgw | negative-pattern | edge-case
layer: "policy"               # invariant | policy | scar
weight: 4                     # 1 (observational) to 5 (blocking)
status: "active"              # active | deprecated | compacted
supersedes: []                # IDs of prior entries replaced by this record
---
Plain-language specification of the requirement, failure mode, or anti-pattern.
```

* **Layer 1 (Core Invariants):** Irreducible system boundaries (e.g., security, tenant isolation, data integrity). Violations trigger an immediate halt.
* **Layer 2 (Domain Policies):** Generalized operational heuristics and weighted quality criteria.
* **Layer 3 (Tactical Scars):** Specific edge cases and rejected output patterns captured from recent runs.

---

## Prescriptive Implementation Sequence

Execute the following sequence to build, run, and evolve the system. Direct modification of the Inner Loop runner or its outputs is prohibited; all adjustments must enter at Step 1 or Step 2.

### Step 1: Define Core Invariants and Initial Intent
1. Create `core-invariants.yaml` containing three to five hard binary assertions that the system must never violate.
2. Create the baseline specification record (`001-intent-initial.md`) in `entries/` with `layer: "policy"` and `weight: 5`.
3. Populate `regression-fixtures/` with representative input payloads used to verify future specification updates.

### Step 2: Ingest New Constraints and Failure Signals
Whenever an output reveals a missing requirement, an edge case, or an undesirable pattern:
1. Submit a raw description of the issue to an **Ingest Agent**.
2. The Ingest Agent parses the active `entries/` index, checks for direct logical conflicts, and writes a new sequential Markdown file into `entries/` with `layer: "scar"` and an assigned `weight` (1–5).
3. If the new entry conflicts with `core-invariants.yaml`, halt ingestion and require human resolution before proceeding.

### Step 3: Compact and Recompile the Intent Ledger (RSI Phase)
Before executing a task, run the **Recursive Self-Improvement (RSI) Compiler** to mutate the system's operating specification:
1. **Compaction:** When active `scar` entries exceed a set threshold (e.g., 10 records), synthesize them into one or two generalized `policy` entries and mark the raw scars as `status: "compacted"`.
2. **Deprecation:** Mark entries whose underlying architectural assumptions no longer apply as `status: "deprecated"`.
3. **Premise-Collapse Check:** Calculate conflict density between active entries and `core-invariants.yaml`. If exceptions exceed 20% of core invariants, halt compilation and generate clean-slate architectural alternatives for human selection.
4. **Harness Generation:** Compile all active records into `compiled/harness-vN.json`, separating:
   * **Hard Assertions:** Deterministic checks (schemas, linters, security rules) derived from `core-invariants.yaml` and `weight: 5` entries.
   * **Weighted Rubrics:** Scored evaluation criteria (1–5 scale) derived from `weight: 1–4` entries.
5. **Regression Check:** Validate `harness-vN.json` against `regression-fixtures/` to confirm new rules do not break established baseline behaviors.

### Step 4: Execute the Inner Loop in an Ephemeral Sandbox
1. Provision an isolated, stateless runtime environment (e.g., an ephemeral container, isolated worker, or temporary Git worktree) containing only the input payload and `compiled/harness-vN.json`.
2. Execute the task within the sandbox. The execution worker has no write access to `supervising-agent/` or canonical production storage.
3. Run the deterministic **Hard Assertions** against the generated artifacts. If any assertion fails, trigger an internal retry up to a fixed limit.
4. Run an isolated evaluator against the **Weighted Rubrics** to produce a composite quality score.

### Step 5: Enforce the Promotion Boundary
1. **Pass Condition:** If all Hard Assertions pass and the composite Weighted Rubric score meets the acceptance threshold (e.g., >= 80% with no individual criterion scored at 1), promote the validated output artifacts to canonical storage and destroy the sandbox.
2. **Fail Condition:** If the Inner Loop exhausts its retry budget without clearing the gate, destroy the sandbox immediately so no partial files persist, and route the structured failure log back to **Step 2** as a new signal for the Supervising Agent’s next cycle.

### Step 6: Run Periodic Entropy Reduction
After every three to five successful promotions, execute a dedicated consolidation pass on canonical storage to deduplicate records, prune obsolete files, and synchronize system documentation with current active policies.

---

## Anticipated Outcomes

* **Elimination of Configuration Drift:** Because the Inner Loop is stateless and compiled strictly from the Supervising Agent’s intent ledger, runtime behavior remains synchronized with documented requirements across arbitrary numbers of iterations.
* **Graceful Scaling of Complexity:** Periodic compaction prevents prompt bloat and context degradation as edge cases accumulate from single digits into the hundreds.
* **Predictable Convergence:** Replacing binary pass/fail heuristics with weighted rubrics allows autonomous workers to make steady, measurable progress without stalling on minor stylistic or secondary trade-offs.
* **Zero Workspace Pollution:** Ephemeral sandboxes and strict promotion gates ensure that failed experiments and intermediate scratch files never accumulate in production environments.
* **Full Auditability and Rollback:** Atomic, version-controlled intent entries allow operators to bisect behavioral regressions to the exact constraint change that introduced them.
