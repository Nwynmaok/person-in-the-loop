// Shared shapes. This file holds types only, so every module can import it.

export interface Message {
  id: string;
  threadId: string;
  author: string;
  postedAt: string;
  text: string;
}

export interface ExistingTicket {
  key: string;
  title: string;
  summary: string;
  // Set when the ticket is about a known topic (see the topic table in the proposer).
  topicId?: string;
}

export interface Proposal {
  // Stable: made from the topic, so the same idea has the same id in every week.
  id: string;
  topicId: string;
  title: string;
  summary: string;
  // The thread of the first message that raised the idea: the reply goes here.
  threadId: string;
  sourceMessageIds: string[];
}

export interface Duplicate {
  messageId: string;
  // An existing ticket key (RB-101) or a proposal id (P-chalk-refills) from the same week.
  duplicateOf: string;
}

export interface Digest {
  weekOf: string;
  proposals: Proposal[];
  alreadyCovered: Duplicate[];
  ignoredMessageIds: string[];
}

export interface Person {
  id: string;
  name: string;
  role: string;
}
