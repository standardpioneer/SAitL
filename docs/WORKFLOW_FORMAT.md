# Workflow Format

The record the Workflow Orchestrator saves and the Companion App draws, beside [INTENT_FORMAT.md](INTENT_FORMAT.md). One JSON object. [Example](../instances/sp-sales/workflow/workflow.json).

## Fields the app needs

| Field | What it holds |
|---|---|
| `intentVersion` | The intent collection version it was designed from. |
| `intents` | An object of short keys, each `{id, revision, title}`, as the intent stood at design time. |
| `stages` | `[{id, title}]`, in the order they are shown. About six. |
| `tasks` | 1 to 200, described below. |
| `handoffs` | `[{from, to, when?, rare?}]`. `when` names an outcome of `from`; `rare: true` leaves it out of the chart. |

A task:

| Field | What it holds |
|---|---|
| `id` | Letters, digits, `_` or `-`. Unique, and kept across versions so changes can be shown. |
| `title`, `stage` | What it is called, and the id of its stage. |
| `actorType`, `actorTier` | `HitL` or `Agent`, and the tier. `HitL` tasks are highlighted. |
| `microtasks` | `[{text, actorType}]`, in order. |
| `intents` | Keys into `intents` that this task serves. |
| `entry` | What starts the workflow here, on starting tasks only. |
| `end` | How a run that finishes here turned out, on finishing tasks only. |
| `outcomes` | The possible results. Each needs exactly one handoff with a matching `when`. |
| `graphic` | `false` leaves the task out of the chart. |

Anything else (handoff parts, decisions, defaults) is stored and returned unchanged.

## Saving

`PUT /api/workflow` with the record as the body, on the instance running locally. The app numbers the version and keeps every earlier one. It is current at once.

It is refused, and the last version stays, if:

- a handoff names a missing task, or an outcome has no single path;
- a task leads nowhere or can never finish, or no task has `entry`;
- a task has no known stage;
- an active intent is served by no task;
- it is larger than 500,000 characters.

`GET /api/workflow` returns `{latest, previous}`, each `{version, savedAt, savedBy, record}` or `null`.
