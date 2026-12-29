# df-echo workflow

A small, generic example: a note becomes one sentence that a person approves. Copied from `my-echo`, where Phase 3 was first debugged; the records in `../test-runs/` are from there. Designed 2026-12-29 from intent version 7; version 2 from intent version 8, adding the 25-word limit; version 3 tells the check to fail an omission that changes the meaning. `workflow.json` is the design; `draw.mjs` draws `chart.mmd` from it.

## Assumed until you decide

- A sentence still failing after two rewrites comes to you to fix or drop. It cannot be approved as it is.
- No answer leaves the run waiting. Nothing reminds you yet.
- An empty note ends the run and says so.

Version 4 adds the words the Run tab shows (`title`, `purpose`, `steps`) and counts words and sentences in code.
