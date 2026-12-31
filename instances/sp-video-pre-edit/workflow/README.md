# sp-video-pre-edit workflow

Redesigned 2026-12-30 from intents version 34. Accepted 2026-12-31. Nothing carries it out.

`workflow.json` is the record saved to the app. `draw.mjs` draws `chart.mmd` from it. The tests check the design's shape, not a real run.

## What changed from the version 21 design

- You edit the cuts, or just ask for the video. Nothing renders until you ask.
- Zoom recordings come in each night (not built).
- Content is checked before you see the cuts. After you ask, a fix can remake the video but never change the cuts.
- On-screen steps are protected after your edit, so your own removals are covered too.

## Assumed, not yet asked

- If the named topic is matched only loosely, the closest demo is marked and reported as a guess.
- If there is no demo at all, nothing is proposed and the run waits, including for a Zoom import.
- After two failed fixes the cuts or video are shown with their problems listed.
- A word-timed transcript is always made; a Zoom transcript supplies speaker names.

## Open

- Decided 2026-12-30: if you remove a step the student needs, its sound goes and its picture stays. The intent about what you can remove now covers words only.
- Which operations suit a phone.

## What the app does today

The app takes in a video, a transcript, a topic and special instructions. For a video with a word-timed transcript it shows the words marked for removal, and keeps the choices made about them. Each upload is transcribed word by word by the same helper, with whisper-cpp. The helper then sends the words, topic, instructions and intents to Claude (`claude -p`, no tools) for proposed blocks such as chit-chat. "Set up the cuts" under Special instructions has Claude propose the blocks again from what is described, and highlights what changed. A new version of the video is made from the saved choices when "Make new version" is pressed, by the helper render/watch.mjs on a Mac with ffmpeg (started by `pnpm dev:with-renderer`), and is played on the same screen. When no helper is running, a container in Cloudflare (`cloud/`) with Workers AI transcribes and renders instead; Claude Sonnet proposes blocks there through AI Gateway (paid from its credits), and if that fails the helper adds them when it next runs. To try that path locally, with Docker running and after `pnpm build`: `CLOUD_PROCESSING=1 pnpm --filter @df/companion-api-worker dev`, with no helper.
