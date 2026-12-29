# df-marketing workflow

A canonical, generic marketing design, kept as a starting point. It was made as `sp-marketing` and copied here on 2026-12-29; its history and intents still use that name where they did. `sp-sales` and `sp-finance` in the intents stand for "the sales instance" and "the finance instance".

Designed with the [Workflow Orchestrator skill](../../../.agents/skills/workflow-orchestrator/SKILL.md) on 2026-12-28, from intent version 34. A draft, saved to this instance as version 5 (versions 1 to 4 were saved as `sp-marketing`). Format: [WORKFLOW_FORMAT.md](../../../docs/WORKFLOW_FORMAT.md).

| File | What it is |
|---|---|
| `workflow.json` | The workflow. The only design. |
| `chart.mmd` | Drawn from it by `draw.mjs`. |
| `workflow.test.mjs` | One design test per intent, plus checks that nothing dead-ends. They check the design's shape, not a real run. |

## Decided

- **A lead goes to `sp-sales` as soon as they ask about work** (2026-12-28). Downloads and casual replies stay with marketing.
- **A paid campaign is paused before it passes the cap,** without asking (2026-12-28). Restarting needs approval.
- **The budget cap is $0 until you set one** (2026-12-28).
- **Your time is priced at $100 an hour** (2026-12-28).
- **Only sales asks a current client for a referral** (2026-12-28). Marketing asks past clients and stalled leads, skipping anyone asked in the last 90 days and a follow-up never repeats the ask. Now the intent "One Referral Ask". If it cannot read `sp-sales`, it asks nobody.

## Assumed until you decide

- Every message to a lead or client needs approval, as decided for `sp-sales`.
- An unanswered approval is raised again in the daily briefing, and nothing is sent.

## Questions for the Admin

None open.

## The handoff to sp-sales

Each side now has an intent for it (2026-12-28): marketing hands over and waits for receipt; sales captures the lead, keeps its source channel and confirms.
