import type { Actor } from "./actors.js";

export interface Ticket {
  key: string;
  title: string;
  summary: string;
  area: string;
}

export interface Change {
  path: string;
  summary: string;
}

export type CheckStatus = "passed" | "failed" | "pending";
export type Verdict = "approve" | "request-changes";

export interface Review {
  readonly by: Actor;
  readonly verdict: Verdict;
  readonly text: string;
  // Set by the host when new code is pushed after this approval.
  readonly dismissed?: boolean;
}

export interface Comment {
  readonly by: Actor;
  readonly text: string;
}

// What callers get back from the host: a frozen snapshot. Changing it changes
// nothing; the host keeps the real record and looks it up by id.
export interface PullRequestView {
  readonly id: string;
  readonly ticketKey: string;
  readonly title: string;
  readonly author: Actor;
  readonly status: "open" | "merged";
  readonly changes: readonly Change[];
  readonly checks: CheckStatus;
  readonly comments: readonly Comment[];
  readonly reviews: readonly Review[];
  readonly mergedBy: Actor | null;
}

export interface PullRequestRef {
  readonly id: string;
}
