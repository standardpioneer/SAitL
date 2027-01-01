# Phase 3 findings, 2026-12-30

The `sp-video-pre-edit` session: upload, marked transcript, rendering, then cloud processing and deployment. Earlier findings: [2026-12-28](PHASE_3_FINDINGS_261228.md).

## The headline: the intents fell out of sync, unintentionally

In the Admin's words: "Everything about this SAitL Supervising Agent is about being regression testable via the intents. [...] at no time do I recall us catching up on the intents [...] it seems doubtful that the work we did is in sync with the intent list that will be regression testing this work in the future."

The session's answer: yes, they are out of sync. It was not keeping up with them silently.

- The list is still the 17 intents at version 21, all at revision 1, as written before the first screen was built. None was added or revised.
- Features and decisions went into code, a plan file, the workflow README and the session's memory, not into intents.
- The workflow still says "designed from intents version 21", so it looks current. It describes a design from before any of this.
- Nothing noticed. The session did not raise it; the Admin did. The 2026-12-28 `my-echo` run found the same thing: "Nothing noticed on its own."

## Where the product and the intents disagree

| Intent says | What was built |
|---|---|
| Every request gives me an output video without waiting for my approval. | Nothing is rendered until "Make new version" is pressed. The Admin asked for the button and for the marked transcript, so the intent looks out of date. |
| When I say what is wrong with an output video, I get another one that takes it into account. | **Not met.** The note is saved, and nothing reads it. Only changes made by hand to the marks reach the next version. |
| What the student needs to see stays visible, even when the words spoken over it are removed. | **Not met.** The picture is never analyzed. Blocks are proposed from words alone. |
| No throwaway words or stuttering are heard. | "like", "so", "right", "okay" and "yeah" are left in unless switched on. |
| Cuts are clean [...] nothing sounds or looks choppy. | The Admin said choppiness is acceptable and not to chase perfection. The intent was left as it was. |

Also not verified: only the last take is kept, spoken editing commands are obeyed, and marked inclusions always survive. All three rest on Claude following a prompt, and no test shows that it does.

## Features and decisions with no intent

Proposed wording, for the Admin to accept, change or reject. None has been added.

| Proposed intent | Type |
|---|---|
| I can change any proposed cut, from a whole block down to a single word, before a video is made. | invariant |
| My special instructions for a recording are followed. | find-a-way-invariant |
| I can end up with a video without my own computer being on. | invariant |
| Each night, new Zoom cloud recordings appear in the app ready for me, without my doing anything (decided, not built). | find-a-way-invariant |
| A video is made only when I ask for it (would replace the no-approval intent). | invariant |
| Only people I have approved can see the recordings. | invariant |

The Admin called the choice and detail on screen "the most valuable thing we have going". No intent mentions it, so a later redesign could drop it and pass every test.

## Walk-through outcome, later the same day

The Admin went through the gaps one at a time, and only what was accepted was recorded. The list went from 17 intents at version 21 to 22 at version 31. The two sections above describe the state before this.

- Reworded: a video only when asked; edits made by describing them; throwaway-word cleanup under the Admin's control; choppiness as best effort; an on-screen step is never cut.
- Added: no kept word is clipped; keep or remove anything; the video matches the editor; no dependence on the Admin's computer; nightly Zoom import, of every length.
- **Access left out on purpose.** In the Admin's words: "There is so much to settle on how we integrate RBAC and similar things over the next few months - it would just be premature to do much of anything other than a 2 person white list."

Added after the walk-through: the screen must explain that the editor decides the cuts.

Accepted but not met: one instructions box that stays editable, showing what it changed, with its explaining text; keeping the picture when words are removed; the nightly import.

Later: the workflow was redesigned from version 33, with a design test per intent. Not done: no test of the product is tied to any intent.

What helped: one gap at a time, showing what the intent says beside what the product does. The Admin's long overstatement, edited down, produced a testable intent where the original short one was too vague to build.

## Regression testing

- No product test names an intent.
- The workflow tests check that the design's wording covers each intent, not what the app does.
- Unit tests cover some intents by accident (the source is never written over; earlier versions are kept).
- The cloud runs used scripts, not the screens. By the 2026-12-28 rule, they do not count as passing from the Admin's view.

## What this suggests (the session's reading)

