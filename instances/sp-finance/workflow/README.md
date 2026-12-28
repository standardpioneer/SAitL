# sp-finance workflow

Designed with the [Workflow Orchestrator skill](../../../.agents/skills/workflow-orchestrator/SKILL.md) on 2026-12-28. A draft, saved to the deployed app as version 3. Format: [WORKFLOW_FORMAT.md](../../../docs/WORKFLOW_FORMAT.md).

| File | What it is |
|---|---|
| `workflow.json` | The workflow. The only design. |
| `chart.mmd` | Drawn from it by `draw.mjs`. |
| `workflow.test.mjs` | One design test per intent, plus checks that nothing dead-ends. They check the design's shape, not a real run. |

## Decided

- **Nothing is sent to a client without approval,** payment reminders included (2026-12-28). The receivables intent says "automated gentle reminders": they are drafted automatically and sent once approved.
- **The minimum operating reserve is three months of costs** (2026-12-28).
- **Every expense needs a receipt,** whatever the amount (2026-12-28).
- **The tax reserve is only shown as set aside;** nothing is moved to another account (2026-12-28).
- **Every refund needs your approval,** and you issue it (2026-12-28). No refund counts as routine.

## Assumed until you decide

- Agents never move money, file or release pay. You do.
- An unanswered approval is raised again in the daily briefing (your choice for `sp-sales`).

## Questions for the Admin

None open.

## The handoff from sp-sales

Settled 2026-12-28: the sales intent now names `sp-finance`, and the finance intent "Engagement Intake from Sales" covers receiving, confirming and the deposit.

The sales intent also sends the client, payment terms, cancellation rules and deposit amount.
