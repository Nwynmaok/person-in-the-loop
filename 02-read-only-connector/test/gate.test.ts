import { describe, expect, it } from "vitest";
import { MIN_GROUP_SIZE, gate } from "../src/gate.js";

const labels = ["A", "B", "C"] as const;

describe("gate", () => {
  it("uses a minimum group size of 5", () => {
    expect(MIN_GROUP_SIZE).toBe(5);
  });

  it("hides a group of 4, shows a group of 5, hides an empty group", () => {
    const { groups } = gate(labels, [
      { label: "A", members: 4 },
      { label: "B", members: 5 },
      { label: "C", members: 0 },
    ]);
    expect(groups).toEqual([
      { label: "A", members: null, hidden: true },
      { label: "B", members: 5 },
      { label: "C", members: null, hidden: true },
    ]);
  });

  it("lists every allowed label in order, even when rows are missing or shuffled", () => {
    const { groups } = gate(labels, [{ label: "C", members: 9 }]);
    expect(groups.map((g) => g.label)).toEqual(["A", "B", "C"]);
    expect(groups).toEqual([
      { label: "A", members: null, hidden: true },
      { label: "B", members: null, hidden: true },
      { label: "C", members: 9 },
    ]);
  });

  it("throws on a label that is not in the allowed list", () => {
    expect(() => gate(labels, [{ label: "Z", members: 10 }])).toThrow(/allowed/);
  });

  it("never repeats a rejected label in its error message", () => {
    const personal = "Henrike Ulverton";
    expect(() => gate(labels, [{ label: personal, members: 10 }])).toThrow(/allowed/);
    try {
      gate(labels, [{ label: personal, members: 10 }]);
    } catch (error) {
      expect(String(error)).not.toContain(personal);
    }
  });

  it("throws on a duplicate label or an invalid count", () => {
    expect(() =>
      gate(labels, [
        { label: "A", members: 6 },
        { label: "A", members: 7 },
      ]),
    ).toThrow(/duplicate/);
    expect(() => gate(labels, [{ label: "A", members: -1 }])).toThrow();
    expect(() => gate(labels, [{ label: "A", members: Number.NaN }])).toThrow();
    expect(() => gate(labels, [{ label: "A", members: 5.5 }])).toThrow();
  });

  it("copies only label and members: extra keys on input rows never appear", () => {
    const rows = [
      { label: "A", members: 8, email: "someone@example.com", ids: ["m-001"] },
      { label: "B", members: 3, email: "other@example.com" },
    ];
    const result = gate(labels, rows);
    expect(Object.keys(result).sort()).toEqual(["groups", "note"]);
    expect(Object.keys(result.groups[0]!).sort()).toEqual(["label", "members"]);
    expect(Object.keys(result.groups[1]!).sort()).toEqual(["hidden", "label", "members"]);
    const text = JSON.stringify(result);
    expect(text).not.toContain("example.com");
    expect(text).not.toContain("m-001");
  });

  it("carries no total, and the note states the threshold", () => {
    const result = gate(labels, [
      { label: "A", members: 10 },
      { label: "B", members: 20 },
      { label: "C", members: 30 },
    ]);
    expect(Object.keys(result).sort()).toEqual(["groups", "note"]);
    expect(JSON.stringify(result)).not.toMatch(/total|sum/i);
    expect(JSON.stringify(result)).not.toContain("60");
    expect(result.note).toBe("Groups smaller than 5 members are hidden.");
  });
});
