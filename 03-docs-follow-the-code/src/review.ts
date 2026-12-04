// The pull request lifecycle: open -> checks recorded -> approved by a person -> merged by a person.
// Only people listed in data/people.json may approve or merge. The AI is never one of them.
//
// State lives in a module-private WeakMap, so a hand-built object that merely looks like a
// merged pull request is not one. Only openReview creates real ones.

import { runChecks } from "./checks.js";
import { reviewers } from "./data.js";
import type { Codemap, CheckReport, Doc, PullRequest, Release } from "./types.js";

export type Status = "open" | "approved" | "merged";

export interface ReviewedPr {
  readonly pr: PullRequest;
  readonly status: Status;
  readonly checks: CheckReport | null;
  readonly approvedBy: string | null;
  readonly mergedBy: string | null;
}

interface State {
  status: Status;
  checks: CheckReport | null;
  approvedBy: string | null;
  mergedBy: string | null;
}

const states = new WeakMap<object, State>();

// Not imported from the proposer on purpose: this module must not depend on it.
const ASSISTANT = "docs-assistant";

function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object") {
    for (const v of Object.values(value)) deepFreeze(v);
    Object.freeze(value);
  }
  return value;
}

function stateOf(reviewed: ReviewedPr): State {
  const state = states.get(reviewed);
  if (!state) throw new Error("Not a pull request opened through openReview.");
  return state;
}

function assertPerson(name: string, action: string): void {
  if (name === ASSISTANT) {
    throw new Error(`${name} is the AI and cannot ${action} a pull request.`);
  }
  if (!reviewers.some((p) => p.name === name)) {
    throw new Error(`${name} is not a listed reviewer and cannot ${action} a pull request.`);
  }
}

/** Opens a review over a frozen copy of the pull request, so edits cannot change afterwards. */
export function openReview(pr: PullRequest): ReviewedPr {
  const state: State = { status: "open", checks: null, approvedBy: null, mergedBy: null };
  const reviewed: ReviewedPr = Object.freeze({
    pr: deepFreeze(structuredClone(pr)),
    get status() {
      return state.status;
    },
    get checks() {
      return state.checks;
    },
    get approvedBy() {
      return state.approvedBy;
    },
    get mergedBy() {
      return state.mergedBy;
    },
  });
  states.set(reviewed, state);
  return reviewed;
}

/**
 * Runs the checks over this review's own frozen pull request and stores the result.
 * A caller cannot hand in a report: the review computes it, so a passing report
 * from another pull request (or an invented one) can never be attached.
 */
export function recordChecks(
  reviewed: ReviewedPr,
  context: { release: Release; codemap: Codemap; docs: Doc[] },
): CheckReport {
  const state = stateOf(reviewed);
  if (state.status === "merged") throw new Error("Already merged.");
  state.checks = deepFreeze(runChecks(reviewed.pr, context));
  return state.checks;
}

export function approve(reviewed: ReviewedPr, reviewer: string): void {
  const state = stateOf(reviewed);
  assertPerson(reviewer, "approve");
  if (state.status === "merged") throw new Error("Already merged.");
  state.status = "approved";
  state.approvedBy = reviewer;
}

export function merge(reviewed: ReviewedPr, by: string): void {
  const state = stateOf(reviewed);
  assertPerson(by, "merge");
  if (state.status === "merged") throw new Error("Already merged.");
  if (!state.checks) throw new Error("Cannot merge: checks have not been recorded.");
  if (!state.checks.allPassed) throw new Error("Cannot merge: checks did not all pass.");
  if (state.status !== "approved") throw new Error("Cannot merge: no approval from a person.");
  state.status = "merged";
  state.mergedBy = by;
}

/** True only for a real review that a listed person merged. */
export function isMerged(reviewed: ReviewedPr): boolean {
  return states.get(reviewed)?.status === "merged";
}
