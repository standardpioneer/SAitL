# Nightly Zoom import: plan

Status: deployed and run once against the real Zoom on 2026-12-31 (one test recording arrived whole). The nightly check is on, at 09:00 UTC (3am CST, 4am CDT). Removing from Zoom is on since 2027-01-01 (`zoom` in `app/companion.config.json`).

To try it:

1. Do the steps under "What you do" below. The secrets go to the Worker `saitl-sp-video-pre-edit-api`, and stay across deploys.
2. Press "Check Zoom now" on the Run tab and compare what arrives with Zoom.
3. When satisfied, set `nightly` and `deleteAfterCopy` to true and deploy.

The signed-in account looked up is the first approved user; set the secret `ZOOM_USER` if your Zoom email differs. No title skip list is built. A copy that breaks starts that file again.

Intent 9accd6a0: "Each of my Zoom cloud recordings, of any length, is in the app by the next morning, transcribed and marked for editing, without my doing anything."

## What your earlier downloader shows

`~/work/primary/dF/tools/zoom_meeting_downloader` was read, not used. Its secrets file was not opened.

- A Server-to-Server OAuth app already works on your account, and has downloaded video. Scope it asks for: `cloud_recording:read:list_user_recordings:admin`.
- Token: POST `https://zoom.us/oauth/token`, `grant_type=account_credentials`. List: GET `/v2/users/{id}/recordings`, at most 30 days per request, paged.
- One meeting gives several files (MP4, M4A, transcript, timeline, chat, captions). We need one MP4 and the transcript.
- Its log has 80 "401 Unauthorized" download failures. The likely cause is a token expiring during a long run (not confirmed), so ask for a fresh token for each recording and send it in the `Authorization` header, following redirects.
- It also asks for a delete scope (the delete itself is commented out). The app needs one too, to clear Zoom after copying.

## Volume and cost

From the Seagate copies: October to December 2026 ran 7.5 to 10 hours, about 10 recordings and 2 to 5 GB a month.

| Per month, about 9 hours | Estimate |
|---|---|
| Transcription and proposed cuts | about $1 |
| Checking the screen for steps, only for videos you make | up to $4 to $8 |
| Storage | grows about 3 GB a month, a few cents more each month |

## Flow

1. The API Worker's existing schedule starts one Zoom check a night.
2. It lists your recordings from the last 7 days. The overlap covers a missed night or a recording Zoom had not finished.
3. It skips any already imported or deleted.
4. The existing processing Durable Object copies each new MP4 into R2 in parts, resuming after a failure. No Workflow binding and no container is needed (the container has no internet).
5. It stores Zoom's transcript (speaker names) and marks the request ready. Transcription and cuts then run as for an upload.
6. When the copy is certain, it deletes the meeting's cloud recording from Zoom.

## Deleting from Zoom (decided 2026-12-31)

Once a meeting is certainly stored in R2 it is deleted from Zoom, even if you later delete it from the app.

- "Certain" means every video part of the meeting, and its transcript if Zoom has one, is in R2 with the size Zoom reports. Anything less, and nothing is deleted; it is tried again the next night.
- The whole cloud recording goes: the other views, the separate sound file, chat and captions are not kept.
- Proposed: move it to Zoom's trash (the API's default), which keeps it recoverable for 30 days, not delete it permanently.
- Meetings that are skipped or not yet imported are left alone.
- Name each recording by its meeting UUID, so a repeating meeting cannot lose a different occurrence.
- Your earlier downloader will no longer find meetings the app has cleared, so the Seagate folder stops gaining them.

## Choices

| Question | Proposed |
|---|---|
| Whose recordings | Yours only |
| Which meetings | Every length (decided 2026-12-30), with a title skip list |
| Which video view | Shared screen with speaker, then with gallery, shared screen, speaker |
| Topic | The meeting title, editable |
| Screen check for steps | When a video is made (decided 2026-12-31); the delay is fine |
| Old recordings | Not imported; only the last 7 days from the first night |

Meeting titles such as "Call" make a weak topic, so night-time cuts may need "Set up the cuts" again.

## Intents accepted and recorded 2026-12-31 (not built)

- "Once a Zoom meeting is certainly stored in the app, it is deleted from Zoom, even if I later delete it from the app."
- "The screen is checked for steps only when I make a video; a reasonable delay for that is fine."

The second applies to uploads too: the editor lists no steps until a first video has been made.

## Build order

1. Screen first: imported recordings show their meeting date and "from Zoom"; "Check Zoom now"; when the last check ran and whether it failed. A test for each accepted intent.
2. `zoom.ts` in `companion-api`: token, list, filter. A table of imported recording IDs that survives deletion.
3. The copy into R2, then the check and the delete from Zoom, then the nightly trigger (in `tools/deploy-scripts/src/companion-app-config.ts`).
4. Try on one real recording, with deleting switched off, and compare sizes before turning it and the nightly run on.

## What you do

1. In the Zoom App Marketplace, give a Server-to-Server app the list, read and delete recording scopes (your existing one, or a second one for the app).
2. Set the three secrets yourself with `wrangler secret put`: `ZOOM_ACCOUNT_ID`, `ZOOM_CLIENT_ID`, `ZOOM_CLIENT_SECRET`. Do not paste them into chat.
3. Check Zoom's auto-delete setting is longer than 7 days, and that audio transcript is on.

## Not yet confirmed

- The exact delete scope for a whole meeting's recording.
- Whether Zoom downloads accept byte ranges. If not, the copy is one streamed upload, which cannot resume part way.
- How long a large copy takes from Cloudflare.

## Before turning it on

- Everyone allowed into the app sees every imported meeting.
- Every meeting's words go to Anthropic without anyone asking (decided 2026-12-30).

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
