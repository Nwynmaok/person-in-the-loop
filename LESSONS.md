# What broke, and what changed

## A seven-agent pipeline, retired

An earlier agent pipeline I built had seven agents. It was retired: model compatibility, harness
limits and frequent updates kept breaking its routines. Its lighter successor is what runs now:
the agent pipeline in [Agents that cannot merge](04-agents-cannot-merge/).
It has fewer agents, fewer handoffs and fewer routines, and it adds tests, evaluators and human
gates.

**The lesson:** every agent, handoff and routine is one more thing that can break when a model,
a harness or a tool changes underneath it. Keep fewer of them, and put tests and a person around
the ones you keep.

## Sharper definitions moved the number

On the third test run, the agent's calls on which tickets are ready agreed with my own 92.2% of
the time. (That measures its readiness calls, not its code.) Between the first run and the
third, we tuned how its responses described severity and which cases required a verdict. I also
went through every disagreement, redefined what "ready" meant, and tightened the definitions.

**The lesson:** when an agent disagrees with you, check the definitions before the agent. The
number moved when the definitions got sharper.

## People restate themselves

In the intake pipeline's first month it caught 14 duplicates and filed 10 issues. The way we
come up with ideas, we restate ourselves a good amount, so catching those duplicates mattered.

**The lesson:** catching duplicates isn't an edge case in a tool like this. It's a main part of
the job.

## Seven versions of the docs sync

The docs sync is now on its seventh version, fully rolled out. What drove the changes: working
with different versions of the Atlassian MCP connector, getting token usage down, and moving the
checks into GitHub Actions and the pull requests to GitHub.

**The lesson:** as with the retired pipeline, the tools underneath keep changing. Plan for new
versions, and watch what each run costs.

## The connector grew toward what people asked

The read-only connector gained more detail over time: more visibility into the app for the AI,
and the metrics stakeholders cared about.

**The lesson:** let the questions people actually ask decide what the tools offer.
