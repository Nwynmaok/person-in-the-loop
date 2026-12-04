# Agents that cannot merge

## The problem

AI agents can implement tickets and review each other's pull requests quickly. If an agent can
also merge, nothing stands between a confident mistake and the main branch.

## The guardrail

Agents do real work: they open pull requests, push changes, comment and review. But whether a
pull request may be merged is decided in one place, [`canMerge()` in src/policy.ts](src/policy.ts),
and the rule is:

- **only a person may merge.** Any agent's merge is refused, whatever else is true;
- **the checks must have passed;**
- **a person must have approved.** Agents' approvals are recorded but never count.

The code host ([src/host.ts](src/host.ts)) sends every merge through that rule, trusts its own
list of who is an agent and who is a person rather than what a caller claims, and keeps an audit
log that includes every refused action. When new code is pushed, the checks reset and any
approvals given before the push are dismissed. Agents are only ever
handed a handle that acts as themselves; they never hold the host itself.

## The example

An invented code host for the Ridgeline climber app, three invented tickets, two agents
(`builder-agent` implements, `review-agent` reviews) and two invented people.

The agents' work is played by a stand-in, [src/agents.ts](src/agents.ts): small, predictable
functions in the spot where models would sit, so the tests run offline and give the same result
every time. They get the host's ordinary methods and nothing that gets around the rule.

Run it (Node 22.12 or later):

```
npm install
npm run demo
npm test
```

The demo shows `builder-agent` opening a pull request for a ticket, the checks passing,
`review-agent` approving, both agents trying to merge and being refused, then a person approving
and another merging. It ends with the audit log, refusals included.

The tests prove that:

- **no agent can merge**, even when the checks passed and a person approved, and even when an
  agent claims to be a person; every refusal is in the audit log and the pull request stays open.
- **an agent's approval isn't enough**: a person can't merge on an agent's approval alone.
- **a person can't merge with checks failed or pending.**
- **new code needs a fresh approval**: after a push, the checks reset and earlier approvals no
  longer count until a person approves again.
- **an agent's handle can't act as anyone else** or report check results.
- **a person can merge** once the checks passed and a person approved.
- **agents do real work**: they can open, push, comment and review.
- **the rule can't be swapped out**: the policy object is frozen.

## How it was measured

On the third test run, the real pipeline's agent agreed with my own calls on which tickets are
ready 92.2% of the time. That measures the agent's readiness calls, not its code. This example
doesn't measure anything; it shows the merge rule.

This pipeline replaced an earlier one with seven agents; [LESSONS.md](../LESSONS.md) says why.

## The project and its film

[Agents that cannot merge on my portfolio site](https://d26w1xll8a7vpn.cloudfront.net/#projects-agentic-workflows),
where the film "How a change ships" plays (captioned, no sound).
