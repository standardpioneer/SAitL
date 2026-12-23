# Cloudflare Prerequisites for Phase 1

**Status: Draft.** Not yet tested end to end.

The one list of Cloudflare setup needed for a SAitL instance. Work top to bottom: A and B are done once, C once per instance, D only when deploying.

**Scope now:** the Companion App runs locally and uses remote D1, R2 and KV. Deployment (D) comes later.

## A. Once per computer

| # | Requirement | Who | Check |
|---|---|---|---|
| A1 | Node 22.18 or later | You | `node -v` |
| A2 | pnpm 10 | You | `pnpm -v` |
| A3 | Wrangler, installed with each instance (no global install) | Script | `pnpm exec wrangler --version` |
| A4 | Signed in to Cloudflare: `pnpm exec wrangler login` | You | `pnpm exec wrangler whoami` |

A3 and A4 run from inside an instance, so they follow its first `pnpm install`.

## B. Once per Cloudflare account

| # | Requirement | Who | Check |
|---|---|---|---|
| B1 | A Cloudflare account, and its account ID | You | `pnpm exec wrangler whoami` |
| B2 | R2 enabled (a checkout step in the dashboard) | You | `pnpm exec wrangler r2 bucket list` |

## C. Once per instance

[create-instance.ts](../.agents/skills/saitl-setup/scripts/create-instance.ts) does this section; see the [design](INSTANCE_CREATION_DESIGN.md).

Every instance gets its own resources, named `saitl-<instance>`. An instance name uses lowercase letters, digits and hyphens, at most 40 characters.

| # | Requirement | Who | Command |
|---|---|---|---|
| C1 | List of approved users, and the local test identity | You | |
| C2 | D1 database | Script | `wrangler d1 create <name>` |
| C3 | R2 bucket | Script | `wrangler r2 bucket create <name>` |
| C4 | KV namespace | Script | `wrangler kv namespace create <name>` |
| C5 | Record the name, account ID and new IDs in `companion.config.json` | Script | |
| C6 | Set `"storage": "remote"` for local runs | Script | |
| C7 | Apply database migrations | Script | `pnpm --filter @df/companion-api-worker db:migrate` |
| C8 | Create, read, update and delete against each store | Script | |

Rules for the script:

- Check A and B before changing anything, and report every missing item at once.
- If a resource with the intended name already exists, stop and ask. Never adopt it silently.
- Confirm that each recorded ID belongs to a resource with the expected name (`pnpm --filter @df/companion-api-worker preflight`).
- Keep email addresses in `companion.users.json`, which Git ignores, because the repository is public.

Remote resources hold real data: local test writes change it, and usage can be billed.

## D. Only when deploying

| # | Requirement | Who |
|---|---|---|
| D1 | A domain active on Cloudflare | You |
| D2 | Zero Trust enabled on the account | You |
| D3 | A self-hosted Access application for the app's hostname | To be decided |
| D4 | An Allow policy listing the approved users (Access denies by default) | To be decided |
| D5 | The application's audience (AUD) tag, recorded in the instance settings | To be decided |
| D6 | Worker routes on that domain | Script |

Wrangler does not create Access applications or policies. They are made in the dashboard or through the API, and the API route needs an API token.

## Secrets

| Secret | Needed for | Where it lives |
|---|---|---|
| Wrangler login token | A to C | Stored by Wrangler in your home folder |
| Cloudflare API token | D, only if Access is scripted | To be decided; never in the repository or chat |

Account IDs and resource IDs are not secrets, but in a public repository anyone can read them.

## Not yet confirmed

- That `wrangler login` alone is enough for remote bindings. The Cloudflare pages checked do not say.
- Whether enabling R2 requires a payment method.

## Sources

- [Remote bindings](https://developers.cloudflare.com/workers/local-development/bindings-per-env/)
- [R2 setup](https://developers.cloudflare.com/r2/get-started/)
- [Cloudflare Access for Workers](https://developers.cloudflare.com/workers/configuration/cloudflare-access/)
