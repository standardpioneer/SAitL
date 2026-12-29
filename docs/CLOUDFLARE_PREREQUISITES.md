# Cloudflare Prerequisites for Phase 1

**Status:** used to create and deploy the `sp-*` instances (December 2026). Not yet tried on a new computer or a new Cloudflare account.

The one list of Cloudflare setup needed for a SAitL instance. Work top to bottom: A and B are done once, C once per instance, D only when deploying.

An instance runs on your computer using remote D1, R2 and KV, and can then be deployed to its own web address.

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

Once per account:

| # | Requirement | Who |
|---|---|---|
| D1 | The domain is active on Cloudflare, in the same account as the instance | You |
| D2 | Zero Trust turned on, with a login method (such as one-time PIN) | You |
| D3 | An API token with `Account > Access: Apps and Policies > Edit`, saved as `CF_ACCESS_API_TOKEN=<token>` in `~/.config/companion-app/.env` | You |

Once per instance, in `instances/<name>/app/`:

| # | Requirement | Who |
|---|---|---|
| D4 | A web address. Prefixes listed in your `deployment-zones.json` (copy `deployment-zones.example.json`) get `https://<name>.<domain>`; for others, set `deployment.siteOrigin` and `zoneName` in `companion.config.json` | Script, or you |
| D5 | The people who may sign in, in `companion.users.json` | You |
| D6 | `pnpm deploy:companion-app --apply-migrations` | You |

The deploy command creates or updates the Access application (named `saitl-<instance>`), records its audience tag, publishes the page and both Workers, and fails unless a signed-out visitor is sent to the login page. Access covers `/api/*` and `/cf-auth/_protected/*`; the page is public.

The users file is the source of truth: a deploy replaces the Access policy, so changes made to it in the dashboard are lost. To add or remove someone, edit the file and deploy again.

## Secrets

| Secret | Needed for | Where it lives |
|---|---|---|
| Wrangler login token | A to D | Stored by Wrangler in your home folder |
| Cloudflare API token | D | `~/.config/companion-app/.env`, outside every repository; never in chat |

Account IDs, resource IDs, domain names and Access audience tags are not secrets, but in a public repository anyone can read them.

## Not yet confirmed

- Whether enabling R2 requires a payment method.
- The setup of D1 to D3 from scratch; the account used so far already had the domain and Zero Trust.

## Sources

- [Remote bindings](https://developers.cloudflare.com/workers/local-development/bindings-per-env/)
- [R2 setup](https://developers.cloudflare.com/r2/get-started/)
- [Cloudflare Access for Workers](https://developers.cloudflare.com/workers/configuration/cloudflare-access/)
