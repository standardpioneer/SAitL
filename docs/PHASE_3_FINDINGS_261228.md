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

## my-echo, first run, 2026-12-29

A three-intent instance built only to debug Phase 3, with a made-up note. The first run to finish: the draft passed its check, the Admin approved it, outcome *done*, no rewrites.

What it showed:

- The approved sentence satisfies every intent but is a list of all the note's points, not much of a summary. No intent asks for it to be short or to lead with the main news.
- A desktop session stood in for the Supervising Agent. It drafted with its own model, not the small model the design names; only the check used a separate, smaller one.
- The note went into a file and the approval was given in chat. The app has a place for neither.
- Not exercised: a failed check, a rewrite, a requested change, or no answer.

## my-echo, second run, 2026-12-29

The Admin added a 25-word limit. The workflow was redesigned as version 2, its 5 design tests passed, and the same note ran to *done* at 21 words, approved, no rewrites.

- Changing an intent led to a redesign only because the session was told. Nothing noticed on its own.
- The rewrite path was still not exercised: the drafter was the session, which knew every intent. A run that hands drafting to the small model would test it better.

## my-echo, third run, 2026-12-29

A small model (Haiku) drafted, as the design names. Its first draft dropped "only" from a limit in the note, a separate check by the same model caught it, one rewrite fixed it, and the Admin approved: *done*.

- Failing the check, rewriting and checking again works.
- The catch depended on the checker being told that leaving something out fails when it changes the meaning of what stays. The workflow's check steps do not say that; the session added it to the checker's instructions.
- Still not exercised: a sentence failing after two rewrites, a requested change, a drop, or no answer.
- One run and one failure say nothing yet about how often the check catches this.

Workflow version 3 now tells the check to fail such an omission. No run has used it yet.

## From the HitL's view, the my-echo runs failed (2026-12-29)

In the Admin's words: "As the HitL I would have tested only the UI, and whether or not all of the interaction between the UI and the SA was operating as designed. Instead, all of this work was completely ignored, the UI was never touched [...] This is a fail, from the HitL perspective."

And: "I would have completely missed what you tested. You would have completely missed what I would have tested. There may be other perspectives that neither of us considered testing for."

What this changes (the session's reading, not the Admin's):

- The runs above exercised the draft, check and rewrite logic only. Their *done* outcomes do not mean the process works.
- The session carried the note in and the approval back through the chat. That hid the missing screens: the gap was noted, then worked around.
- A run should not count as passing unless the Admin did their part in the app.
- Before a test, name whose view it is testing, and which views it leaves out.

Two more, from the Admin, the same day:

- A screen has to be obvious enough to be useful. If it depends on the Admin knowing what to do, the design has not done its job.
- The Admin often does not know what they want until they have gone through whole processes many times, in different circumstances. A debugging phase has to assume this: show something concrete to react to, expect it to be rejected, and make changing it cheap.

## First run screen (a sketch, not in the app), 2026-12-29

Rejected at once. The Admin asked: "Why am I being asked to do this? What is the intent of this process? What does summarize mean?"

- A run screen has to say what the process is for, why the Admin is being asked, and what its words mean, before it asks for anything.
- `my-echo` has no intent that says what the summary is for, so nothing says which points matter. The screen could not explain what the intents do not hold.

## Sketched screens walked through, 2026-12-29

The Admin went through a start screen and a check screen drawn in the chat, and approved a sentence. Nothing was built in the app, and the session wrote the sentence itself with no separate check.

- The first note was too short for what the Admin wanted to say, and a second go was needed. Starting again has to be easy.
- The second note was approved although 25 words left out both of its main points, listed on the screen. Whether the limit or the list mattered to the Admin is not known.
- A link in the note raised a question no intent answers: whether to keep it, and whether it counts as a word.

A second full pass on the sketches followed: the Admin started another note, gave one with an argument in it, and approved a 25-word sentence without asking for a change. That sentence kept the main argument. The session wrote it, with no separate check.

## A Run tab in my-echo, 2026-12-29

