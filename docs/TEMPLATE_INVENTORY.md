# Companion App Template Inventory

**Status:** describes the template at `eea0f88`. What a new instance must set in [dF4cf](https://github.com/datafundamentals/dF4cf). First surveyed at `356b30a`.

Paths are relative to dF4cf.

## 1. Settings an instance fills in

Nothing is replaced in code. Creation writes two files.

`companion.config.json` (committed):

| Setting | Meaning | Source |
|---|---|---|
| `name` | Names the D1 database, R2 bucket and KV namespace; Workers are `<name>-api`, `<name>-auth` and, for the page, `<name>-app` | `saitl-<instance>` |
| `storage` | `local` (simulated) or `remote` (Cloudflare) | Script sets `remote` |
| `accountId` | Cloudflare account | `wrangler whoami` |
| `d1DatabaseId`, `kvNamespaceId` | Resource IDs | Created by script |
| `ports` | App, auth and API ports, different for each instance running at once | Script |
| `deployment` | Site origin, zone and Access audience | Script sets the origin and zone for `sp-*`; the deploy command writes the audience |

`companion.users.json` (ignored by Git): approved users and the local test identity. `companion.users.example.json` is used while it is missing.

In an instance inside SAitL, `companion.config.json` is published with the public repository. `companion.users.json` is not.

## 2. Names

Internal names are neutral (`companion-app`, `CompanionApp`) and never change per instance.

The app's page title and heading come from `name`, without its `saitl-` prefix. **Still literal:** the embedding pages in `_bundle/` say `Companion App`.

## 3. Secrets

None found by a pattern search of current files. Git history was not scanned. Deploying needs an API token, kept outside the repository (see [prerequisites](CLOUDFLARE_PREREQUISITES.md)).

## 4. Leave out of an instance

| Item | Why |
|---|---|
| `.vscode/settings.json` | Personal editor colors |
| `WHAT_THIS_FOLDER_IS.md`, root `README.md` | About the template; an instance gets its own `README.md` |

Keep `LICENSE`: the MIT license requires the notice to travel with copies.

**Undecided:** the static-site embedding tools (`_bundle/`, `rollup.config.js`, `copy-app-bundle.mjs`, `bundle-release.mjs`, `write-bundle-manifest.mjs`). They put the app inside another website, which SAitL has not asked for.

## 5. Placeholders and the final check

The template ships `example.com`, `admin@example.com`, and IDs made of zeros ending in `f001`. The scripts refuse to use Cloudflare while these remain.

Creation should also fail if a placeholder is found in a new instance's settings.

## 6. Not yet verified

- That someone who is not on the approved list is refused on a deployed app.
- The static-site embedding route (`_bundle/`).
