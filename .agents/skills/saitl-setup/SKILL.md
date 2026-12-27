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

Creating an instance does not publish it. `sp-*` instances get the address `https://<name>.standardpioneer.com`; other names get none. To publish one, run in its `app/` folder, only when the user asks:

```bash
pnpm deploy:companion-app --apply-migrations
```

It needs an API token for Cloudflare Access in `~/.config/companion-app/.env`; the command explains how to make one. The user creates and saves the token. Do not ask them to paste it into the chat, and do not read that file.

## Initial Requirements

- Start with a process name and the configuration needed for setup. Allow little or no business intent at this stage; do not invent missing intent.
- Gather the deployment configuration and authorized Cloudflare access needed for the Companion App, such as the target account and deployment location. The exact inputs and provisioning process remain to be determined.
- Use secure authentication methods for any required credentials. Do not ask the user to paste secrets into chat or commit them to the repository.
- Set up the process's Supervisor, independent Companion App, managed data and file services, repository, and tooling for later phases. The Companion App is to be deployed in Phase 1.
- Keep the intent collection, Workflow Orchestrator, and Supervisor distinct. Intent creation and updates belong to the Companion App Admin panel.
- Verify that the expected components are present and that the Companion App deployment and configured persistence work. Report missing prerequisites, failures, and anything not yet verified rather than presenting a partial setup as complete.

The setup procedure, configuration inputs, and verification steps still need to be designed and tested.
