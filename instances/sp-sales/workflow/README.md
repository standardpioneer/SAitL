# sp-sales workflow, trial 1

A first run of the [Workflow Orchestrator skill](../../../.agents/skills/workflow-orchestrator/SKILL.md) on `sp-sales`. A draft, saved to the deployed app as version 4. Format: [WORKFLOW_FORMAT.md](../../../docs/WORKFLOW_FORMAT.md).

| File | What it is |
|---|---|
| `workflow.json` | The workflow: tasks, who does each, and handoffs. The only design. |
| `chart.mmd` | Drawn from it by `draw.mjs`. Slanted boxes (yellow) are yours; hexagons are a decision model. |
| `workflow.test.mjs` | One design test per intent, plus checks that nothing dead-ends. |

The tests check the shape of the design, not the behavior of a real run. Intent text stays in the app; this record names each intent by id, title and revision.

## Decided

- **No agent sends anything to a buyer or client without approval,** routine follow-ups included (2026-12-27). Restrictive for now; expected to loosen. Not yet an intent: to bind future designs, add it in the Admin tab as "Must always or never": *No message reaches a buyer or client without my approval.*
- **An unanswered approval is reminded about, and keeps waiting** (2026-12-27). The daily briefing lists it; nothing is sent by default. To add in the Admin tab as "If blocked, still deliver": *An unanswered approval is raised again in the daily briefing until I decide.*
- **A deal is stalled after 5 business days of silence** (2026-12-27), whether the buyer's or yours on an approval.
- **When capacity is short, the agent brings options** (2026-12-27): later dates or smaller scope. The Admin picks one or turns the work down.
- **A referral request is drafted when a milestone is finished** (2026-12-27). Praise alone does not trigger it.

## Questions for the Admin

None open.

## Found along the way

- Nothing tells the workflow when a milestone is finished; that has to come from whatever runs delivery, or from you.

- The dashboard and daily briefing are intents, but the app has no dashboard yet.
- The app's intent version also rises when the smoke test runs, so it can change while no intent does.