- Intents are written once, at the start, and nothing in Phase 3 brings the Admin back to them.
- Each request that adds or changes behavior needs a step: which intent does this serve, change or contradict? Say so before building, and ask the owner when there is none.
- A request phrased as an action ("add the button") carries a "what" that has to be drawn out and recorded.
- Something mechanical should fail when behavior has no intent or an intent has no test. Relying on the session to remember did not work here.

## Other things this session showed

- Screens before back end worked: the Admin judged the marked transcript "dramatically more useful" than expected.
- Phase 3 has no standard answer for work a Worker cannot do, for a helper signing in to a deployed app, or for local and deployed apps sharing live data.
- Still open: how to manage many edit runs.

## Candidate standard intent for every instance

Raised by the Admin: this is not only about this instance.

> The browser is the default for everything I do, including my phone where the operation suits it. Doing the work on my own computer is an option I choose, never the default.

Why it belongs in Phase 3: this instance was built and tested for a Mac first, and nothing asked where the HitL would be working from or whether the computer had to be on. Phase 3 could put both to the owner when intents are written, along with which operations suit a phone. Not yet checked on a phone here.

## First product tests against the intents, 2026-12-31

In `instances/sp-video-pre-edit/app/packages/ui-lit/intent-tests/`, run with `pnpm test:intents` after `pnpm build`. At least one test for each of 23 intents. 16 intents pass, 7 fail.

| Fails | What the test found |
|---|---|
| Throwaway cleanup | A repeated phrase ("we need to we need to") is not offered; only doubled single words are. |
| Edits by describing | The editor has no way to ask for the cuts to be changed. |
| The screen explains the editor | The explanation is not there. |
| Video matches the editor | A very short word kept inside a removed block is dropped from the video. |
| No kept word is clipped | A word's soft start can be shaved when the word before it is removed (made-up tones, not speech). |
| An on-screen step is never cut | A click during an "um" is cut with it. |
| Zoom recordings overnight | Not built. |

Limits of the passes: the six that rest on Claude's judgment passed on one run with eleven made-up sentences, through the Mac's `claude` command, not the cloud's route. The browser-first intent is only checked in the API; nothing was tried on a phone. No test drives the deployed screens.

For Phase 3: writing tests from intents found two faults nobody had noticed (the short word and the clipped start), in features that looked finished. Failing tests need their own command, so that an unbuilt intent does not block a deployment.

**Fixed the same day** (rendering only): the two clipping faults, leaving 5 intents failing. On the December recording, the old cutting left 57 of 2602 kept words mostly missing from the video; the new cutting leaves none. The video grew from 21.6 to 22.2 minutes, and removed ums mostly still heard went from 5 to 7 of 137. Measured from cut times, not by watching. Deployed 2026-12-31.

**Instructions box built** (tried locally and in the cloud on test videos, deployed 2026-12-31): one box that sets up whole stretches from a description and highlights what changed. 3 intents still fail: repeated phrases, on-screen steps, nightly Zoom import. Single throwaway words cannot be changed by describing them.

**Three small fixes, 2026-12-31** (deployed): a phrase said twice in a row is offered for removal; a very short removed word no longer stays audible; a description can switch a kind of word ("take out the likes"). 2 intents still fail: on-screen steps and the nightly Zoom import. The repeat rule marks about 36 places on December, a few of which are emphasis rather than slips.

**On-screen steps, 2026-12-31** (deployed; cloud step finding checked on a throwaway video): changes in the picture are shown to Claude, which says which are steps; where their words are removed, the picture stays and the sound goes. On December: 490 changes, 82 steps affected, 2.4 minutes of silent picture, video about 24 minutes; about 6 minutes to look. Weakness: Claude's recognition of a step is not covered by an intent test, only what happens once one is found. A few spot-checked "steps" are switches to a page under discussion. Only the Zoom import intent still fails.

**Removed sections, 2026-12-31** (deployed; re-check and render verified in the cloud): the user raised a "how" (the cost of checking every change) that exposed an unsettled "what": whether removing a whole section removes its steps. Intent 79784eb1 was reworded and accepted first (version 35), then built. A whole removed section now goes, picture and sound, and only cuts within kept sections are checked, again before a video if the cuts changed. December: 136 of 490 changes to check, video about 22.5 minutes with 1.5 silent. Only the Zoom import intent fails.

**Screen check timing, 2026-12-31** (deployed, verified in the cloud): intents accepted and recorded first (version 37), then built: the screen is checked only when a video is made. Tried with the Mac helper on a throwaway video. 2 intents fail: nightly Zoom import and deleting from Zoom, both unbuilt. The workflow chart does not yet reflect the two new intents.

