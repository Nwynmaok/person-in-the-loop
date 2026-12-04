import { assertUsable, markSpent, type Approval } from "./approval.js";
import { existingTickets } from "./data.js";
import type { ExistingTicket } from "./types.js";

export interface Tracker {
  // Files a ticket for an approval issued by approve(). Returns the new ticket key.
  fileTicket(approval: Approval): string;
  readonly tickets: readonly Readonly<ExistingTicket>[];
}

export function createTracker(seed: readonly ExistingTicket[] = existingTickets): Tracker {
  const tickets: ExistingTicket[] = seed.map((t) => ({ ...t }));
  let nextNumber = Math.max(100, ...tickets.map((t) => Number(t.key.replace("RB-", "")))) + 1;

  return {
    fileTicket(approval) {
      assertUsable(approval);
      // Last line of defence: one ticket per topic, whatever digest or approval got us here.
      if (tickets.some((t) => t.topicId === approval.proposal.topicId)) {
        throw new Error("tracker refused: a ticket for this topic already exists");
      }
      markSpent(approval);
      const key = `RB-${nextNumber++}`;
      tickets.push({
        key,
        title: approval.proposal.title,
        summary: approval.proposal.summary,
        topicId: approval.proposal.topicId,
      });
      return key;
    },
    get tickets() {
      return tickets.map((t) => Object.freeze({ ...t }));
    },
  };
}
