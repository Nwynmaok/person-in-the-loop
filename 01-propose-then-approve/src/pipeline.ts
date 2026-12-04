import { approve } from "./approval.js";
import { createChat, type Chat } from "./chat.js";
import { existingTickets, messages } from "./data.js";
import { sweep } from "./proposer.js";
import { createTracker, type Tracker } from "./tracker.js";
import type { Digest, ExistingTicket, Message } from "./types.js";

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}

export interface Pipeline {
  tracker: Tracker;
  chat: Chat;
  // The weekly sweep only reads and proposes. It never files and never posts. It sees the
  // tracker's current tickets, including ones filed earlier by this pipeline. The digest it
  // returns is deep-frozen. Pass a week's messages, or leave it out for this week's.
  runWeeklySweep(week?: readonly Message[]): Digest;
  // The only path to a ticket: a person approves, the ticket is filed, the thread gets the key.
  approveAndFile(digest: Digest, proposalId: string, approver: string): string;
}

export function createPipeline(
  input: { messages?: readonly Message[]; tickets?: readonly ExistingTicket[] } = {},
): Pipeline {
  const thisWeek = input.messages ?? messages;
  const tracker = createTracker(input.tickets ?? existingTickets);
  const chat = createChat();

  return {
    tracker,
    chat,
    runWeeklySweep: (week = thisWeek) => deepFreeze(sweep(week, tracker.tickets)),
    approveAndFile(digest, proposalId, approver) {
      const approval = approve(digest, proposalId, approver);
      const key = tracker.fileTicket(approval);
      chat.postReply(approval.proposal.threadId, `Filed as ${key}`);
      return key;
    },
  };
}
