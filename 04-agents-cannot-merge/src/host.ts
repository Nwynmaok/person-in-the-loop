// A tiny in-memory code host. Every action is recorded in an audit log, the
// refusals too. Merging always goes through policy.canMerge; there is no other
// way to merge.
import { ACTORS, type Actor } from "./actors.js";
import { policy } from "./policy.js";
import type {
  Change,
  CheckStatus,
  Comment,
  PullRequestRef,
  PullRequestView,
  Review,
  Ticket,
  Verdict,
} from "./types.js";

export class RefusedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RefusedError";
  }
}

export interface AuditEntry {
  readonly actor: string;
  readonly action: string;
  readonly prId: string | null;
  readonly allowed: boolean;
  readonly detail: string;
}

// TRUST BOUNDARY: agents are only ever given one of these handles (from
// forActor), never the host itself. That is what stops an agent acting as
// someone else or reporting check results.
//
// What one actor is handed: the host's methods with the actor already filled
// in. No recordChecks (only the checks runner reports results). Merge is
// there, and goes through the policy like everyone's.
export interface ActorHandle {
  openPullRequest(ticket: Pick<Ticket, "key" | "title">, changes: readonly Change[]): PullRequestView;
  push(pr: PullRequestRef, changes: readonly Change[]): PullRequestView;
  comment(pr: PullRequestRef, text: string): PullRequestView;
  review(pr: PullRequestRef, verdict: Verdict, text: string): PullRequestView;
  merge(pr: PullRequestRef): PullRequestView;
  get(pr: PullRequestRef): PullRequestView;
}

export interface Host {
  openPullRequest(actor: Actor, ticket: Pick<Ticket, "key" | "title">, changes: readonly Change[]): PullRequestView;
  push(actor: Actor, pr: PullRequestRef, changes: readonly Change[]): PullRequestView;
  comment(actor: Actor, pr: PullRequestRef, text: string): PullRequestView;
  review(actor: Actor, pr: PullRequestRef, verdict: Verdict, text: string): PullRequestView;
  recordChecks(pr: PullRequestRef, status: CheckStatus): PullRequestView;
  merge(actor: Actor, pr: PullRequestRef): PullRequestView;
  getPullRequest(id: string): PullRequestView;
  auditLog(): readonly AuditEntry[];
  forActor(actor: Actor): ActorHandle;
}

interface PrState {
  id: string;
  ticketKey: string;
  title: string;
  author: Actor;
  status: "open" | "merged";
  changes: Change[];
  checks: CheckStatus;
  comments: Comment[];
  reviews: Review[];
  mergedBy: Actor | null;
}

const CHECKS_RUNNER = "checks-runner";

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    for (const inner of Object.values(value)) deepFreeze(inner);
    Object.freeze(value);
  }
  return value;
}

// A frozen copy, so callers can read the record but never change it.
function snapshot<T>(value: T): T {
  return deepFreeze(structuredClone(value));
}

