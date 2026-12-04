import messagesJson from "../data/messages.json" with { type: "json" };
import weekTwoJson from "../data/messages-week-2.json" with { type: "json" };
import ticketsJson from "../data/tickets.json" with { type: "json" };
import peopleJson from "../data/people.json" with { type: "json" };
import type { ExistingTicket, Message, Person } from "./types.js";

export const messages: readonly Message[] = messagesJson;
export const weekTwoMessages: readonly Message[] = weekTwoJson;
export const existingTickets: readonly ExistingTicket[] = ticketsJson;
// The only identities allowed to approve a proposal.
export const approvers: readonly Person[] = peopleJson.approvers;
