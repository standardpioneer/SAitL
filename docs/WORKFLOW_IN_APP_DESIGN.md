# Design: The Workflow in the Companion App

**Status:** built in dF4cf; no instance has it yet. The record is described in [WORKFLOW_FORMAT.md](WORKFLOW_FORMAT.md).

## Goal

The app shows the Orchestrator's workflow, and only that. Today's Flow chart tab has a model invent a flow from the intents, so it can disagree with the workflow.

The first workflow record is the [sp-sales trial](../instances/sp-sales/workflow/README.md).

## Proposed

| Topic | Proposal |
|---|---|
| Record | The trial's `workflow.json`: tasks, who does each, handoffs, decisions, and the id and revision of every intent it was designed from. To be written up as `WORKFLOW_FORMAT.md`, the contract beside [INTENT_FORMAT.md](INTENT_FORMAT.md). |
| Storage | D1. Every version is kept, because a run must be able to name the workflow it used. The app numbers the versions. |
| Saving | The Orchestrator sends the record to `PUT /api/workflow`. From the desktop it uses the instance running locally, which reads and writes the same data as the deployed app. |
| Checks on save | Refused, leaving the last version in place, if a handoff names a missing task, an outcome has no path, a task cannot finish, or an active intent is served by no task. |
| Drawing | Plain code in the browser, from the record. No model. |
| Detail | Selecting a task shows who does it, its steps and the intents it serves. |
| Behind the intents | The tab lists intents added, changed or retired since the design. It compares ids and revisions, not the collection version, which the smoke test also raises. |
| Removed | The model-drawn chart, its "Draw again" button and `/api/flowchart`. |

The code goes in dF4cf. An instance gets it by being re-created and deployed again.

## Not in this step

- Running the workflow, or recording runs.
- Running the Orchestrator from the web app.
- Running the design tests in the app. They stay with the Orchestrator.

## Decided

- **The chart is shown by stage** (2026-12-27): the stages as a row of boxes in order (linking them with lines drew a tangle), then the tasks of the one selected, with the person's own tasks highlighted. The record gains a `stage` for each task, and the save check refuses a task without one.
- **A saved version is current at once** (2026-12-27). It does not wait for acceptance. Earlier versions are kept.
- **The tab shows when the version was saved and what changed** from the one before: tasks added, changed or removed.
- **The Orchestrator's questions stay out of the app** for now (2026-12-27). They are answered in the desktop conversation.
