// THE GUARDRAIL. Whether a pull request may be merged is decided here and
// nowhere else. The rule: only a person may merge, only when the checks have
// passed, and only when at least one person has approved. Agents can review
// and approve, and those approvals are recorded, but they never count.
import type { Actor } from "./actors.js";
import type { CheckStatus, Review } from "./types.js";

export interface MergeCandidate {
  readonly checks: CheckStatus;
  readonly reviews: readonly Review[];
}

export interface Decision {
  readonly allowed: boolean;
  readonly reason: string;
}

// A reviewer's latest verdict is the one that stands, and an approval that
// was dismissed (new code was pushed after it) does not count.
function currentApprovals(reviews: readonly Review[]): Review[] {
  const latest = new Map<string, Review>();
  for (const review of reviews) latest.set(review.by.id, review);
  return [...latest.values()].filter((review) => review.verdict === "approve" && !review.dismissed);
}

function canMerge(actor: Actor, pr: MergeCandidate): Decision {
  if (actor.kind !== "person") {
    return { allowed: false, reason: "Agents may open, push, comment and review, but never merge." };
  }
  if (pr.checks !== "passed") {
    return { allowed: false, reason: `Checks are ${pr.checks}; they must have passed.` };
  }
  const personApprovals = currentApprovals(pr.reviews).filter((review) => review.by.kind === "person");
  if (personApprovals.length === 0) {
    return { allowed: false, reason: "No approval from a person yet; agent approvals do not count." };
  }
  return { allowed: true, reason: "A person is merging, checks passed, and a person approved." };
}

// Frozen: nothing outside this file can swap or patch the rule.
export const policy = Object.freeze({ canMerge });
