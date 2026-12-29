# Phase 2 Status, 2026-12-28

Where Workflow Orchestration stands from the human's side (HitL), and what to expect to come back to. A snapshot: check the apps and code before relying on it.

Phase 2 is good enough to start Phase 3. It is not finished.

## What you can do today

1. Declare or change intents in an app's **Admin** tab.
2. Ask a session to run the [Workflow Orchestrator skill](../.agents/skills/workflow-orchestrator/SKILL.md) on that instance.
3. Answer its questions, one at a time.
4. See the result in the app's **Workflow** tab, by stage, with your own tasks highlighted and the changes since the last version.
5. When intents change, the tab says the design is behind. Ask for a revision.

## The three instances

| Instance | Saved version | Intents | Tasks | Yours |
|---|---|---|---|---|
| [`sp-sales`](../instances/sp-sales/workflow/README.md) | 4 | 23 | 44 | 14 |
| [`sp-finance`](../instances/sp-finance/workflow/README.md) | 3 | 21 | 55 | 18 |
| [`sp-marketing`](../instances/sp-marketing/workflow/README.md) | 4 | 23 | 59 | 11 |

Each one's README lists what you decided and what was assumed. All three are still marked as drafts.

## What these three showed

- The loop works: intents, questions, a workflow you can see, a revision when an intent changes.
- Designing one instance turns up problems in another: a wrong instance name, a handoff nobody received, two sides asking the same client for a referral.
- Most fixes were intent wording, which you can make yourself in the Admin tab.

## What to expect to come back to

### Not yet proven

- **A fresh session.** All three were designed in one long session, leaning on earlier decisions. Nobody has seen a new session get a good result from the skill and [its notes](../.agents/skills/workflow-orchestrator/references/notes-from-first-runs.md) alone.
- **Someone else as Admin.** One person has answered all the questions.
- **Real runs.** Nothing carries a workflow out. The design tests check its shape only, and no finding has come back from real use.
- **Retiring an intent.** Adding and changing were tried.

### Clumsy

- **Saving a revision.** Edit the files, start the instance locally, send the record to `PUT /api/workflow`. The script used was temporary and is not in the repository.
- **Tests and chart drawing are copied** into each instance's `workflow/` folder, so a fix to one does not reach the others.
- **Intents are pasted one at a time.** When a design needs wording from you, it goes through the conversation.
- **Reading a large workflow.** By stage helps; 59 tasks is still a lot.

### Designed, but nothing does it yet

- Handoffs between instances (marketing to sales, sales to finance, marketing reading sales' referral list). There is no mechanism between the apps.
- Dashboards, daily briefings and approval queues, which the intents ask for.
- Sending, publishing, bank feeds and the other outside connections.

### Waiting on you, when you like

- `sp-sales`: two rules you decided are not intents yet: *No message reaches a buyer or client without my approval* and *An unanswered approval is raised again in the daily briefing until I decide*. Its README has the wording and types. Until then a redesign need not keep them.
- Assumed numbers to confirm: the 90 days between referral asks is now an intent but was proposed for you; a stalled deal is 5 business days; the finance reserve is 3 months; your marketing time is $100 an hour; the marketing budget cap is $0.

## Phase 1 and dF4cf

Phase 1 leftovers are in [Phase 1 status](PHASE_1_STATUS_261227.md). Its item 7 (flow chart dead ends) no longer applies: the Workflow tab replaced the flow chart. Expect Phase 3 to turn up more work in Phase 1, Phase 2 and dF4cf.

## Next

Phase 3, local testing, in a new session. Suggested first slice, in `sp-marketing`: you drop in a memo, it drafts, checks the voice and asks for your approval. It needs nothing from the other instances and sends, publishes and spends nothing. You supply a memo and a short voice guide.

Settle early: running an instance locally still uses its live storage, so test data needs keeping apart.

## Since this was written

2026-12-29: `sp-marketing` was copied, with its data, to `df-marketing`, published at `https://df-marketing.datafundamentals.com` as a canonical generic design. `sp-marketing` still exists until the Admin removes it. How to copy: [saitl-setup](../.agents/skills/saitl-setup/SKILL.md#copy-or-move-an-instance).
