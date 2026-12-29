# Design: Creating a Companion App Instance

**Status:** built as [create-instance.ts](../.agents/skills/saitl-setup/scripts/create-instance.ts). Run for real with local and remote storage, including re-creating remote instances. Three instances (`sp-finance`, `sp-marketing`, `sp-sales`) have been deployed.

## Goal

Give a name and a few settings; get a Companion App that runs on your computer and reads and writes its own D1, R2 and KV on Cloudflare.

Out of scope: the Supervisor, and removing an instance.

Deployment is a separate command in the instance's app, `deploy:companion-app`, taken from dF4cf. The script only chooses the address: the name's prefix picks the domain from `deployment-zones.json`, a private file at the repository root that Git ignores ([example](../deployment-zones.example.json)); other names get no address unless one is set in `app/companion.config.json`, which re-creating the instance keeps.

## Command

```bash
node .agents/skills/saitl-setup/scripts/create-instance.ts my-abc --user you@example.com
```

| Input | Required | Default |
|---|---|---|
| Instance name: lowercase letters, digits, hyphens; at most 40 characters | Yes | |
| `--user`, repeated for each approved user | Yes | |
| `--identity`, the local test identity | No | The first user |
| `--account`, the Cloudflare account ID | Only with several accounts | The one account |
| `--storage local`, to skip Cloudflare | No | `remote` |
| `--dry-run`, to print the plan and change nothing | No | Off |
| `--template`, another dF4cf repository to copy | No | GitHub |

No input is a secret. The script lives in the setup skill, is TypeScript run by Node, and has no dependencies, so it runs before anything is installed.

## Result

```
instances/my-abc/
  instance.json    # source commit, date, resource IDs, and progress of each step
  app/             # copy of dF4cf, without its Git history
```

Settings stay where the app reads them: `app/companion.config.json` and `app/companion.users.json`.

| Item | Value |
|---|---|
| D1 database, R2 bucket, KV namespace | `saitl-my-abc` |
| Workers, when deployed | `saitl-my-abc-api`, `saitl-my-abc-auth`, `saitl-my-abc-app` |
| Ports (app, auth, API) | Slot *n*: 4178, 8787, 8788, each plus 10*n*. Instances start at slot 1; slot 0 is dF4cf itself. |

## Steps

| # | Step | Changes | Stops if |
|---|---|---|---|
| 1 | **Check** the name, Node, pnpm, Git, free ports | Nothing | Anything is missing (all problems listed at once) |
| 2 | **Fetch** the latest dF4cf `main` from GitHub and record the commit | Temporary folder | It cannot be fetched, or its settings version is not the one the script knows |
| 3 | **Copy** into `app/`, leaving out `.git`, `.vscode`, `WHAT_THIS_FOLDER_IS.md` and the root `README.md` | Local | `app/` already holds something this script did not make |
| 4 | **Configure** name, ports and users, with `storage: local` | Local | |
| 5 | **Prove it locally:** install, build, unit tests | Local | Any fail |
| 6 | **Check Cloudflare:** signed in, account chosen, R2 enabled, no resource already called `saitl-my-abc` | Nothing | Any fail |
| 7 | **Create** D1, R2 and KV, and record their IDs | Cloudflare | A command fails |
| 8 | **Switch** to `storage: remote`, run `preflight`, apply migrations | Cloudflare | An ID does not match its name |
| 9 | **Smoke test:** create, read, update and delete in each store, then remove the test records | Cloudflare | Any fail |
| 10 | **Report** where it is and how to start it | Nothing | |

Nothing is created on Cloudflare until the copy has built and passed its tests. With `--storage local`, steps 6 to 8 are replaced by a local database migration, and the smoke test runs against simulated data. Running again later with `--storage remote` moves the instance to Cloudflare; local data is not carried over.

## When something fails

- **Run the same command again.** `instance.json` records finished steps, and the script continues from the first unfinished one.
- **Interrupted while creating a resource:** the script records its intent first. On the next run it may adopt a resource of that name only if this instance recorded that intent.
- **A resource exists that this instance did not create:** stop. Never adopt it.
- **Nothing is deleted automatically.** The script lists what it created.

## Re-creating an instance

```bash
node .agents/skills/saitl-setup/scripts/create-instance.ts my-abc --recreate
```

This replaces the files in `app/` and **keeps the Cloudflare resources and their data**.

| Kept | Replaced or lost |
|---|---|
| `instance.json`, including the resource IDs and account ID | Everything else in `app/`, including your changes to the app |
| `app/companion.users.json` | Local simulated data in `.wrangler/`, and other files in `app/` that Git ignores |
| D1, R2 and KV, with their data | |

- **Ownership comes from `instance.json`,** which sits outside `app/`. The resource IDs are recorded there, and `companion.config.json` is written from it. Without that file the script will not adopt the resources.
- **The new copy is built and tested in a temporary folder first,** then swapped in. A failure leaves the old `app/` as it was.
- **It refuses if work could be lost:** `app/` has uncommitted changes, or is ignored by Git and so has no history. `--discard-changes` overrides this.
- **Committed changes to the app are overwritten too.** Git still has them, and the diff shows what changed before you commit.
- **The newest dF4cf `main` is used,** and the old and new commits are printed. `--same-commit` rebuilds from the recorded one.
- **Database changes are not undone.** Steps 6 to 9 run again without creating anything. `instance.json` records the migrations applied to the database. If the new copy lacks one or has changed it, the script stops before replacing `app/`.

## What the script expects from the template

The script knows nothing about the app's code. It relies only on these, so the template can change freely behind them:

| Contract | Exists |
|---|---|
| `companion.config.json`, `schemaVersion` 2 | Yes |
| `companion.users.json` | Yes |
| `pnpm build` | Yes |
| `db:migrate` and `preflight` in the API Worker | Yes |
| `pnpm test:unit`, without browser tests | Yes |
| `pnpm smoke`: starts the app, runs the create-to-delete checks, stops it | Yes, tried with local and remote storage |

The smoke test belongs to the template because only the template knows its own routes. It also adds, edits, retires and restores an intent. With remote storage it allows up to 90 seconds for KV, which can serve an old value after a change.

## Before running with Cloudflare

Cloudflare prerequisites A and B in the [checklist](CLOUDFLARE_PREREQUISITES.md) must be met.

## Tests

```bash
node --test .agents/skills/saitl-setup/scripts/create-instance.test.ts
```

They use stand-ins for pnpm and Git, so they download, commit and create nothing.

## Decisions

The script follows these recommendations.

| # | Question | Recommendation |
|---|---|---|
| 1 | Latest dF4cf `main`, or a pinned commit that was tested? | **Latest**, as the architecture rule says. The risk is that a bad push to `main` breaks every new instance. Steps 2 and 5 catch this before Cloudflare is touched. |
| 2 | Ask for confirmation before creating Cloudflare resources? | **No.** Running the command is the consent, and it can never take over an existing resource. `--dry-run` shows the plan. |
| 3 | Should the script leave the app running? | **No.** It exits when verified. The skill then starts the app and reports the address, so no hidden processes are left. |
| 4 | Run browser tests during creation? | **No.** They need a browser download and use simulated data. The smoke test checks the real thing. |

## Notes

- Files an instance publishes with this public repository include the account ID and resource IDs. Email addresses stay in the ignored users file.
- The script never runs `git add` or `git commit`.
- The static-site embedding tools are copied along. Removing them would mean editing more of the template.
