// The one privacy setting: any group with fewer members than this is hidden.
export const MIN_GROUP_SIZE = 5;

export interface GroupRow {
  label: string;
  members: number;
}

export type Group =
  | { label: string; members: number }
  | { label: string; members: null; hidden: true };

// A type alias rather than an interface so it fits the SDK's structuredContent type.
export type GatedResult = {
  groups: Group[];
  note: string;
};

/**
 * Every tool result passes through here. Labels come from fixed lists in the
 * code, never from the data. The output is built fresh, lists every allowed
 * label in order (so its shape never depends on the data), hides small groups,
 * and carries no totals.
 */
export function gate(allowedLabels: readonly string[], rows: readonly GroupRow[]): GatedResult {
  const allowed = new Set(allowedLabels);
  const counts = new Map<string, number>();

  for (const row of rows) {
    if (!allowed.has(row.label)) {
      // Error messages never repeat the rejected value: it could be anything.
      throw new Error("gate: a label is not in the allowed list");
    }
    if (counts.has(row.label)) {
      throw new Error("gate: duplicate row for a label");
    }
    if (!Number.isInteger(row.members) || row.members < 0) {
      throw new Error("gate: a member count is not a non-negative integer");
    }
    counts.set(row.label, row.members);
  }

  const groups: Group[] = allowedLabels.map((label) => {
    const members = counts.get(label) ?? 0;
    return members < MIN_GROUP_SIZE
      ? { label, members: null, hidden: true }
      : { label, members };
  });

  return { groups, note: `Groups smaller than ${MIN_GROUP_SIZE} members are hidden.` };
}
