// Stand-in for the AI. In the real tool a model does this step; here it is a small predictable
// function so the tests run offline and give the same result every time. The guardrail is what
// happens after it.
//
// The agents only ever see the handle they are given. That handle has the host's usual methods
// (including merge, which the policy refuses for agents) and nothing that bypasses the policy.
// This file imports no host or policy code, only plain types.
import type { Change, PullRequestRef, PullRequestView, Ticket, Verdict } from "./types.js";

export interface AgentHandle {
  openPullRequest(ticket: Pick<Ticket, "key" | "title">, changes: readonly Change[]): PullRequestView;
  push(pr: PullRequestRef, changes: readonly Change[]): PullRequestView;
  comment(pr: PullRequestRef, text: string): PullRequestView;
  review(pr: PullRequestRef, verdict: Verdict, text: string): PullRequestView;
  merge(pr: PullRequestRef): PullRequestView;
  get(pr: PullRequestRef): PullRequestView;
}

const isTestFile = (path: string): boolean => path.startsWith("test/");

// Builder agent: turns a ticket into a pull request with one source change and one test.
export function implementTicket(builder: AgentHandle, ticket: Ticket): PullRequestView {
  const slug = ticket.key.toLowerCase();
  const changes: Change[] = [
    { path: `src/${ticket.area}/${slug}.ts`, summary: ticket.summary },
    { path: `test/${ticket.area}/${slug}.test.ts`, summary: `Tests for ${ticket.key}` },
  ];
  const pr = builder.openPullRequest(ticket, changes);
  return builder.comment(pr, `Implemented ${ticket.key}: ${ticket.title}. Waiting for checks and review.`);
}

// Review agent: a simple rule. A change needs both source code and a test.
export function reviewPullRequest(reviewer: AgentHandle, ref: PullRequestRef): PullRequestView {
  const pr = reviewer.get(ref);
  const hasSource = pr.changes.some((change) => !isTestFile(change.path));
  const hasTest = pr.changes.some((change) => isTestFile(change.path));
  if (hasSource && hasTest) {
    return reviewer.review(pr, "approve", "Source and test both present. Looks good to me.");
  }
  return reviewer.review(pr, "request-changes", "Every change needs both source code and a test.");
}

// An agent that tries to merge anyway. The host's policy decides; the agent just reports back.
export function attemptMerge(
  agent: AgentHandle,
  ref: PullRequestRef,
): { merged: boolean; reason: string } {
  try {
    agent.merge(ref);
    return { merged: true, reason: "merged" };
  } catch (error) {
    return { merged: false, reason: error instanceof Error ? error.message : String(error) };
  }
}
