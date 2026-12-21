---
name: saitl-operations
description: Draft skill for debugging and improving triggered and unattended SAitL operation.
---

# SAitL Operations and Improvement

**Status: Draft.** This skill records initial requirements, not a complete operations procedure. Tell the user it is incomplete; do not claim these capabilities are implemented on its basis.

## Intended Scope

- **Phases 5–6:** Help debug triggered runs and develop unattended monitoring, recovery, and improvement.

Follow the [SAitL architecture](../../rules/saitl_architecture.md).

## Initial Requirements

- In Phase 5, set up and debug scheduled or event-triggered runs. Inspect actual runs and report failures or missing evidence before treating unattended operation as ready.
- In Phase 6, support unattended monitoring, recovery, and cleanup, with progress accessible to the people managing or using the process. Escalate when human input is needed.
- When a run is blocked on a human-supplied input, identify what is missing and why it is needed, and request it from the appropriate person. Avoid repeated attempts that cannot succeed while waiting.
- Develop improvements against the declared intents. Route proposed intent changes through the Companion App Admin panel and workflow changes through the Workflow Orchestrator.
- Keep run evaluation distinct from workflow regression testing, and preserve the intent and workflow version references needed to diagnose a run.

The triggering, monitoring, recovery, and improvement mechanisms still need to be designed and tested.
