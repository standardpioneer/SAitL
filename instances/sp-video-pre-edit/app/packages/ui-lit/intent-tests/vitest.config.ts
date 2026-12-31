/**
 * Tests of the product against its intents: `pnpm test:intents`, after `pnpm build`. They are kept
 * out of `pnpm test`, because an intent that is not met yet fails here on purpose. They need ffmpeg,
 * whisper-cpp with its model, and the `claude` command (one small request per run, with made-up words).
 */
import {defineConfig} from 'vitest/config';
import {fileURLToPath} from 'node:url';

export default defineConfig({
  root: fileURLToPath(new URL('..', import.meta.url)),
  test: {include: ['intent-tests/**/*.intent.ts'], environment: 'node', testTimeout: 120_000, hookTimeout: 600_000},
});
