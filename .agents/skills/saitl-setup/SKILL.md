---
name: saitl-setup
description: Draft skill for setting up a SAitL process, Companion App, services, and tooling.
---

# SAitL Setup

**Status: Draft.** This skill records initial requirements, not a complete setup procedure. Tell the user it is incomplete; do not claim setup is complete on its basis.

## Intended Scope

- **Phase 1:** Create the initial process, Supervisor, Companion App, services, and tooling.

Follow the [SAitL architecture](../../rules/saitl_architecture.md), including its Companion App source requirements.

## Create the Companion App

[`scripts/create-instance.ts`](scripts/create-instance.ts) does this part. Run it from the repository root; do not repeat its steps by hand. Behavior and failure handling: [instance creation design](../../../docs/INSTANCE_CREATION_DESIGN.md).

1. Check [prerequisites A and B](../../../docs/CLOUDFLARE_PREREQUISITES.md). If Wrangler is not signed in, the user signs in; never ask for credentials.
2. Get the instance name and the approved users' email addresses.
3. Show the plan, and confirm the name with the user:

   ```bash
   node .agents/skills/saitl-setup/scripts/create-instance.ts <name> --user <email> --dry-run
   ```

4. Run the same command without `--dry-run`. It creates D1, R2 and KV on Cloudflare unless `--storage local` is given.
5. If it stops, report what it said. After the problem is fixed, run the same command again. Do not delete resources or edit `instance.json` to get past it.
6. Start the app as the script reports, confirm the page answers, and give the user the address.

`--recreate` replaces `instances/<name>/app/`. Use it only when the user asks, and `--discard-changes` only after they agree to lose the work.

This covers only the Companion App. The Supervisor does not exist yet.

Creating or copying an instance, and deploying one, warns when every approved user is a placeholder such as `admin@example.com`: nobody could sign in to it once published. Pass the warning on to the user.

Creating an instance does not publish it. The address comes from the name's prefix in `deployment-zones.json` at the repository root, as `https://<name>.<domain>`; a prefix set to `null`, or not listed, gets none. The file is private and ignored by Git, so a new clone or worktree needs it: copy `deployment-zones.example.json`, and ask the user for their domains. `df-*` instances hold canonical generic designs. To publish one, run in its `app/` folder, only when the user asks:

```bash
pnpm deploy:companion-app --apply-migrations
```

It needs an API token for Cloudflare Access in `~/.config/companion-app/.env`; the command explains how to make one. The user creates and saves the token. Do not ask them to paste it into the chat, and do not read that file.

## Copy or move an Instance

[`scripts/copy-instance.ts`](scripts/copy-instance.ts) makes a new instance from an existing one: its app with any changes made to it, its `workflow/` and other folders, new D1, R2 and KV, and a copy of the data. The source is only read. Run it from the repository root:

```bash
node .agents/skills/saitl-setup/scripts/copy-instance.ts <source> <target> --dry-run
```

Run it again without `--dry-run`. If it stops, fix what it reports and run the same command; a Cloudflare `internal error` has passed on a second try. `--verify` compares the data of the two later. Ask the user first if the source's data may be seen by the target's approved users: the copy gets the same ones.

It does not do these. Do them after it:

1. **Rename in files.** `workflow/`, and any other copied folder, still name the source. Change the names, run `draw.mjs` and `workflow.test.mjs`.
2. **Save the renamed workflow** with `PUT /api/workflow` on the copy running locally, so that the record names its own instance.
3. **Leave intents alone.** List any that name the source or its neighbours; only the Admin changes them.
4. **Publish,** if asked, as above. The address follows the name prefix (`deployment-zones.json`).

**A move is a copy, then removing the source.** Removing is a separate step that cannot be undone, so do it only when the user asks, after they have used the copy. The source has Workers `saitl-<name>-app`, `-api` and `-auth`, the custom domain, an Access application, D1, R2, KV and `instances/<name>/`. Until then both exist and drift apart; `--verify` shows the difference.

## Initial Requirements

- Start with a process name and the approved users. Allow little or no business intent at this stage; do not invent missing intent.
- Use secure authentication methods for any required credentials. Do not ask the user to paste secrets into chat or commit them to the repository.
- Keep the intent collection, Workflow Orchestrator, and Supervisor distinct. Intent creation and updates belong to the Companion App Admin panel.
- Verify that the expected components are present and that configured persistence works, and for a deployed app that signed-out visitors are turned away. Report missing prerequisites, failures, and anything not yet verified rather than presenting a partial setup as complete.

Built: the Companion App, its Cloudflare data services, and deployment. Not built: the process's Supervisor, and any separate repository or tooling for later phases. See [Phase 1 status](../../../docs/PHASE_1_STATUS_261227.md).

There is no setup procedure yet for the parts that are not built.
