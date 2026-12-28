# Phase 1 Status, 2026-12-27

What Phase 1 delivered, and what was set aside, with enough detail to pick each item up. A snapshot: check the code before relying on it.

"dF4cf" is the [Companion App template](https://github.com/datafundamentals/dF4cf). Paths starting `services/`, `packages/`, `apps/` or `tools/` are in it, and in each instance's copy under `instances/<name>/app/`.

## Built

- [create-instance.ts](../.agents/skills/saitl-setup/scripts/create-instance.ts) creates an instance with its own D1, R2 and KV, and re-creates it from the latest dF4cf keeping the data. [Design](INSTANCE_CREATION_DESIGN.md).
- The app has an Admin tab (add, edit, retire, restore, history, findings written by hand) and a Flow chart tab drawn from the active intents by a model on Cloudflare.
- `pnpm deploy:companion-app --apply-migrations` publishes an instance behind Cloudflare Access. [Prerequisites](CLOUDFLARE_PREREQUISITES.md).
- Deployed: `sp-finance`, `sp-marketing` and `sp-sales`, each at `https://<name>.standardpioneer.com`. Each sent signed-out data and sign-in requests to the login page.

## Set aside

### Parts of Phase 1 as first described that do not exist

These need a decision: build them, or move them to a later phase.

**1. Supervisor, and per-process repository and tooling.** The [README](../README.md) lists them under Phase 1; only the Companion App and its data services were built. Instances live inside this repository.
Start at: [saitl-supervisor-testing](../.agents/skills/saitl-supervisor-testing/SKILL.md) and the [architecture](../.agents/rules/saitl_architecture.md).

**2. The "what, not how" check.** The architecture says each intent is reviewed before it is accepted, and the README says the UI will not accept how-to wording. Nothing checks this today.
Start at: `docs/ADMIN_PANEL_SPEC.md` in dF4cf (build order step 4, advice only, saving must still work if the model is unreachable). Models are already reachable through `services/workers/companion-api/src/models.ts`; intents are saved in `intents.ts`, and the form is `packages/ui-lit/src/df-admin-intent-form.ts`. The model and prompt are not chosen.
Done when: the spec's acceptance test for an unavailable check passes, and a how-to statement gets a suggested rewording.

### Waiting on purpose

**3. A standard `intent.yaml` import.** Deferred until a few more instances show how the format changes.
So far: the YAML has a header (agent, scale, protocol, sometimes more), then domains with `name`, `priority`, `description`, and intents with `id`, `title`, `statement`. It was loaded with one-off scripts through `POST /api/intents` on the locally running app:

- `statement` = `Title: statement`
- `reason` = `N. Domain name. Domain description`
- `type` = chosen by hand from `invariant`, `find-a-way-invariant`, `best-effort`; the YAML does not give it
- Not stored: the header, priorities, `id` slugs

An import should refuse to load over existing intents. `GET /api/intents` returns newest first.

### Not built

**4. Taking a site offline, or removing an instance.** By hand in Cloudflare today: the Workers `saitl-<name>-app`, `-api` and `-auth` (with the custom domain and routes), the Access application `saitl-<name>`, then, only if the data is no longer wanted, the D1 database, R2 bucket and KV namespace `saitl-<name>`. Then `instances/<name>/`. Taking a site offline and deleting data should be separate commands.

**5. Addresses for other name prefixes.** `sp-*` gets `standardpioneer.com`; `my-*` is deliberately local; anything else has no address until set in `companion.config.json`. The map is `deploymentZones` in `create-instance.ts`. It hard-codes one domain in a public script, so someone else using `sp-` would be refused at deploy.

**6. Model decisions for text and video.** Only the flow chart uses a model for a decision. Candidates noted in December 2026: `clef-2` (text and images) and `clef-omni` (also video); check current availability. Third-party models need prepaid AI Gateway credits.

### Loose ends

**7. Flow charts have dead ends.** `sp-sales`: rejecting a proposal at the approval step leads nowhere, and "Deal won or lost?" has no path for a deal still open. `sp-marketing`: one decision's branch labels do not answer its question, and there is no rejection path.
Start at: the prompt and validation in `services/workers/companion-api/src/flowchart.ts`. A check that every decision and approval has a path for "no" would catch both.

**8. Refusing an unapproved person is untested on a live site.** Signed-out refusal is checked by the deploy command; signing in with an address that is not approved has not been tried. The smoke test runs only against a local app.

**9. The `cf` notice.** Wrangler 4.177.0 prints a notice recommending Cloudflare's `cf`. Recommendation: hide it, and do not migrate yet.

- Hide: set `WRANGLER_HIDE_BANNER=true` where Wrangler is run (`tools/deploy-scripts/src/run-companion-app-worker.ts`, `create-instance.ts`). Not yet tried.
- Migrate: `cf` uses `cloudflare.config.ts` and its own sign-in; the deploy command generates Wrangler configs, and the setup script calls Wrangler and reads its output. See [cf for Wrangler users](https://developers.cloudflare.com/cf/wrangler/). `cf migrate --dry-run` previews a conversion.
- One computer used here has `cf` 1.0.0-beta.20; 1.4.0 was current. An earlier session's notes on `cf` were not found.

**10. `my-abc` runs an older template.** Re-create it with `--recreate` if it is still wanted.

**11. A Cloudflare sign-in once expired without renewing** and stopped the API Worker at startup (`Token refresh failed`). `pnpm exec wrangler login` fixed it. The cause is unknown.

**12. The setup skill is a draft.** Instances were created by running the script directly, not by following [the skill](../.agents/skills/saitl-setup/SKILL.md) from a fresh session. That is the test of the "pushbutton" goal.

## Keep in mind

- Instances are copies. A change in dF4cf reaches one only after it is pushed to `main` and the instance is re-created, then deployed again.
- `companion.users.json` is ignored by Git and is the only local record of who may sign in.
- The smoke test writes to an instance's real database when storage is remote.
