# SAitL - Supervising Agent _in the_ Loop

Like Human in the Loop. Except this is **_Supervising Agent_**, in the Loop

You only need a Supervising Agent when your agentic process is running a whole team of agents, doing different parts of the same business process.

## Key Feature: Workflow Orchestrator, then testing. Each, _by intent_.

Supervising Agent ➝ intent ➝ Workflow Orchestrator ➝ test ➝ (loop).

- Supervising Agent delegates task organization to Workflow Orchestrator
- Workflow Orchestrator organizes tasks by intent
- Supervising Agent then _**tests every run**_ against every intent.

This allows you to **_focus on intent_**, not the how-to minutiae that bogs down a human.

## Let's NOT Focus On the How

What vs How can be a long discussion. [Let's take that elsewhere.](docs/WHAT_v_HOW.md) 

The SAitL UI won't allow you to input how-to terminology.

## How We Phase Our Work:

- Phase 1 is a setup - do once only, for any new complex [team of] agents
- Then we loop through Phase 2-5 any time we change our understanding of the scope of work
- Phase 6 is the system when running unattended.

## Where it stands

The phases below describe the goal. As of 2026-12-27, part of Phase 1 is built: each process gets a deployed Companion App with its own data, intent editing and a flow chart. See [Phase 1 status](docs/PHASE_1_STATUS_261227.md) for what is not built.

## The 6 phases of Supervising Agent usage:

  Let's start with the finished result, then un-wind each phase and what it does.
  
#### Phase 6 _Unattended_ - Your complex agentic process is running unattended:

  - **Independent** - You don't Admin the complex process - except as called in.
  - **Team** - It is doing the work of many agents towards your single identified complex purpose.
  - **Background** - Runs in the background - deployed on Cloudflare OS
  - **Fit** - Receives human inputs _**from whoever is the best person to feed it**_ - such as perhaps new files that they create as part of their daily human work.
  - **RSI** - Improves it's own performance every day without intervention on your part.
  - **Self Healing** - Handles failures and hiccups automagically, mostly.
  - **Hygene** - Can clean up it's own mess, as it runs.
  - **Accessible** - It's work progress is view-able and even manageable in real time - from anywhere in the world, even on a phone.
  - **Flexible** - You can change your mind at any time, and add to or update any individual process, no matter how large or small the change.
  
#### Phase 5 - _**debugging**_ your scheduled runs:
  
  `Before **Unattended**, what were you doing to allow **Unattended** to happen?`

  - Everything seemed like it was running, but before phase 5 you were always starting the agentic processes manually
  - Phase 5 is to set everything up to run on automatic, and then debug and fix as it breaks in all the unexpected places.
  - Some agentic work will be set to run on a schedule, such as "Every hour do ..."
  - Other work will be set up to run on other triggers, such as "If a new ... file shows up ..."
  - In phase 5 your entire focus will be to use all of the relevant app UIs, your deployed Cloudflare OS UI, the Cloudflare UI, even your IDE and/or a Desktop frontier UI of your choice (Codex, Claude Code, Antigravity or similar), to debug an analyze what is happening, and make absolutely certain that everything is working perfectly - and if not, to apply the required fixes.
  - Phase 5 will call upon everything you learned in earlier phases 1-4
  
#### Phase 4 _**Deployment**_ - Remote Deployment to Cloudflare OS:
  
  `Before Unattended, what were you doing to allow Unattended to happen?`
  
  - Phase 4 is a short phase, because you've done all the hardest work.
  - In this phase, you "simply" deploy your working agentic processes to a remote version of Cloudflare OS.
  - There may be connections with Cloudflare or even other external resources that you need to set up. These are mostly admin tasks.
  - You know that you are still not done, but it's a nice milestone, nonetheless

#### Phase 3 - _**Local Testing**_:
  
  `Before Deployment, what were you doing to allow Deployment to happen?`
  
  - This may not be the scariest phase, but it is definitely the most tedious, time consuming, and the least pleasant. 
  - Phase 3 is where you start testing your workflow to see what happens when you flesh it out, put it to work.
  - Initially, you are doing most of your work in the Desktop frontier app where you can move fast and keep fixing what is broken, one thing at a time.
  - Everything that `almost works` demands your attention
  - Sometimes you are even dipping back into Phase 2 routines to take a different approach when something doesn't perform as suspected.
  - You are alternating back and forth between toolsets - sometimes working in your IDE, other times in Desktop AI apps, other times in Cloudflare OS.
  - The AI isn't your only concern - you are also perfecting your user's non-AI apps that run to either feed the AI agents, or to consume the information that the AI agents are creating.
  - In phase 3 you may frequently get discouraged, and wonder if all this agentic automation stuff is really worth it. Thoughts like "This would be easier if I just did it all manually."
  - Throughout this phase, you will be able to run your entire workflow using either Desktop frontier apps, and/or eventually local Cloudflare OS instances
  
#### Phase 2 - _**Workflow Orchestration**_:
  
  `Before Local Testing, what were you doing to allow Local Testing to happen?`
  
  - Phase 2 tests your ability to describe what you want, and the good news is you can leave out any detail you want (or just forget) - at least until the next turn.
  - The Workflow Orchestrator is akin to walking through the best toy store ever, and telling Santa's helper "... and that one, and this one, and ..." and it doesn't even care if you start at one end of the store, or another.
  - As you build your complex agentic Workflow process by declaring each intent, it is rebuilding the entire workflow with each new addition or update.
  - Each new "intent" provides you a new, revised visual workflow diagram. You won't catch every missing piece with that diagram - but it might help.
  - When you think you are finished with Phase 2 (You probably forgot a lot, but that's OK) you move on to Phase 3.
  - Phase 3 may return you to Phase 2 momentarily, many times. That's OK. 
  
#### Phase 1 - _**Punchbutton Setup**_:
  
  `Before Workflow Orchestration, what were you doing to allow Workflow Orchestration to happen?`
  
  - Simply name your new complex agentic process and give it a few configuration settings, then punch the button.
  - Your new Supervisor Agent is set up
  - Your consumers new companion app is written and deployed
  - Managed services are set up within back Cloudflare for persising data and files
  - Your code is written to your repository.
  - Tooling is setup for Phases 2-6
  - With this infrastructure created, you can "improve" your complex set of agents one declared intention at a time. Your infrastructure should be able to keep up (with nudges and fixes along the way).
