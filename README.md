# A person in the loop

[![tests](https://github.com/Nwynmaok/person-in-the-loop/actions/workflows/tests.yml/badge.svg)](https://github.com/Nwynmaok/person-in-the-loop/actions/workflows/tests.yml)

**AI does the work, and a person approves it.**

These are four patterns from AI tools I've built at work. That work is internal, so each pattern
is rebuilt here from scratch, on invented data for an invented gym. Each folder has the problem,
the guardrail, a small runnable example with a test that proves the guardrail holds, how the
real tool was measured, and a link to its project and film on my site.

| Pattern | Guardrail | Result | Project and film |
|---|---|---|---|
| [Propose, then approve](01-propose-then-approve/) | Ideas from a chat channel become proposals in a weekly digest; only a person's approval files one as a ticket | In its first month: 5 digests, 15 proposals, 10 issues filed, and 14 duplicates caught with none filed | [How an idea becomes a ticket](https://d26w1xll8a7vpn.cloudfront.net/#projects-intake-pipeline) |
| [A read-only connector](02-read-only-connector/) | Read-only tools that return counts only, hide small groups, and never return names, emails or payment details | Staff ask Claude about the gym through 18 read-only tools | [Ask Laces](https://d26w1xll8a7vpn.cloudfront.net/#projects-laces-connector) |
| [Docs that follow the code](03-docs-follow-the-code/) | An AI proposes doc edits in one pull request; a person reviews and merges it before anything publishes | In its first 7 weeks: 66 production pull requests reviewed, ~240 updates published across an 80-page docs space, 100+ items flagged for human review, 3 silent production misconfigurations caught | [How the docs keep up](https://d26w1xll8a7vpn.cloudfront.net/#projects-docs-sync) |
| [Agents that cannot merge](04-agents-cannot-merge/) | Agents implement tickets and review pull requests; no agent may merge one | 92.2% agreement with my own calls on which tickets are ready, on the third test run (this measures the agent's readiness calls, not its code) | [How a change ships](https://d26w1xll8a7vpn.cloudfront.net/#projects-agentic-workflows) |

The results are from the real tools, not from the examples here. The films are captioned and
play without sound.

What broke along the way, and what changed because of it: [LESSONS.md](LESSONS.md).

More of my work: [my portfolio](https://d26w1xll8a7vpn.cloudfront.net)
