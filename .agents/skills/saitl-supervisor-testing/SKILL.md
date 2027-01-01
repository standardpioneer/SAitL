---
name: saitl-supervisor-testing
description: Draft skill for building the SAitL Supervisor and testing runs locally. Use it too for any work done for the Admin from a desktop AI app in Phase 3.
---

# SAitL Supervisor and Local Testing

**Status: Draft.** This skill records initial requirements, not a complete building or testing procedure. Tell the user it is incomplete; do not claim those tasks are complete on its basis.

## Intended Scope

- **Phases 1 and 3:** Build the Supervisor and help test actual runs against intent locally.

Follow the [SAitL architecture](../../rules/saitl_architecture.md), including the distinction between workflow regression tests and evaluation of actual runs.

## Initial Requirements

- Before doing something for the Admin from the desktop, or asking them to, say whether it is truly a one-time Phase 3 necessity. If it may not be, propose it as an intent for the Companion App's UI. This happens often and is easy for both the Admin and the harness to miss, so treat it as high priority.
- Build the Supervisor to receive the intent collection and workflow as distinct inputs, without owning intent changes or workflow design.
- For each run, evaluate actual execution and results against every intent in the version used for that run. Record which intent and workflow versions were used.
- Treat an invariant violation as a hard failure. Evaluate non-binary intents using appropriate measures or judgment, including human review where needed.
- Support local testing in a desktop AI environment and, eventually, local Cloudflare OS. Use representative inputs and inspect actual results, not just workflow-design regression tests.
- Include the non-AI apps people use to provide inputs or consume results, not just the agents themselves.
- Identify missing inputs or other prerequisites before testing where possible. Report failures, missing evidence, and intents that could not be evaluated; do not present an incomplete evaluation as a pass.

The Supervisor implementation, local runtime setup, and evaluation methods still need to be designed and tested.
