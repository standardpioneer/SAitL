/** Renders in a process of its own, so that the server can still answer while ffmpeg runs. */
import {readFileSync, writeFileSync} from 'node:fs';
import {makeVideo} from '../render/video.mjs';

const [source, input, work] = process.argv.slice(2);
const {transcript, cuts, choices, steps} = JSON.parse(readFileSync(input, 'utf8'));
const made = makeVideo({source, transcript, cuts, saved: choices, steps, work});
writeFileSync(`${work}/result.json`, JSON.stringify(made));
