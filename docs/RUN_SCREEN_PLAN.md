# Plan: a Run tab for my-echo

**Status:** built in `instances/my-echo/app` on 2026-12-29 and tried once with a real model by the session, up to the approval screen. The Admin has not used it. It follows the screens sketched and walked through that day ([findings](PHASE_3_FINDINGS_261228.md)).

## Goal

The Admin takes a note from start to approval entirely in the app, with no chat. A run passes only if that happens.

## What you will see

A fourth tab, **Run**, after Examples, Admin and Workflow.

| Screen | What is on it |
|---|---|
| Start | What this process is for, the steps, a box for your note, and your earlier notes |
| Working | That it is writing and checking, and that nothing is sent |
| Your turn | The sentence, what it left out, your note to compare, and Approve, Change or Drop |
| Done | The sentence, and what happened step by step |

When things go wrong, the screen says so and says what to do:

- **Empty note:** nothing starts.
- **Still failing after two rewrites:** you see why, and can give advice or drop it. You cannot approve it.
- **No model available, or the run broke:** your note is kept and you can try again.
- **You leave and come back:** a sentence waiting for you is still there. Silence is never approval.

The purpose text at the top comes from a new `purpose` field in the workflow record, so that it is not written into the screen.

## What happens behind it

1. The app saves your note as a run, with the workflow and intent versions.
2. A Cloudflare model writes the sentence.
3. Code counts the sentences and words. A second model call looks for anything added, or left out in a way that changes the meaning.
4. A failure goes back to step 2, at most twice.
5. Your choice is saved with the run.

Every draft, check result and model name is kept, so that a bad result can be traced.

| Part | Change |
|---|---|
| Database | One new table of runs, as migration `0005` |
| API | Start a run, list runs, read one, record your decision |
| Screen | One new tab |
| Tests | With a stand-in model: each path above, and that nothing reaches *done* without your approval |

Counting by code differs from the current design, which gives the whole check to a model. The workflow record would be updated to match.

## Where to build it

**Proposed: only in `instances/my-echo/app`, not in `dF4cf`.**

This is for one practice process and will probably be thrown away more than once. Putting it in the template would give every instance a screen about shortening notes. What proves useful can move to `dF4cf` later.

The cost: `my-echo` is ignored by Git, so this work has no history until it moves, and re-creating the instance would erase it.

## What it needs

- `my-echo` moves to Cloudflare storage, which creates its own D1, R2 and KV. Models cannot be called from local storage. Its four intents and workflow are saved again there.
- Each run calls a model at least twice. The cost has not been measured.

## Not included

- Running any other workflow. This does not read the workflow's tasks and carry them out.
- Publishing the app at a web address. It runs on your computer.
- Reminders, sending or publishing anything.

## Not known yet

- Whether `llama-3.3-70b-instruct-fp8-fast` writes useful enough sentences. The app's small connection-check model was tried first and was too slow and unreliable.
- Whether these screens are what you want. Expect to change them.

## Order of work

1. Move `my-echo` to Cloudflare storage and restore its intents and workflow.
2. Runs table and API, with tests.
3. The Run tab.
4. You try it, without help.
