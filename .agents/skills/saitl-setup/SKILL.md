---
name: saitl-setup
description: Draft skill for setting up a SAitL process, Companion App, services, and tooling.
---

# SAitL Setup

**Status: Draft.** This skill records initial requirements, not a complete setup procedure. Tell the user it is incomplete; do not claim setup is complete on its basis.

## Intended Scope

- **Phase 1:** Create the initial process, Supervisor, Companion App, services, and tooling.

Follow the [SAitL architecture](../../rules/saitl_architecture.md), including its Companion App source requirements.

## Initial Requirements

- Start with a process name and the configuration needed for setup. Allow little or no business intent at this stage; do not invent missing intent.
- Gather the deployment configuration and authorized Cloudflare access needed for the Companion App, such as the target account and deployment location. The exact inputs and provisioning process remain to be determined.
- Use secure authentication methods for any required credentials. Do not ask the user to paste secrets into chat or commit them to the repository.
- Set up the process's Supervisor, independent Companion App, managed data and file services, repository, and tooling for later phases. The Companion App is to be deployed in Phase 1.
- Keep the intent collection, Workflow Orchestrator, and Supervisor distinct. Intent creation and updates belong to the Companion App Admin panel.
- Verify that the expected components are present and that the Companion App deployment and configured persistence work. Report missing prerequisites, failures, and anything not yet verified rather than presenting a partial setup as complete.

The setup procedure, configuration inputs, and verification steps still need to be designed and tested.
