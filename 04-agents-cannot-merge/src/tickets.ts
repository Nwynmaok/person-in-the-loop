import raw from "../data/tickets.json" with { type: "json" };
import type { Ticket } from "./types.js";

export const tickets: readonly Ticket[] = raw;
