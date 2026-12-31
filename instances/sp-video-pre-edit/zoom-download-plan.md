# Nightly Zoom download: plan

Status: proposal, 2026-12-30. Nothing here is built.

## What it does

Each night, new Zoom cloud recordings are copied into the app and appear on the Run screen, ready for a person to work on. Nothing is rendered until a person asks.

It can ship before cloud processing. Local development uses the same D1 and R2 as the deployed app, so the Mac helper will see downloaded recordings and transcribe them when it is running.

## Flow

1. A Cron Trigger on the API Worker runs once a night.
2. It gets a Zoom token and lists recordings from the last 7 days. The overlap means a missed night, or a recording Zoom was still processing, is picked up later.
3. It skips recordings already imported, and ones that do not qualify.
4. For each new one, a Cloudflare Workflow copies the video into R2 in 20 MB parts, one step per part, so a failure resumes where it stopped.
5. It stores Zoom's transcript if there is one (it supplies speaker names), then marks the request ready.

## Choices (proposed defaults)

| Question | Default |
|---|---|
| Whose recordings | Yours only |
| Which meetings | Every length (decided 2026-12-30); a title skip list |
| Which video view | Shared screen with speaker, then shared screen with gallery, shared screen, speaker |
| Topic | The meeting title, editable before marking |
| Deleted in the app | Stays deleted; not downloaded again |
| Zoom's copy | Never changed or deleted |

## Changes to the code

- Migration: record each imported Zoom recording ID in its own table, so it survives deleting the request.
- New `zoom.ts` in `companion-api`: token, list, filter, copy.
- A `scheduled` handler and the Workflow class in the API Worker.
- Cron and Workflow bindings go in `tools/deploy-scripts/src/companion-app-config.ts`. It generates the Wrangler config, so editing `wrangler.jsonc` alone has no effect.
- UI: show the meeting date and "from Zoom"; a "Check Zoom now" button, which also makes testing possible without waiting a night.
- A visible message when a night's run fails.
- A regression test for each new intent.

## What you do

1. In the Zoom App Marketplace, create a Server-to-Server OAuth app (needs an admin or developer role on the Zoom account) with permission to list and read cloud recordings.
2. In Zoom settings, turn on cloud recording and audio transcript.
3. Store the account ID, client ID and client secret as Worker secrets yourself (`wrangler secret put`). Do not paste them into chat.
4. Check Zoom's auto-delete setting. It must be longer than the 7-day window.

## Not yet confirmed

The first test with a real token settles these. Zoom's reference pages could only be partly read.

- The exact permission (scope) names.
- That `download_url` accepts the app's token, and how it redirects.
- That downloads support byte ranges. If not, step 4 becomes a single streamed copy.
- The list limits (reported as one month per request, paged).

## Cloud processing test, 2026-12-30

Transcription: `@cf/openai/whisper-large-v3-turbo` on the December recording (61 minutes), against the Mac's transcript. About 3 cents.

- Works: 132 pieces of up to 30 seconds, split at silences, 6 at a time, took 80 seconds.
- 97% of the Mac's words matched. Ums and uhs: 159, against 137 on the Mac. `initial_prompt` is needed to keep them.
- Word start after a silence, median error: 0.21 s cloud, 0.17 s Mac (measured against detected silences, not by ear).
- Two pieces ran away, repeating a word or phrase. Retrying them with `condition_on_previous_text: false` and `vad_filter: true` fixed both. The product must detect this and retry.
- Not tested: whether cuts made from these timings sound right.

Rendering: `render/render.mjs`, unchanged, in a temporary Cloudflare container (standard-4: 4 vCPU, 12 GiB, ffmpeg 7.1), December edit, 21.6 minutes kept.

| | Cloud container | Mac (20 cores, ffmpeg 9) |
|---|---|---|
| Render | 7 min 49 s | 46 s |

- Container start about 2 s, copying the 207 MB source from R2 under 2 s.
- The first request after deploying failed with "no container instance"; a retry 30 s later worked. The product must retry.
- About 6 cents at list price (estimate, bill not checked).
- ffmpeg 7 or later is needed (`-/filter:v`), so use a Debian trixie base image.
- The cloud output was not viewed or kept. The test's stand-in upload failed after the render, most likely a stale connection in the stand-in itself.
- The test Worker, container and image were deleted.

Claude API block proposals: not tested.

## Cloud processing built, 2026-12-30

Deployed to https://sp-video-pre-edit.standardpioneer.com on 2026-12-30. `cloudProcessing` in `app/companion.config.json` controls it; deploying needs Docker running.

- It works only when no Mac helper has reported in for a minute, so the two never do one job twice. A check runs every 2 minutes.
- Block proposals: Claude Sonnet 5.6 through AI Gateway, the same prompt as the Mac (`render/proposal.mjs`). On December: 34:17 removed against 33:59 by hand, 31:44 in common, 28 s, about 9 cents. If it fails, the Mac helper adds them later.
- Tried locally in Docker on test videos, including a 6-minute one. The deployed app transcribed and rendered short test videos, and proposed correct blocks on one (88 s from upload). Not tried on the December recording.

## Before turning it on

- Everyone allowed into the app sees every recording.
- Decided 2026-12-30: every qualifying meeting is transcribed and gets proposed blocks automatically. So its words go to Anthropic without anyone asking. Until cloud processing exists, this happens when the Mac helper runs.
- Storage grows with every meeting. The December recording is about 200 MB per hour.
