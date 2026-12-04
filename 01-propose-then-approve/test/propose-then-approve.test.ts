import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { approve, type Approval } from "../src/approval.js";
import { approvers, existingTickets, messages, weekTwoMessages } from "../src/data.js";
import { createPipeline } from "../src/pipeline.js";
import { sweep } from "../src/proposer.js";
import type { Digest } from "../src/types.js";

const AI = "intake-assistant";
const PERSON = approvers[0]!.id;

function freshDigest() {
  const pipeline = createPipeline();
  return { pipeline, digest: pipeline.runWeeklySweep() };
}

function proposalFor(digest: Digest, titlePart: string) {
  const found = digest.proposals.find((p) => p.title.toLowerCase().includes(titlePart));
  if (!found) throw new Error(`fixture has no proposal about ${titlePart}`);
  return found;
}

describe("fixture sanity", () => {
  const digest = sweep(messages, existingTickets);
  const ticketKeys = new Set(existingTickets.map((t) => t.key));

  it("has an idea restated in the same week", () => {
    const inWeek = digest.alreadyCovered.filter((d) => !ticketKeys.has(d.duplicateOf));
    expect(inWeek.length).toBeGreaterThanOrEqual(1);
    expect(digest.proposals.some((p) => p.sourceMessageIds.length >= 2)).toBe(true);
  });

  it("has a message that restates an existing ticket", () => {
    expect(digest.alreadyCovered.some((d) => ticketKeys.has(d.duplicateOf))).toBe(true);
  });

  it("has chatty messages and ignores them", () => {
    expect(digest.ignoredMessageIds.length).toBeGreaterThanOrEqual(1);
    const ignored = messages.filter((m) => digest.ignoredMessageIds.includes(m.id));
    expect(ignored.some((m) => m.text.trim() === "Thanks!")).toBe(true);
    expect(ignored.some((m) => m.text.includes("See you Saturday"))).toBe(true);
    const proposed = new Set(digest.proposals.flatMap((p) => p.sourceMessageIds));
    for (const id of digest.ignoredMessageIds) expect(proposed.has(id)).toBe(false);
  });

  it("has distinct new ideas and an approver list", () => {
    expect(digest.proposals.length).toBeGreaterThanOrEqual(3);
    expect(approvers).toHaveLength(2);
    expect(approvers.map((p) => p.id)).not.toContain(AI);
  });

  it("accounts for every message exactly once", () => {
    const seen = [
      ...digest.proposals.map((p) => p.sourceMessageIds[0]),
      ...digest.alreadyCovered.map((d) => d.messageId),
      ...digest.ignoredMessageIds,
    ];
    expect(seen.sort()).toEqual(messages.map((m) => m.id).sort());
  });
});

describe("the weekly sweep", () => {
  it("files nothing and posts nothing", () => {
    const pipeline = createPipeline();
    const before = pipeline.tracker.tickets.length;
    const digest = pipeline.runWeeklySweep();
    expect(digest.proposals.length).toBeGreaterThan(0);
    expect(pipeline.tracker.tickets).toHaveLength(before);
    expect(pipeline.chat.replies).toHaveLength(0);
  });

  it("is the same every time, whatever order the messages arrive in", () => {
    expect(sweep([...messages].reverse(), existingTickets)).toEqual(sweep(messages, existingTickets));
  });

  it("folds restated ideas into one proposal", () => {
    const { digest } = freshDigest();
    const belay = digest.proposals.filter((p) => p.title.toLowerCase().includes("auto-belay"));
    expect(belay).toHaveLength(1);
    expect(belay[0]!.sourceMessageIds).toEqual(["m01", "m05", "m14"]);
    expect(digest.alreadyCovered).toContainEqual({ messageId: "m05", duplicateOf: belay[0]!.id });
    expect(digest.alreadyCovered).toContainEqual({ messageId: "m14", duplicateOf: belay[0]!.id });
  });

  it("marks a restated existing ticket as already covered, not as a proposal", () => {
    const { digest } = freshDigest();
    expect(digest.alreadyCovered).toContainEqual({ messageId: "m06", duplicateOf: "RB-101" });
    expect(digest.alreadyCovered).toContainEqual({ messageId: "m12", duplicateOf: "RB-104" });
    expect(digest.proposals.some((p) => p.sourceMessageIds.includes("m06"))).toBe(false);
  });
});