Built from the sketches, only in the ignored instance ([plan](RUN_SCREEN_PLAN.md)). One real run by the session with `glm-4.7-flash`, on the made-up note:

- The first draft said the church lot "needs morning volunteers". The check caught it, and the second draft passed at 25 words.
- It took about 105 seconds, which is long to watch a progress bar.
- The passing draft says the sale "moved" where the note says "moves". The check did not object.
- Not yet used by the Admin, so by the rule above nothing has passed.

## The Admin's first use of the Run tab, 2026-12-29

The run never finished on screen. The session had tried it only once.

- The connection-check model was slow (nearly two minutes), sometimes answered with nothing, and with reasoning turned off invented words and rejected every draft. `llama-3.3-70b-instruct-fp8-fast` now writes and checks; six trial runs took 3 to 6 seconds each and all reached approval.
- Its sentences are cautious and short, sometimes leading with something unimportant ("Garden club met"). Passing the check says nothing about whether the sentence is useful.
- One trial of one run was not enough to hand a screen to the Admin. Try several different notes first.
- The check had to be told, with an example, that leaving a point out is not a problem.

From the Admin, on a screenshot: the Examples tab is sample code for the model that builds the app, and should always be removed once no longer needed, or hidden. It is hidden in `my-echo`. `dF4cf` and the other instances still show it.

## A requested change was ignored, 2026-12-29

The Admin typed an alternative sentence under "What should be different". The rewrite call failed, the request was not saved, and "Try again" wrote a new sentence without it. The typed text was lost.

- Fixed in `my-echo`: a request is saved before any model call and used on the next try, and a rewrite is now shown the sentence the request is about.
- The box served two purposes the screen did not tell apart. It now has "Rewrite using this" and "Use it as my sentence". The Admin's own sentence is held to the same check.
- What a person types must be stored before anything that can fail.
- The check still passes sentences that drop a main point or a qualifier, and sometimes objects to omissions it was told to allow.

## The Companion App failed, 2026-12-29

In the Admin's words: "Given that I had to be in a Desktop app to get this advice, this makes the Companion App already a fail."

