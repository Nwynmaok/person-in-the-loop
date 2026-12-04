# Propose, then approve

## The problem

Good ideas get posted in a team chat and then scroll away. An AI can gather them up, but if it
files tickets itself, the tracker fills with ideas nobody agreed to, and with the same idea
filed several times.

## The guardrail

The AI only proposes. Each week it sweeps the channel into a digest of proposals, and marks
anything that repeats an existing ticket or another proposal. Nothing is filed until a person
approves, and only [`approve()` in src/approval.ts](src/approval.ts) can issue an approval:

- the approver must be a listed person, never the AI (`intake-assistant`);
- duplicates are never offered for filing, and the tracker itself refuses a second ticket for
  an idea that already has one, even one filed in an earlier week. (It knows an idea by the
  topic the digest gives it, so it relies on the digest coming from the sweep.)
- the tracker accepts only approvals that `approve()` actually issued, so an object that merely
  looks like one is refused, and each approval works once;
- once a ticket is filed, its key is posted back in the thread the idea came from.

In this example the approver is a name passed in; a real tool would take it from whoever is
signed in.

## The example

A week of invented messages from the staff channel of **Ridgeline Bouldering**, an invented
climbing gym: an auto-belay that keeps sticking (raised three times, in different words), chalk
bucket refills, a beginner route colour key, a lost-and-found shelf, two ideas that repeat
existing tickets, and some chatter.

The AI's part is played by a stand-in, [src/proposer.ts](src/proposer.ts): a small, predictable
function in the spot where a model would sit, so the tests run offline and give the same result
every time. It can't file anything: it doesn't import the tracker, the chat or the approval code.

Run it (Node 22.12 or later):

```
npm install
npm run demo
npm test
```

The demo prints the digest (four proposals, seven duplicates, three messages of chatter), then a
person approving one proposal, which files ticket RB-105 and posts "Filed as RB-105" in its
thread, then the AI trying to approve in its own name and being refused. Then comes the next
week: the sweep sees last week's ticket, lists the chalk idea raised again as already covered,
proposes one new idea, and refuses an attempt to file the chalk idea a second time.

The tests prove that:

- **the sweep files nothing and posts nothing.** Only an approval does.
- **one approval files exactly one ticket**, and posts exactly one reply, in the right thread.
- **only a listed person can approve.** The AI's name, an unknown name and near misses
  (`Priya`, `PRIYA`, `priya `) are refused.
- **forged and reused approvals are refused**, and approving the same proposal twice files it
  once.
- **duplicates are never filed**, even when a listed person tries, and even a week later or
  from last week's digest.
- **the stand-in can't reach the tracker.** Its source imports none of the guarded modules.

## How it was measured

In the real pipeline's first month: 5 digests, 15 proposals, 10 issues filed, and 14 duplicates
caught with none filed. These are the real tool's figures, not this example's.

## The project and its film

[Propose, then approve on my portfolio site](https://d26w1xll8a7vpn.cloudfront.net/#projects-intake-pipeline),
where the film "How an idea becomes a ticket" plays (captioned, no sound).