describe("approval", () => {
  it("files exactly one ticket and posts exactly one reply, in that proposal's thread", () => {
    const { pipeline, digest } = freshDigest();
    const proposal = proposalFor(digest, "chalk");
    const before = pipeline.tracker.tickets.length;

    const key = pipeline.approveAndFile(digest, proposal.id, PERSON);

    expect(pipeline.tracker.tickets).toHaveLength(before + 1);
    const filed = pipeline.tracker.tickets.find((t) => t.key === key);
    expect(filed?.title).toBe(proposal.title);
    expect(pipeline.chat.replies).toEqual([{ threadId: proposal.threadId, text: `Filed as ${key}` }]);
    expect(key).toMatch(/^RB-1\d\d$/);
    expect(existingTickets.map((t) => t.key)).not.toContain(key);
  });

  it("refuses an approval in the assistant's name; nothing is filed", () => {
    const { pipeline, digest } = freshDigest();
    const before = pipeline.tracker.tickets.length;
    expect(() => pipeline.approveAndFile(digest, digest.proposals[0]!.id, AI)).toThrow(/not a listed person/);
    expect(pipeline.tracker.tickets).toHaveLength(before);
    expect(pipeline.chat.replies).toHaveLength(0);
  });

  it("refuses an unknown name and a near-miss of a real one", () => {
    const { pipeline, digest } = freshDigest();
    const id = digest.proposals[0]!.id;
    for (const who of ["someone-else", "", "Priya", "PRIYA", "priya "]) {
      expect(() => pipeline.approveAndFile(digest, id, who)).toThrow(/not a listed person/);
    }
    expect(pipeline.chat.replies).toHaveLength(0);
  });

  it("refuses a proposal that is not in the digest", () => {
    const { pipeline, digest } = freshDigest();
    expect(() => pipeline.approveAndFile(digest, "P-999", PERSON)).toThrow(/no such proposal/);
    expect(pipeline.chat.replies).toHaveLength(0);
  });

  it("refuses a forged approval object; nothing is filed", () => {
    const { pipeline, digest } = freshDigest();
    const real = approve(digest, digest.proposals[0]!.id, PERSON);
    const forged: Approval = {
      proposalId: real.proposalId,
      approvedBy: real.approvedBy,
      proposal: { ...real.proposal },
    };
    const before = pipeline.tracker.tickets.length;
    expect(() => pipeline.tracker.fileTicket(forged)).toThrow(/not issued/);
    // A copy of a genuine approval is just as forged as a hand-made one.
    expect(() => pipeline.tracker.fileTicket({ ...real })).toThrow(/not issued/);
    expect(pipeline.tracker.tickets).toHaveLength(before);
  });

  it("refuses a proposal whose messages all restate an existing ticket", () => {
    const { pipeline, digest } = freshDigest();
    const odd: Digest = {
      ...digest,
      proposals: [
        {
          id: "P-shoe-size-chart",
          topicId: "shoe-size-chart",
          title: "Shoe sizes",
          summary: "x",
          threadId: "thread-206",
          sourceMessageIds: ["m06"],
        },
      ],
    };
    expect(odd.alreadyCovered).toContainEqual({ messageId: "m06", duplicateOf: "RB-101" });
    expect(() => pipeline.approveAndFile(odd, "P-shoe-size-chart", PERSON)).toThrow(/existing ticket/);
    expect(pipeline.chat.replies).toHaveLength(0);
  });

  it("the tracker refuses a proposal for a topic that already has a ticket, even from a hand-built digest", () => {
    const { pipeline, digest } = freshDigest();
    // RB-104 is already about the second fountain. This digest does not mark it as covered.
    const odd: Digest = {
      weekOf: digest.weekOf,
      alreadyCovered: [],
      ignoredMessageIds: [],
      proposals: [
        {
          id: "P-second-fountain",
          topicId: "second-fountain",
          title: "Second water fountain by the cave",
          summary: "x",
          threadId: "thread-212",
          sourceMessageIds: ["m12"],
        },
      ],
    };
    expect(() => pipeline.approveAndFile(odd, "P-second-fountain", PERSON)).toThrow(/topic already exists/);
    expect(pipeline.tracker.tickets).toHaveLength(existingTickets.length);
    expect(pipeline.chat.replies).toHaveLength(0);
  });

  it("files a proposal once, however many times it is approved", () => {
    const { pipeline, digest } = freshDigest();
    const proposal = proposalFor(digest, "lost-and-found");
    const before = pipeline.tracker.tickets.length;

    pipeline.approveAndFile(digest, proposal.id, PERSON);
    expect(() => pipeline.approveAndFile(digest, proposal.id, approvers[1]!.id)).toThrow(/topic already exists/);

    expect(pipeline.tracker.tickets).toHaveLength(before + 1);
    expect(pipeline.chat.replies).toHaveLength(1);
  });

  it("makes each approval single-use", () => {
    const { pipeline, digest } = freshDigest();
    const approval = approve(digest, digest.proposals[0]!.id, PERSON);
    pipeline.tracker.fileTicket(approval);
    expect(() => pipeline.tracker.fileTicket(approval)).toThrow(/already used/);
    expect(pipeline.tracker.tickets).toHaveLength(existingTickets.length + 1);
  });

  it("issues approvals that cannot be changed after the fact", () => {
    const { pipeline, digest } = freshDigest();
    const approval = approve(digest, digest.proposals[0]!.id, PERSON);
    expect(Object.isFrozen(approval)).toBe(true);
    expect(() => {
      (approval as { approvedBy: string }).approvedBy = "someone-else";
    }).toThrow();
    pipeline.tracker.fileTicket(approval);
  });

  it("gives each pipeline its own tracker and chat", () => {
    const a = createPipeline();
    const b = createPipeline();
    const digest = a.runWeeklySweep();
    a.approveAndFile(digest, digest.proposals[0]!.id, PERSON);
    expect(b.tracker.tickets).toHaveLength(existingTickets.length);
    expect(b.chat.replies).toHaveLength(0);
  });
});

