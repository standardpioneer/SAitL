# Intent Format

Status: draft 1. The Admin panel reads and writes it, and the flow chart reads the active intents. No Workflow Orchestrator or Supervising Agent does yet. The panel offers three of the six types.

This is the contract between the Companion App Admin panel, which keeps intents, and the Workflow Orchestrator and Supervising Agent, which read them. It defines the data, not the screens or the database tables.

## Intent

| Field | Required | Meaning |
|---|---|---|
| `id` | Yes | Stable for the life of the intent. Never reused. |
| `revision` | Yes | Starts at 1 and rises with every edit. Earlier revisions are kept. |
| `status` | Yes | `active`, `waiting`, or `retired`. |
| `type` | When `active` | One of the Workflow Orchestrator's intent types: `invariant`, `find-a-way-invariant`, `best-effort`, `threshold`, `preference`, `judgment`. |
| `statement` | Yes | What should be true, in plain language. |
| `reason` | No | Why: the "because" behind the statement, or the reason for this edit. |
| `relatedTo` | No | IDs of intents this one belongs with, such as the rule a Find-a-Way Invariant protects. |
| `author` | Yes | The signed-in person, or the agent that wrote it. |
| `date` | Yes | When this revision was written. |

Retiring hides an intent from new runs without erasing it, and it can be restored.

## Finding

A finding is an intent with `status: waiting`, a statement beginning `Finding. Please resolve:`, and these extra fields:

| Field | Required | Meaning |
|---|---|---|
| `finding.runId` | If known | The run it came from. |
| `finding.intentVersion` | If known | The intent collection version that run used. |
| `finding.workflowVersion` | If known | The workflow version that run used. |
| `finding.wished` | No | What the person wished had happened. Often blank. |
| `finding.count` | Yes | How many times it has happened. |
| `finding.resolution` | When retired | What was done about it. |

Resolving a finding means one of: the Admin turns it into an active intent (rewording it as a "what"), the Workflow Orchestrator fixes the workflow and retires it, or the Admin retires it.

The "what, not how" review applies when something becomes `active`, not to a finding's description of what happened.

## Collection

The collection has one version number. It rises with every change to the set of active intents. Adding or recounting a waiting finding does not change it, because findings bind no run.
