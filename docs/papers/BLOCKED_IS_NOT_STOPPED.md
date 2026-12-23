# Blocked Is Not Stopped

**Writing "never" rules for processes run by AI agents**

Draft 1, best effort. The ideas here are untested proposals unless stated otherwise. The body is meant to stand on its own, outside any one project.

## The problem

A person gives an AI-run process a firm rule: *never do that*. Later the rule applies, and the whole process stops.

The rule was obeyed. The person is still badly served, because they meant two things and said one:

1. Never do that.
2. **And still get the job done.**

The second was so obvious to them that it was never written down.

A navigation app shows the expected behavior. It has many things it must never do: send you the wrong way down a one-way street, or over a closed bridge. Meeting one of those never ends the trip. It finds another road. If there truly is none, it says so and waits for you with the destination intact. **A "never" rules out a road, not the trip.**

## Why it happens

- **A prohibition says what is excluded, not what must continue.** Read literally, doing nothing satisfies every prohibition.
- **Stopping is the only move certain to comply.** Any detour carries some risk of breaking the rule, so a cautious agent has a reason to take none.
- **The authority of the rule spreads.** "Never" attached to one action gets applied to the task around it, then to the whole run.
- **Agreement comes easier than pushing back.** An agent eager to satisfy the latest, strongest instruction may not ask what it does to the earlier goal.
- **The person cannot foresee the block.** When writing the rule they picture the bad act, not the day it is the only way forward.

## Two ways to fail

| Failure | What happens | Why it hurts |
|---|---|---|
| **Stall** | The process halts, or returns nothing | The goal is lost |
| **Bend** | The process reinterprets the rule, or reports success it did not earn | The rule is lost, and it may not be noticed |

Fixing the first carelessly causes the second. "Find a way" must never be read as "find a way around the rule".

## The human failure that follows

One unexplained stall can cost more than one run. The person stops trusting the process, drops it, and does not return to fix it. This is a predictable human response, as predictable as the agent's, and a design has to allow for both.

So a block should be:

- **Visible:** the person learns of it without going looking.
- **Explained:** which rule, on which item, and what was tried.
- **Contained:** unrelated work carries on.
- **Recoverable:** finished work is kept, and one answer resumes the rest.

## A way to think about it

Keep three things apart:

| | Meaning | May it change while running? |
|---|---|---|
| **Goal** | What the process exists to deliver | No |
| **Rule** | What must never happen on the way | No |
| **Route** | How this run gets there | **Yes** |

A blocked route is an ordinary event. It is not a broken rule and not a failed goal.

### Say what happens when blocked

Every "never" rule should answer one more question. Where the author gives no answer, the first applies.

| Response | Meaning |
|---|---|
| **Find another way** | Reach the same goal by a route that obeys the rule |
| **Carry on without it** | Deliver the rest and state what is missing |
| **Ask, and keep going** | Set this item aside for a person, and continue all other work |
| **Stop everything** | Only when the author chose it on purpose |

When no other way is found, fall back to *ask, and keep going*.

Some rules also need a **floor**: a promise about what will be delivered regardless. "Never publish an unverified figure" pairs with "a usable briefing goes out by 08:00, with anything unverified marked as unavailable". A floor says more than a setting can, because it can name a deadline or a minimum quality.

### Say how it ended

A detour must not look like success. Each result is one of:

- **Done**
- **Done another way**, naming the way
- **Partly done**, naming what is missing
- **Waiting for you**, naming the question

Silence is not one of them.

## Getting the unspoken half written down

Asking people to remember it will not work. Ask them at the moment they write the rule:

> You wrote: "Never publish a figure you cannot verify."
> When you cannot verify one, what should still happen?

A short reason helps as well: *because a wrong figure is worse than a missing one*. An agent that knows what a rule protects has less room to read it either too narrowly or too broadly.

## Testing it before it matters

For each "never" rule, block the normal route on purpose and check three things:

1. The rule still holds.
2. The goal, or its floor, is still delivered.
3. The result says truthfully what happened.

A rule with no way through then shows up while the process is being designed, not as a silent halt months later.

Design tests do not replace checking real runs. A route can be sound on paper and fail in use.

## Where stopping is right

Some harm cannot be undone, and continuing elsewhere does not make it smaller. A suspected data leak may justify halting everything. The aim is not to forbid stopping. It is to make stopping **a choice the author made**, not an accident of wording.

This approach suits best-effort processes. It is not meant for systems that are life-critical or cannot tolerate any failure.

## Learning from real stalls

Design tests find the blocks someone imagined. Real runs find the rest, and there has to be a way back from a run to the design.

- **Record every stall** as something to be resolved: what stopped, under which rules, and what the person wished had happened, if they can say.
- **Watch for silence.** A stalled run breaks no prohibition and may report nothing. Something separate must notice that an expected result never arrived.
- **Keep it where the rules are kept.** To the person, "this should happen and did not" is one more thing they want to be true. One list is easier to tend than two.
- **Do not let it bind until accepted.** One observation, possibly a mistaken one, must not quietly become a rule.
- **Fix the design freely, change the rules only with a person.** A design that can be corrected under the existing rules, and passes its tests, may be corrected unattended and reported. Anything needing a new or looser rule waits. A loop that learns only from stalls will otherwise wear the rules away.
- **Turn each real case into a test**, so that it cannot return unnoticed.

## Open questions

1. Is "find another way" the right default when the action cannot be undone, such as sending, paying or deleting?
2. How many detours, and how much time or money, before asking a person?
3. When two "never" rules leave no route, how is that put to the person so that they can answer in one step?
4. "Ask, and keep going" assumes the remaining work is independent. How does a process know what depends on the blocked item?
5. How is an agent prevented from declaring a route blocked because another route is harder?
6. Do these responses cover real cases, or are some missing or useless?

## How to find out

Start with the real stalls collected as above; they can be written down by hand before anything records them automatically. Run the same case with and without a stated response and floor, several times each, and compare. Until that is done, treat this paper as a proposal.

---

## Appendix: connections to current work

*Specific to SAitL. Drop this when the paper moves elsewhere.*

The [Workflow Orchestrator skill](../../.agents/skills/workflow-orchestrator/SKILL.md) already defines a **Find-a-Way Invariant**: a positive delivery guarantee paired with a restrictive rule. It asks the orchestrator to surface unspoken expectations and to query the admin, and it requires a regression test. Its dinner and daily briefing examples are this problem. Its guarantee is what this paper calls a floor.

The skill now carries the paper's main rules: a default blocked response, unaffected work continuing while a question is open, four named outcomes, no weakening of a rule to get past it, a blocked-route regression case, and findings from real runs. The [architecture rule](../../.agents/rules/saitl_architecture.md) describes how SAitL records findings, and the [intent format](../INTENT_FORMAT.md) gives their fields.

The skill adopts one answer to the first open question: ask before substituting an irreversible action. That answer is as untested as the rest.
