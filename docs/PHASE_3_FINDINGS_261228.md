# Phase 3 findings, 2026-12-28

Local testing of the `sp-marketing` content path: memo, draft, voice check, your approval.

**Abandoned 2026-12-28, before any run.** The Admin will start over with a completely different set of intents, possibly reusing many ideas from `sp-marketing`.

In the Admin's words: "The problem was with the canonical marketing workflow design. When I started looking at the workflow itself, rather than the fact that it had been created successfully - which was superb! - I realized that our own company's workflow would have to be dramatically different in order to succeed."

What this suggests (the session's reading, not the Admin's):

- Creating the workflow worked. The mismatch was between a canonical marketing design and how this company needs to work.
- It could happen again if the next intents start from a standard set. Passing design tests would not show it, because they check the workflow against the intents.
- Phase 2 could ask the Admin to walk through the workflow against the company's real way of working before anyone starts Phase 3.
- `sp-marketing` is worth keeping while its ideas are being reused.

## Approach

Agreed 2026-12-28:

- The first test runs in a desktop session, outside the app. Nothing is written to live storage.
- Material and results go in `instances/sp-marketing/test-runs/`, which git ignores.

- The run steps are written in [run-content](../instances/sp-marketing/run-content/SKILL.md), so a fresh session can follow them. Not yet run.

This does not test the app's screens or the Cloudflare models.

## Missed in Phase 1, Phase 2 or dF4cf

| Where | What | Blocks the test? |
|---|---|---|
| Phase 2 | Nothing carries a workflow out. Already listed in [Phase 2 status](PHASE_2_STATUS_261228.md). | Yes: the content path needs a way to run. |
| dF4cf | An instance run locally with `storage: "remote"` uses its live D1, R2 and KV. There is no separate test storage. | No, if test data stays out of the app. |
| dF4cf | With `storage: "local"` the API Worker gets no AI binding, so no model can be called. Safe data and working models cannot be had together. | Only if the test runs in the app. |
| Phase 2 | The `sp-marketing` [workflow README](../instances/sp-marketing/workflow/README.md) says it was designed from intent version 34; `workflow.json` says 35. | No. |
| Phase 2 | The design drafts "for the main channel", but `workflow.json` does not name one. | No: the voice guide or the Admin supplies it. |
| Phase 2 | "Still off after two tries" does not say whether the first draft counts. The run steps read it as two rewrites. | No. |
| Phase 2 | The draft step uses real customer language, but nothing on the content path has collected any. | No. |
| Phase 2 | An unanswered approval is raised in the daily briefing, which does not exist. | No. |