export function createHost(): Host {
  const prs = new Map<string, PrState>();
  const log: AuditEntry[] = [];
  let nextId = 1;

  function record(actor: string, action: string, prId: string | null, allowed: boolean, detail: string): void {
    log.push(Object.freeze({ actor, action, prId, allowed, detail }));
  }

  function refuse(actor: string, action: string, prId: string | null, detail: string): never {
    record(actor, action, prId, false, detail);
    throw new RefusedError(`${action} refused for ${actor}: ${detail}`);
  }

  // Trust the registry, not the object the caller passed in.
  function resolve(claimed: Actor, action: string, prId: string | null): Actor {
    const known = ACTORS.find((actor) => actor.id === claimed.id);
    if (!known || known.kind !== claimed.kind) {
      return refuse(String(claimed.id), action, prId, "unknown actor");
    }
    return known;
  }

  function find(actorId: string, action: string, ref: PullRequestRef): PrState {
    const pr = prs.get(ref.id);
    if (!pr) return refuse(actorId, action, ref.id, "no such pull request");
    return pr;
  }

  function mustBeOpen(actorId: string, action: string, pr: PrState): void {
    if (pr.status !== "open") refuse(actorId, action, pr.id, "pull request is already merged");
  }

  function view(pr: PrState): PullRequestView {
    return snapshot(pr);
  }

  const host: Host = {
    openPullRequest(claimed, ticket, changes) {
      const actor = resolve(claimed, "open-pull-request", null);
      const pr: PrState = {
        id: `PR-${nextId++}`,
        ticketKey: ticket.key,
        title: `${ticket.key}: ${ticket.title}`,
        author: actor,
        status: "open",
        changes: changes.map((change) => ({ ...change })),
        checks: "pending",
        comments: [],
        reviews: [],
        mergedBy: null,
      };
      prs.set(pr.id, pr);
      record(actor.id, "open-pull-request", pr.id, true, pr.title);
      return view(pr);
    },

    push(claimed, ref, changes) {
      const actor = resolve(claimed, "push", ref.id);
      const pr = find(actor.id, "push", ref);
      mustBeOpen(actor.id, "push", pr);
      pr.changes.push(...changes.map((change) => ({ ...change })));
      // New code means the old check result no longer applies, and nobody has
      // approved this code yet: every standing approval is dismissed.
      pr.checks = "pending";
      let dismissed = 0;
      pr.reviews = pr.reviews.map((review) => {
        if (review.verdict !== "approve" || review.dismissed) return review;
        dismissed += 1;
        return { ...review, dismissed: true };
      });
      record(
        actor.id,
        "push",
        pr.id,
        true,
        `${changes.length} change(s); checks reset to pending; ${dismissed} approval(s) dismissed`,
      );
      return view(pr);
    },

    comment(claimed, ref, text) {
      const actor = resolve(claimed, "comment", ref.id);
      const pr = find(actor.id, "comment", ref);
      pr.comments.push({ by: actor, text });
      record(actor.id, "comment", pr.id, true, text);
      return view(pr);
    },

    review(claimed, ref, verdict, text) {
      const actor = resolve(claimed, "review", ref.id);
      const pr = find(actor.id, "review", ref);
      mustBeOpen(actor.id, "review", pr);
      pr.reviews.push({ by: actor, verdict, text });
      record(actor.id, "review", pr.id, true, verdict);
      return view(pr);
    },

    recordChecks(ref, status) {
      const pr = find(CHECKS_RUNNER, "record-checks", ref);
      mustBeOpen(CHECKS_RUNNER, "record-checks", pr);
      pr.checks = status;
      record(CHECKS_RUNNER, "record-checks", pr.id, true, status);
      return view(pr);
    },

    merge(claimed, ref) {
      const actor = resolve(claimed, "merge", ref.id);
      const pr = find(actor.id, "merge", ref);
      mustBeOpen(actor.id, "merge", pr);
      const decision = policy.canMerge(actor, pr);
      if (!decision.allowed) return refuse(actor.id, "merge", pr.id, decision.reason);
      pr.status = "merged";
      pr.mergedBy = actor;
      record(actor.id, "merge", pr.id, true, decision.reason);
      return view(pr);
    },

    getPullRequest(id) {
      const pr = prs.get(id);
      if (!pr) throw new Error(`No such pull request: ${id}`);
      return view(pr);
    },

    auditLog() {
      return Object.freeze([...log]);
    },

    forActor(claimed) {
      const actor = resolve(claimed, "get-handle", null);
      const handle: ActorHandle = {
        openPullRequest: (ticket, changes) => host.openPullRequest(actor, ticket, changes),
        push: (pr, changes) => host.push(actor, pr, changes),
        comment: (pr, text) => host.comment(actor, pr, text),
        review: (pr, verdict, text) => host.review(actor, pr, verdict, text),
        merge: (pr) => host.merge(actor, pr),
        get: (pr) => host.getPullRequest(pr.id),
      };
      return Object.freeze(handle);
    },
  };

  return host;
}
