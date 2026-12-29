# df-silence workflow

Copied from `df-echo` on 2026-12-29 to debug one more thing: what happens when the person does not answer a request for approval. It reminds them in the app and never decides for them.

`workflow.json` is a copy of the record in the app on 2026-12-29, including what was accepted there with "Show what would change". Later changes made in the app do not reach this file. `draw.mjs` draws `chart.mmd` from it.

## Known limits

- The model check can refuse a fair sentence; the person may overrule it.
- The 25-word and one-sentence limits are fixed in code, whatever the intents say.
- A reminder in the app cannot reach someone who never opens it.
