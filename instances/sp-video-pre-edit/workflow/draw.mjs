// Draws chart.mmd from workflow.json. No model is involved: the chart can only leave things out.
// Run with: node instances/sp-video-pre-edit/workflow/draw.mjs
import {readFileSync, writeFileSync} from 'node:fs';

const graph = JSON.parse(readFileSync(new URL('./workflow.json', import.meta.url), 'utf8'));
const shown = new Set(graph.tasks.filter((t) => t.graphic !== false).map((t) => t.id));
const node = (t) => {
  const label = `"${t.title.replaceAll('"', "'")}"`;
  if (t.actorType === 'HitL') return `${t.id}[/${label}/]`;
  if (t.actorTier === 'decision model') return `${t.id}{{${label}}}`;
  return `${t.id}[${label}]`;
};
const lines = [
  `%% ${graph.instance} workflow, from intents version ${graph.intentVersion}. Rare paths are omitted.`,
  'flowchart TD',
  ...graph.tasks.filter((t) => shown.has(t.id)).map((t) => `  ${node(t)}`),
  ...graph.tasks.filter((t) => t.entry).map((t) => `  start_${t.id}(["${t.entry}"]) --> ${t.id}`),
  ...graph.handoffs.filter((h) => !h.rare && shown.has(h.from) && shown.has(h.to))
    .map((h) => `  ${h.from} -->${h.when ? `|${h.when}|` : ''} ${h.to}`),
  '  classDef you fill:#f6d98f,stroke:#7a5a00,color:#000',
  `  class ${graph.tasks.filter((t) => t.actorType === 'HitL' && shown.has(t.id)).map((t) => t.id).join(',')} you`,
];
writeFileSync(new URL('./chart.mmd', import.meta.url), `${lines.join('\n')}\n`);
