---
name: saitl-workflow-integration
description: Draft skill for connecting the SAitL intent collection, Workflow Orchestrator, and Supervisor.
---

# SAitL Workflow Integration

**Status: Draft.** This skill records initial requirements, not a complete integration procedure. Tell the user it is incomplete; do not claim integration is complete on its basis.

## Intended Scope

- **Phases 1–2:** Connect the Admin-panel intent collection and the independently developed Workflow Orchestrator to the Supervisor.

Follow the [SAitL architecture](../../rules/saitl_architecture.md). Reuse the [Workflow Orchestrator skill](../../../tempWorkflowOrchestrator/skill.md) rather than duplicating its workflow-design rules.

## Initial Requirements

- Support intent creation and updates through the Companion App Admin panel. Review each entry for "what", not "how"; when the intended outcome is unclear, request clarification instead of silently changing its meaning.
- Make accepted intents available to both the Orchestrator and Supervisor. Direct proposed intent changes back through the Admin panel; neither agent directly changes accepted intents.
- When accepted intents change, arrange for the Orchestrator to revise the workflow and produce both the machine-readable graph and its graphical view. Make the workflow available to the Supervisor separately from the intents.
- Preserve references connecting the workflow to its intent version and each run to the workflow and intent versions used. Surface missing versions, failed workflow tests, or unavailable components rather than reporting integration as complete.

The connection mechanisms, versioning implementation, and workflow graph schema still need to be designed and tested.