What only the desktop session could tell them (the session's list): why the run did not finish, that their typed text was lost, what the two buttons under the box do, which rules their sentence is checked against, and that the page needed reloading.

A further test for any screen: when something goes wrong, can the Admin understand it, recover, and report it without leaving the app?

## Advice must be on the screen, 2026-12-29

In the Admin's words: "if your only shown option requires advice that is not showing on the screen, then there needs to be another option showing on the screen, or else provide the advice on the screen that is needed. This is foundational design, not specific to this or any other app."

**Design rule, for every screen:** each way forward can be used with only what the screen shows. Offer a choice that needs no knowledge, or show the knowledge beside the choice.

Applied in `my-echo`: "Try a different sentence", "Make it shorter", an "Include it" button for each point left out, and the rules for a sentence of your own beside the box. "Include it" first replaced the whole sentence with the one point; it now asks to keep the sentence too, which in two trials still was not always kept in full.

## Old screens served in `my-...` instances, 2026-12-29

`my-...` instances are git-ignored, so turbo saw no source files in them and replayed earlier builds (and could replay earlier test results). The Admin was told about buttons that had never reached the app. Caching is now off in `my-echo`'s `turbo.json`; other `my-...` instances, and new ones, still have the problem. Check a screen change on the screen, not by the build's success.

## First pass from the Admin's side, 2026-12-29

In the Admin's words: "This went well. I was able to get to a reasonable solution with what you gave me in the UI."

The test that had failed until now is met for this screen and this run: the Admin got to a result using only what was on the screen. What changed: choices that need no knowledge, and the advice shown beside the typing box.

One run by one person. Recovering from errors and reporting a problem from inside the app are still untried.

## Tab order, 2026-12-29

The Admin asked for Run, Workflow, Admin, left to right: the person's work first, then setup. The app opens on the leftmost tab. Applied in `my-echo` and in the `dF4cf` template (which has no Run tab, so Workflow, Admin, with Examples hidden). Existing `sp-` and `df-` instances keep the old order.

## my-echo kept as df-echo, 2026-12-29

A `my-...` instance is ignored by Git, so it is never saved. Copying it to `df-` is how one is kept; per the Admin, that is what the `df-` prefix is for. `df-echo` was copied with its intents, workflow and runs, and deployed to https://df-echo.datafundamentals.com. Signed out, `/` answers and `/api/workflow`, `/api/intents` and `/api/runs` redirect to Cloudflare Access. The Admin confirmed signing in, after the fix below.

- The copy script copied almost nothing from a `my-...` source, for the same reason builds were stale: Git lists no files in an ignored folder. Fixed in `copy-instance.ts`, with a test.
- Test-run records are not copied by the script; they were copied by hand.
- The deploy needed a second try after Cloudflare Access answered 504.
- The new address did not open at first: the Admin's home router still remembered that it did not exist. It resolved later.
- In one trial run on `df-echo`, the check rejected a fair sentence for dropping "on the second floor".

### The Admin could not sign in

`df-echo` said "That account does not have access". The only approved user was the placeholder `admin@example.com`, carried over from `my-echo` by the copy. The deploy and its signed-out check both accept that. Fixed by giving `df-echo` the same approved users as `df-marketing` and deploying again.

- Check that someone real can get in, not only that strangers cannot.
- Creating, copying and deploying now warn when every approved user is a placeholder. The deploy warning is in the `dF4cf` template; existing instances keep their old deploy script.

## df-silence: asking and getting no answer, 2026-12-29

Copied from `df-echo`, not yet deployed, so the Admin can show it to Sahar next year. The `df-` prefix from the start, at the Admin's choice. Copied test runs were cleared.

The Admin added two invariants: "Silence is never taken as approval: a sentence waits until I answer." and "A sentence I have not answered is brought back to my attention." They chose reminders in the app first, not email.

Built: a notice on every tab saying how many sentences wait and how long the oldest has waited, with "Answer it now", and the number in the browser tab's title. Nothing times out or decides.

- A reminder in the app cannot reach someone who never opens it. Whether that is enough is for the Admin to judge.
- The Admin judged the reminder in the app enough ("Yes, enough"). Email was not built. Not yet tried: leaving a sentence for days, or showing it to someone else.

## An added intent changed nothing visible, 2026-12-29

The Admin added an intent in `df-silence`. In their words: "the UI just says that it has been added - without recalculating flow chart."

- The app only shows a workflow; a desktop session designs it. Nothing on the Admin tab says so, or says what happens next.
- Adding any intent stops new sentences and rewrites until someone redesigns, so the app is stuck without the desktop session. This is the failure recorded above under "The Companion App failed".
- The new intent treats 25 words as a target; an earlier invariant makes it a limit. Nothing on the screen points that out.

### The app redesigns for itself, in part

The Admin chose this over having a desktop session redesign. Built in `df-silence`: a notice on every tab when intents and workflow differ, "Show what would change", clashes with other intents, and Accept. Nothing is saved until Accept.

- It only adds or removes lines at existing steps. It cannot add a step or a path, so the flow chart keeps its shape. It says when a new step may be needed, on the model's judgment.
- On the real 25-word intent it named both steps and the clash with the 25-word limit.
- Word and sentence limits stay fixed in code, whatever is accepted.
- The model's strict JSON mode returned broken replies here; asking for JSON in words worked.
- `workflow/workflow.json` in the instance folder does not follow what is accepted in the app.
- The Admin accepted the proposal and went on writing sentences.

## Summaries too thin, despite an intent, 2026-12-29

The Admin approved thin sentences several times, since this is a matter of quality and not pass or fail, then added a best-effort intent. The next answer was still 10 words.

- Cause: the writing model's fixed instruction told it to choose "one or two" points and not to try to fit everything in. It overrode the intent. The proposal screen said the intent applied, and could not know the code said otherwise.
- **Rule: fixed instructions in code must not decide what the intents are there to decide.**
- Fixed in `df-silence`: the writer fills the space, a thin passing sentence about a long note is asked to say more, and the check no longer counts omissions. On three of the Admin's notes, 9 to 12 words became 19 to 20.
- Approving a weak result teaches the app nothing. There is no way to say "acceptable, but thin" on the screen.
- `df-echo` still has the old instruction.

## No Approve button on a sentence the Admin wanted, 2026-12-29

The model check failed a 24-word sentence for a minor rewording and an omission, and a failed sentence could not be approved. That rule was the session's own assumption, never the Admin's decision.

- Changed in `df-silence`: "Approve anyway", with the objection shown above it, and the run records that the check was overruled. The counted limits (25 words, one sentence) still block.
- The check still objects to omissions although told not to. It is not reliable enough to have the last word.

## Phase 3 for df-silence: good enough, 2026-12-29

The Admin used "Approve anyway", and on fixing the check further: "No, i think this is good enough. We are fixing the process, not the agent." They judged that this Phase 3 process went well and that a harder one should come next.

Carried forward, unfixed: the check refuses some fair sentences; the app cannot add workflow steps; `df-echo` still writes thin summaries.

## df-recipe: from scratch, first intents, 2026-12-29

A new instance from the `dF4cf` template: recipe and number of guests in, scaled shopping list out.

- The first page load stayed on "Loading…" because it opened before the app had finished starting. Reloading fixed it.
- The Admin tab showed "Version 4" with no intents, apparently left by the setup smoke test.
- The second intent, "go to another store if you haven't found enough of the ingredient yet", was accepted as written. It names an action, and the architecture says each intent is reviewed for "what, not how".
- The same intent takes the process past approving a list and into the shops, which the starting idea did not include.
- Workflow version 1 has an approval step that no intent asks for. It comes from the starting idea, and nothing checked that the idea and the intents agree.
- The Admin then added an approval intent. The Workflow tab said the intents had changed, but not what to do about it; the redesign happened because the session was told.
- A page left open kept saying "No workflow yet" after one was saved. The Workflow tab has no refresh control and did not say to reload.

## df-recipe: first Run tab, 2026-12-29

Built from the workflow as far as the approved list; marking what was found in the shops is not built.

Trials with made-up recipes and `llama-3.3-70b-instruct-fp8-fast`, before the Admin used it:

- Amounts given in words ("a pinch") were flagged as read wrong. Now left to the cook.
- "1 cup plus 2 tbsp milk" could not be held as one amount. It is now two entries.
- "Fry in butter at 350 degrees" puts butter on the list with a question, because the line has a number. Left as it is.
- "Drop it" left the list on screen. Fixed. The unit tests passed with this bug in place; clicking found it.
- No intent says how to round, so 4.17 cups is shown as it is.

## df-recipe: the Admin's first recipe, 2026-12-29

In the Admin's words: "It kept telling me that it didn't know what the recipe said for specific ingredients, and then quoted back exactly what the recipe said for those exact ingredients."

A real recipe with a two-column dressing table and a list of optional variations. The list offered for approval broke the first intent:

- Ten table amounts were dropped with no question: the model copied only the name, and the check did not look at the rest of the row.
- "4 cups" and the like were not understood, so the screen asked. An empty box was accepted as "no amount", as its own advice allowed.
- Suggested variations were put on the list.
- The trial recipes were short, plain lists with no tables, and did not catch any of this.

Fixed: table rows are made into single lines in code, code reads the amount a line begins with, an empty box no longer discards a number, and variations are left off. The same recipe then read with every amount and no questions.

## df-recipe: shop tracking, 2026-12-29

Added after the Admin accepted the list. Each item is marked enough, some or none; what is still short moves to the next shop, until there is enough of everything or the person stops. Tried by clicking through a short made-up list; not yet used in a shop.

- It only runs on the computer that serves it, so it cannot be taken into a shop until it is deployed.
- "Some" is asked in the recipe's unit (cups), which is not how shops sell things.

- Deployed to https://df-recipe.datafundamentals.com. Signed out, the page answers and the API redirects to Cloudflare Access. The Admin then signed in and confirmed it.
- Right after that first deploy the new address answered 500 once; a minute later it answered normally.
