# sp-video-pre-edit workflow

Designed 2026-12-29 from intents version 21. A draft, not yet accepted. Nothing carries it out.

`workflow.json` is the record saved to the app. `draw.mjs` draws `chart.mmd` from it. The tests check the design's shape, not a real run.

## Assumed, not yet asked

- If the named topic is matched only loosely, the closest demo is edited and reported as a guess.
- If there is no demo at all, no video is made and the run waits. This is the one exception to "always an output".
- After two failed fixes the video is delivered with its problems listed.
- A word-timed transcript is always made; a Zoom transcript supplies speaker names.

## Open

- Where rendering runs. A Cloudflare Worker cannot run ffmpeg.
- The app takes in a video, a transcript, a topic and special instructions. For a video with a word-timed transcript it shows the words marked for removal, and keeps the choices made about them. Each upload is transcribed word by word by the same helper, with whisper-cpp. The helper then sends the words, topic, instructions and intents to Claude (`claude -p`, no tools) for proposed blocks such as chit-chat. A new version of the video is made from the saved choices when "Make new version" is pressed, by the helper render/watch.mjs on a Mac with ffmpeg (started by `pnpm dev:with-renderer`), and is played on the same screen. When no helper is running, a container in Cloudflare (`cloud/`) with Workers AI transcribes and renders instead; Claude Sonnet proposes blocks there through AI Gateway (paid from its credits), and if that fails the helper adds them when it next runs. To try that path locally, with Docker running and after `pnpm build`: `CLOUD_PROCESSING=1 pnpm --filter @df/companion-api-worker dev`, with no helper.
