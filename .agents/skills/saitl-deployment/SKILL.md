---
name: saitl-deployment
description: Draft skill for deploying a working SAitL process to Cloudflare OS.
---

# SAitL Deployment

**Status: Draft.** This skill records initial requirements, not a complete deployment procedure. Tell the user it is incomplete; do not claim deployment is complete on its basis.

## Intended Scope

- **Phase 4:** Deploy a working process to Cloudflare OS.

Follow the [SAitL architecture](../../rules/saitl_architecture.md).

## Initial Requirements

- Deploy the process that was tested locally to remote Cloudflare OS. This is separate from the Companion App deployment in Phase 1.
- Identify the intended deployment target, access, and external resource connections before deployment. Use secure authentication methods and do not put credentials in chat or the repository.
- Preserve the relationship between the deployed workflow and its accepted intent version. Verify the deployment and its required connections, and report failures or anything not yet verified.
- Treat deployment as a milestone, not proof of unattended operation. Scheduled and event-triggered runs are set up and debugged in Phase 5.

The local-to-remote handoff, deployment procedure, and verification steps still need to be designed and tested.
