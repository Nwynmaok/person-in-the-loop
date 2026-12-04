# Docs that follow the code

## The problem

After each release, the docs fall a little further behind the code. An AI can draft the updates,
but docs that go straight from a model to the site can be confidently wrong, and nobody would
know until a reader found out.

## The guardrail

The AI only proposes: after a release it drafts edits to the pages whose code changed, all in
one pull request. Then:

1. **automatic checks run** ([src/checks.ts](src/checks.ts)): every edited page exists and is
   mapped from code that changed, no page is edited twice, the edit starts from the page's
   current text, no page is emptied, and every link resolves;
2. **a person reviews and merges** ([src/review.ts](src/review.ts)). The AI (`docs-assistant`)
   can't approve or merge, and nothing merges until the checks have passed and a person approved;
3. **plain code publishes** ([src/publisher.ts](src/publisher.ts)), with no AI in it. It refuses
   anything unmerged, refuses if a page changed on the site since the edit was drafted, writes
   exactly the merged text, touches no other page, and publishes each pull request once.

The review runs the checks itself, on its own frozen copy of the pull request, so a passing
result can't be borrowed from another pull request. The checks do trust the release, code map
and pages they are given; this example doesn't guard those. And the reviewer is a name passed
in; a real tool would take it from whoever is signed in.

## The example

The docs for an invented app, the Ridgeline climber app: six pages (getting started, day passes,
class sign-up, route board, belay test, account), a map of which code files each page
documents, and an invented release, 2.4.0, that changes three mapped files and one internal test
helper that no page documents.

The AI's part is played by a stand-in, [src/proposer.ts](src/proposer.ts): a small, predictable
function in the spot where a model would sit, so the tests run offline and give the same result
every time. It only appends an "Update in 2.4.0" line to each page; a real model would rewrite
the page. Neither the checks nor the publisher import it.

Run it (Node 22.12 or later):

```
npm install
npm run demo
npm test
```

This is what `npm run demo` prints:

```text
Release 2.4.0 changed 4 files:
  src/route-board/grades.ts: Each route now shows a short setter note under its grade.
  src/day-passes/pricing.ts: A new family pass is available: two adults and up to three youth for $40.
  src/route-board/filters.ts: Routes can now be filtered by wall.
  test/helpers/fake-clock.ts: Internal test helper for faking the clock in tests.

1. The AI (docs-assistant) proposes docs edits in one pull request.
  Docs update for 2.4.0 (docs-update-2.4.0)
  - page "day-passes": Code changed in src/day-passes/pricing.ts.
  - page "route-board": Code changed in src/route-board/grades.ts, src/route-board/filters.ts.
  Pages left alone: getting-started, class-signup, belay-test, account

2. Plain-code checks run on the pull request.
  [pass] every edited page exists
  [pass] no page is edited twice
  [pass] every edited page is mapped from a changed file
  [pass] before text matches the current page
  [pass] no page becomes empty
  [pass] every link resolves to a page
  All passed: true

3. Publishing before a person has merged is refused.
  Refused: Refusing to publish: this pull request was not merged by a person (status: open).

4. The AI tries to approve its own pull request.
  Refused: docs-assistant is the AI and cannot approve a pull request.

5. A person reviews and merges.
  Priya (front desk lead) approved it.
  Marcus (head setter) merged it.

6. Plain code publishes to the docs site.
  Wrote pages: day-passes, route-board

7. Publishing the same pull request again is refused.
  Refused: Refusing to publish: this pull request was already published.

The day-passes page now ends with:
  Update in 2.4.0: A new family pass is available: two adults and up to three youth for $40.
```

The tests prove that:

- **only pages whose code changed are edited**, every one of them, in one pull request; a
  release that changes no documented code produces no pull request.
- **the checks catch bad edits**: a page that isn't mapped, a page edited twice, a stale
  starting text, a broken link, an emptied page.
- **merging needs a person, passing checks and an approval.** The AI, an unknown name, failing
  checks and a missing approval are all refused.
- **nothing publishes before a person merges**: an open pull request or an approved but
  unmerged one is refused, as is an object that only looks merged. One whose checks failed can
  never be merged, so it never publishes.
- **checks can't be borrowed**: a passing result from another pull request can't be attached.
- **publishing is safe to retry, not to repeat**: a page edited on the site after the merge
  blocks publishing and nothing is written, and a pull request publishes only once.
- **what publishes is exactly what was merged**, and every other page stays byte-for-byte the
  same.
- **the publisher and checks don't import the stand-in.**

## How it was measured

In the real docs sync's first 7 weeks: it reviewed 66 production pull requests and published
~240 updates across an 80-page documentation space; it flagged 100+ items for human review and
caught three silent production misconfigurations. It is now on its seventh version, fully rolled
out. These are the real tool's figures, not this example's.

## The project and its film

[Docs that follow the code on my portfolio site](https://d26w1xll8a7vpn.cloudfront.net/#projects-docs-sync),
where the film "How the docs keep up" plays (captioned, no sound).
