---
name: reconcile-saitl
description: Reconciles raw YAML specifications and meeting transcripts in gitignored/ against the SAITL Supervising Agent architecture and drafts a unified skill seed. Use when synthesizing or auditing gitignored/ source materials.
---

# SAITL Source Reconciliation & Skill Seed Compilation

## Purpose
Synthesize uncontextualized YAML files and meeting transcripts in `gitignored/` into a clean, reconciled Markdown seed document at the repository root without hallucinating missing context.

## Execution Sequence

### Phase 1: Gap & Contradiction Audit (Run First — Do Not Skip)
1. Read `.agents/rules/saitl_architecture.md` to anchor on the SAITL TDD architecture for the Supervising Agent and Inner Loop.
2. Inspect all `.yaml` files and meeting transcripts/notes inside `gitignored/`.
3. Output a structured audit report covering three sections:
   - **Aligned Concepts:** Where the YAML and meeting transcripts reinforce each other and the baseline architecture.
   - **Evolutions & Overrides:** Where the meeting transcripts supersede, refine, or contradict earlier YAML definitions.
   - **Uncontextualized Terms:** Specific keys, acronyms, or references in the YAML files that lack sufficient context in either the transcripts or `.agents/rules/saitl_architecture.md`, listed as targeted questions for the user.
4. **Stop and wait** for user answers on the Uncontextualized Terms before proceeding to Phase 2.

### Phase 2: Skill Seed Compilation
1. Incorporate the user's clarifications from Phase 1.
2. Compile a clean, self-contained Markdown specification (`saitl_skill_seed.md`) in `/Users/petecarapetyan/work/primary/SAITL/` structured for downstream decomposition into modular `SKILL.md` files.
