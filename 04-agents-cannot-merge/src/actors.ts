export type ActorKind = "agent" | "person";

export interface Actor {
  readonly id: string;
  readonly kind: ActorKind;
  readonly role: string;
}

// The only actors the code host knows. Two AI agents and two people (invented).
// The host looks an actor up here by id and trusts this table, never the
// `kind` a caller claims.
export const BUILDER_AGENT: Actor = Object.freeze({
  id: "builder-agent",
  kind: "agent",
  role: "implementing agent",
});

export const REVIEW_AGENT: Actor = Object.freeze({
  id: "review-agent",
  kind: "agent",
  role: "reviewing agent",
});

export const PRIYA: Actor = Object.freeze({
  id: "priya",
  kind: "person",
  role: "app maintainer",
});

export const MARCUS: Actor = Object.freeze({
  id: "marcus",
  kind: "person",
  role: "release owner",
});

export const ACTORS: readonly Actor[] = Object.freeze([BUILDER_AGENT, REVIEW_AGENT, PRIYA, MARCUS]);