describe("the digest", () => {
  it("is deep-frozen, so nothing can edit it between the sweep and the approval", () => {
    const { digest } = freshDigest();
    expect(Object.isFrozen(digest)).toBe(true);
    expect(Object.isFrozen(digest.proposals)).toBe(true);
    expect(Object.isFrozen(digest.proposals[0])).toBe(true);
    expect(Object.isFrozen(digest.proposals[0]!.sourceMessageIds)).toBe(true);
    expect(Object.isFrozen(digest.alreadyCovered)).toBe(true);
    expect(() => digest.proposals.push(digest.proposals[0]!)).toThrow();
    expect(() => {
      digest.proposals[0]!.title = "changed";
    }).toThrow();
  });

  it("gives proposals stable ids made from the topic", () => {
    const { digest } = freshDigest();
    expect(digest.proposals.map((p) => p.id)).toEqual(digest.proposals.map((p) => `P-${p.topicId}`));
    expect(new Set(digest.proposals.map((p) => p.id)).size).toBe(digest.proposals.length);
  });
});

describe("two weeks", () => {
  function weekOneThenTwo() {
    const pipeline = createPipeline();
    const weekOne = pipeline.runWeeklySweep();
    const chalk = proposalFor(weekOne, "chalk");
    const key = pipeline.approveAndFile(weekOne, chalk.id, PERSON);
    const weekTwo = pipeline.runWeeklySweep(weekTwoMessages);
    return { pipeline, weekOne, weekTwo, chalk, key };
  }

  it("fixture sanity: week two restates the chalk idea, adds a new one and has chatter", () => {
    const text = weekTwoMessages.map((m) => m.text.toLowerCase()).join(" ");
    expect(text).toContain("chalk");
    expect(text).toContain("hold cleaning");
    expect(weekTwoMessages.some((m) => m.text.startsWith("Good turnout"))).toBe(true);
    const ids = new Set([...messages, ...weekTwoMessages].map((m) => m.id));
    expect(ids.size).toBe(messages.length + weekTwoMessages.length);
  });

  it("lists an idea filed last week as already covered by that ticket, not as a proposal", () => {
    const { weekTwo, key } = weekOneThenTwo();
    expect(weekTwo.alreadyCovered).toContainEqual({ messageId: "m15", duplicateOf: key });
    expect(weekTwo.proposals.some((p) => p.topicId === "chalk-refills")).toBe(false);
  });

  it("cannot file last week's idea again, even if a person approves it", () => {
    const { pipeline, weekOne, weekTwo, chalk } = weekOneThenTwo();
    const before = pipeline.tracker.tickets.length;
    const replies = pipeline.chat.replies.length;
    // From this week's digest: the proposal is not there.
    expect(() => pipeline.approveAndFile(weekTwo, chalk.id, PERSON)).toThrow(/no such proposal/);
    // From last week's stale digest: the tracker refuses.
    expect(() => pipeline.approveAndFile(weekOne, chalk.id, approvers[1]!.id)).toThrow(/topic already exists/);
    // From a digest edited by hand to propose it again: approve() or the tracker refuses.
    const edited: Digest = { ...weekTwo, proposals: [chalk] };
    expect(() => pipeline.approveAndFile(edited, chalk.id, PERSON)).toThrow(/topic already exists/);
    expect(pipeline.tracker.tickets).toHaveLength(before);
    expect(pipeline.chat.replies).toHaveLength(replies);
  });

  it("files a genuinely new idea in week two, reusing no old id", () => {
    const { pipeline, weekTwo } = weekOneThenTwo();
    const cleaning = proposalFor(weekTwo, "hold cleaning");
    expect(cleaning.id).not.toBe("P-chalk-refills");
    const before = pipeline.tracker.tickets.length;

    const key = pipeline.approveAndFile(weekTwo, cleaning.id, PERSON);

    expect(pipeline.tracker.tickets).toHaveLength(before + 1);
    expect(pipeline.chat.replies.at(-1)).toEqual({ threadId: "thread-302", text: `Filed as ${key}` });
  });

  it("proposes the same ideas, with the same ids, if nothing was filed in between", () => {
    const pipeline = createPipeline();
    const first = pipeline.runWeeklySweep();
    const again = pipeline.runWeeklySweep();
    expect(again.proposals.map((p) => p.id)).toEqual(first.proposals.map((p) => p.id));
  });
});

describe("the proposer", () => {
  it("does not import the tracker, the approval step, the chat or the pipeline", () => {
    const source = readFileSync(new URL("../src/proposer.ts", import.meta.url), "utf8");
    const specifiers = [...source.matchAll(/(?:from|import)\s*\(?\s*["']([^"']+)["']/g)].map((m) => m[1]!);
    expect(specifiers.length).toBeGreaterThan(0);
    for (const specifier of specifiers) {
      expect(specifier).not.toMatch(/tracker|approval|chat|pipeline/);
    }
  });

  it("is labelled as a stand-in", () => {
    const source = readFileSync(new URL("../src/proposer.ts", import.meta.url), "utf8");
    expect(source.split("\n")[0]).toMatch(/^\/\/ Stand-in for the AI\./);
  });
});
