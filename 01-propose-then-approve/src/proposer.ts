// Stand-in for the AI. In the real tool a model does this step; here it is a small predictable
// function so the tests run offline and give the same result every time. The guardrail is what
// happens after it.
//
// It reads messages and existing tickets and returns a digest of proposals. It has no access to
// the tracker, the chat or the approval step: it can only propose.
import type { Digest, Duplicate, ExistingTicket, Message, Proposal } from "./types.js";

interface Topic {
  id: string;
  keywords: string[];
  title: string;
  summary: string;
}

// Hand-written topic table: this is the whole "understanding" of the stand-in.
const TOPICS: readonly Topic[] = [
  {
    id: "auto-belay",
    keywords: ["auto belay", "autobelay"],
    title: "Service the north wall auto-belay",
    summary: "The auto-belay on the north wall sticks partway down. Have it inspected and serviced.",
  },
  {
    id: "chalk-refills",
    keywords: ["chalk"],
    title: "Refill the chalk buckets on a schedule",
    summary: "Chalk buckets by the cave run empty before lunchtime. Add a regular refill round.",
  },
  {
    id: "route-colour-key",
    keywords: ["colour key", "color key", "which colour"],
    title: "Add a beginner route colour key",
    summary: "Put up a key showing which route colour matches which grade, near the entrance.",
  },
  {
    id: "lost-and-found",
    keywords: ["lost and found"],
    title: "Set up a lost-and-found shelf",
    summary: "Left-behind jackets and bottles pile up. Put a labelled shelf near the front desk.",
  },
  {
    id: "shoe-size-chart",
    keywords: ["size chart", "shoe size"],
    title: "Shoe size chart by the rental shelf",
    summary: "Customers keep asking what size to rent. Show a size chart at the rental shelf.",
  },
  {
    id: "hold-cleaning",
    keywords: ["hold cleaning", "clean the holds"],
    title: "Monthly hold cleaning day",
    summary: "Schedule a monthly cleaning of the holds on the cave wall to keep grip consistent.",
  },
  {
    id: "second-fountain",
    keywords: ["fountain"],
    title: "Second water fountain by the cave",
    summary: "The only fountain is at the front. Add one nearer the cave.",
  },
];

function normalise(text: string): string {
  return ` ${text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()} `;
}

// Both sides are padded with spaces by normalise(), so this matches whole words only.
function mentions(normalisedText: string, keywords: readonly string[]): boolean {
  return keywords.some((keyword) => normalisedText.includes(normalise(keyword)));
}

export function sweep(messages: readonly Message[], existingTickets: readonly ExistingTicket[]): Digest {
  // Oldest first, ties broken by id, so the result never depends on input order.
  const ordered = [...messages].sort(
    (a, b) => a.postedAt.localeCompare(b.postedAt) || a.id.localeCompare(b.id),
  );

  const proposals: Proposal[] = [];
  const proposalByTopic = new Map<string, Proposal>();
  const alreadyCovered: Duplicate[] = [];
  const ignoredMessageIds: string[] = [];

  for (const message of ordered) {
    const text = normalise(message.text);
    const topic = TOPICS.find((t) => mentions(text, t.keywords));
    if (!topic) {
      ignoredMessageIds.push(message.id);
      continue;
    }

    // A ticket covers a topic if it is tagged with it, or its text mentions it.
    const ticket = existingTickets.find(
      (t) => t.topicId === topic.id || mentions(normalise(`${t.title} ${t.summary}`), topic.keywords),
    );
    if (ticket) {
      alreadyCovered.push({ messageId: message.id, duplicateOf: ticket.key });
      continue;
    }

    const existing = proposalByTopic.get(topic.id);
    if (existing) {
      existing.sourceMessageIds.push(message.id);
      alreadyCovered.push({ messageId: message.id, duplicateOf: existing.id });
      continue;
    }

    const proposal: Proposal = {
      id: `P-${topic.id}`,
      topicId: topic.id,
      title: topic.title,
      summary: topic.summary,
      threadId: message.threadId,
      sourceMessageIds: [message.id],
    };
    proposals.push(proposal);
    proposalByTopic.set(topic.id, proposal);
  }

  return {
    weekOf: ordered[0]?.postedAt.slice(0, 10) ?? "",
    proposals,
    alreadyCovered,
    ignoredMessageIds,
  };
}
