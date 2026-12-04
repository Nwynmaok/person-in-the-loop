// THE GUARDRAIL. The only way to get an Approval is approve(), and it only issues one when a
// listed person approves a proposal that is in the digest it is given and is not a restatement
// of an existing ticket.
//
// What this does and does not guarantee:
// - Issued approvals are remembered in a private WeakSet, so an object that merely looks like an
//   approval is useless: the tracker asks this module whether it is genuine, and each one
//   works once.
// - approve() does NOT prove the digest came from the sweep: a caller can hand it any digest.
//   That is acceptable because a person still has to approve. The pipeline freezes the digest it
//   returns, and the tracker (not this module) is the last line of defence against filing a topic
//   that already has a ticket.
import { approvers } from "./data.js";
import type { Digest, Proposal } from "./types.js";

export interface Approval {
  readonly proposalId: string;
  readonly approvedBy: string;
  // A frozen copy of what was approved: what gets filed is what the person saw.
  readonly proposal: Readonly<Proposal>;
}

const issued = new WeakSet<object>();
const spent = new WeakSet<object>();

export function approve(digest: Digest, proposalId: string, approver: string): Approval {
  if (!approvers.some((person) => person.id === approver)) {
    throw new Error("approval refused: the approver is not a listed person");
  }

  const proposal = digest.proposals.find((p) => p.id === proposalId);
  if (!proposal) {
    throw new Error("approval refused: no such proposal in this digest");
  }
  // A proposal whose messages all restate existing tickets is a duplicate, whatever it is called.
  const coveredByTicket = digest.alreadyCovered.filter((d) => /^RB-\d+$/.test(d.duplicateOf));
  if (
    proposal.sourceMessageIds.length > 0 &&
    proposal.sourceMessageIds.every((id) => coveredByTicket.some((d) => d.messageId === id))
  ) {
    throw new Error("approval refused: this restates an existing ticket");
  }

  const approval: Approval = Object.freeze({
    proposalId: proposal.id,
    approvedBy: approver,
    proposal: Object.freeze({ ...proposal, sourceMessageIds: [...proposal.sourceMessageIds] }),
  });
  issued.add(approval);
  return approval;
}

// Used by the tracker before it files anything.
export function assertUsable(approval: Approval): void {
  if (!issued.has(approval)) throw new Error("approval refused: not issued by approve()");
  if (spent.has(approval)) throw new Error("approval refused: already used");
}

export function markSpent(approval: Approval): void {
  spent.add(approval);
}