**Small cuts go silent, 2026-12-31** (deployed; checked in the cloud on a throwaway video): the Admin found the on-screen step rule was the wrong rule: a small cut took the picture with it, so talk could not be tidied without losing demo. Intent 79784eb1 was reworded and accepted first (version 38), then built. Removed words and short phrases go silent; a suggested block, a whole turn, or a highlighted stretch of 5 seconds or more is cut. The screen check is gone, with its cost and delay. December: about 26.5 minutes, 5.6 of them silent. No new video has been made under this rule from a real recording. For Phase 3: several rounds of step detection were built on an intent that a plain statement of what a cut is would have replaced.

**Zoom import built, 2026-12-31** (not deployed): tested only against a stand-in Zoom. The two Zoom intent tests now run the behaviour and fail on one point each: the nightly check and the delete are switched off until one real recording has been compared.

**Zoom import in use, phantom words, 2026-12-31 to 2027-01-01**: the import was deployed and one test recording arrived whole; the nightly check is on (deployed), delete still off. Intent "The transcript shows only words that were actually said." was accepted and recorded first (version 40), then built: a "thank you" with no other speech near it is dropped (deployed 2027-01-01). It covers only that phrase, so the intent is wider than its test. 1 intent fails: deleting from Zoom. The workflow chart does not yet reflect the new intent.

**A changed intent must be followable in the app, 2027-01-01** (found by the Admin, not built): Claude offered to redraw the workflow from the desktop session. This instance's Workflow tab is read-only, so the app depends on Phase 3 work outside it. The Admin: any change of intent should always enable the UI to follow up with a change in workflow. `df-silence` built part of this (2026-12-29, lines at existing steps only); it never reached the template or this instance.

**Workflow update from the app, 2027-01-01** (deployed): intent "When my intents change, I can update the workflow to match in the app from the workflow tab of the Companion App." recorded first (version 41), then built: the Workflow tab drafts an update with Claude, shows the changes, and saves only on Accept. Tried once against the real intents: 14 seconds, held together, not accepted. Not in the template, and `workflow/workflow.json` in the instance folder does not follow what is accepted in the app. The intent tests do not check how good a draft is.

## High priority: what the desktop harness does for the Admin may belong in the app (2027-01-01)

In the Admin's words:

> Both admin and the harness become oblivious to the fact that this is quite often a very obvious and acute fact that "heh! Unless this truly is a one-time Phase 3 necessity, then it may need to be considered as an additional intent with respect to the UI itself. This happens a lot, and thus it needs to become a high priority in the Phase 3 Desktop harness workflow"

"This" is a Phase 3 workflow being carried out for the Admin by a frontier lab's desktop harness.

- **Seen here:** Claude redrew the workflow from the desktop session and offered to do it again, without asking whether the app should do it. The Admin noticed. It became intent f3628f97 and the Workflow tab update.
- **What the harness should do:** before doing something for the Admin from the desktop, or asking them to, say whether it is truly one-time. If it may not be, propose it as an intent for the app.
- **Status:** recorded only. It is a rule for how the desktop harness behaves in Phase 3, not for how the Workflow Orchestrator designs the agent's workflow. Added to `.agents/skills/saitl-supervisor-testing` on 2027-01-01; not yet seen at work in a later session.

## Harness neutrality (2027-01-01)

The Admin: SAitL must not treat Claude Code as the default, necessary or assumed. Recorded in `.agents/rules/saitl_architecture.md`.

- **Unfixed:** the Mac helper of `sp-video-pre-edit` (`render/blocks.mjs`) runs the `claude` command to suggest cuts, so run locally without it there are none. The helper is also bound to the Mac. Set aside for now.
- **Fixed:** the README named Claude Code as its one example of a desktop app.
- **Not tested:** running SAitL from any other desktop app.


**Workflow design from the app, and dF4cf, 2027-01-01**: intent "When I have no workflow yet, I can have one designed from my intents from the workflow tab of the Companion App." recorded first (version 42), then built. Tried once with this instance's intents and no workflow: 41 seconds, held together, nothing saved. It drew a screen-check task from an intent that no longer applies (7b3dcd1b). The update and the first design are both in dF4cf (built and tested, not committed or pushed). Not deployed to this instance. The in-app designer does not follow the Workflow Orchestrator skill's design tests or cost rules.
