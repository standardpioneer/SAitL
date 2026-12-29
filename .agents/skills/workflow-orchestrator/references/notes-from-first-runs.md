# Notes from the first runs

Advice from designing `sp-sales`, `sp-finance` and `sp-marketing` (December 2026). [SKILL.md](../SKILL.md) is the rules and wins where they differ. Revise or delete these as the work improves.

## Before designing

- **Read every active intent from the app**, with its id and revision, and the collection version. Read it again before saving: the Admin edits while you work.
- **Look at what neighboring instances hand over or expect.** The gaps between instances were the most useful findings: a wrong instance name, a payload missing fields the receiver needed, no intent on the receiving side, two sides making the same ask.

## Asking the Admin

- **One question at a time.** Several at once, or a short abstract one, gets "can you explain?"
- **Ask with a concrete case**, and say what happens under each answer: "you set a $20 daily limit and by mid-afternoon it has spent $18."
- **Say which you would pick, and lean restrictive.** This Admin prefers to start strict and loosen later. Do not assume that of another.
- **Ask only what changes the design.** Write other choices down as assumptions.
- **Record each answer with its date** in the instance's `workflow/README.md`, so it is not asked twice.

## Changing intents

- Propose the full statement, ready to paste, naming the instance, the intent to edit or "new", and its type. Then wait.
- **Check what was actually saved.** One edit took the name fix and not the added fields. Compare, and say what differs.

## Designing

- **Give a blocked path its own task.** If another instance cannot be read, or a feed is down, say what is held and what continues.
- **Check loops against the invariants.** A follow-up loop could have repeated a referral ask that the first step correctly filtered out.
- **A rule that needs another instance's data** needs a step that reads it and a path for when it cannot.
- **Every send, publish, payment or filing** sits behind the Admin's approval unless an intent says otherwise.

## Testing

- Write one test per intent, keyed to the intent, and fail when an intent has none.
- Test that a gate cannot be gone around (reach the action while avoiding the approval), not only that a link exists.
- A test that only matches a task's wording proves little. Prefer a path.
- Passing tests describe the design's shape. Say so; do not report them as the workflow working.

## Saving and reporting

- Format: [WORKFLOW_FORMAT.md](../../../../docs/WORKFLOW_FORMAT.md). Each instance's `workflow/` holds `workflow.json`, `draw.mjs`, `workflow.test.mjs` and a README; `sp-finance` is a fair one to copy from.
- Keep task ids across versions, so the app can show what changed.
- Save with `PUT /api/workflow` on the instance running locally. That writes to its live storage. Stop the server afterwards.
- The smoke test raises the intent collection version without changing an intent. Compare ids and revisions to see whether anything changed.
- Tell the Admin what changed, what you assumed and what you have not seen, in a few plain sentences.
