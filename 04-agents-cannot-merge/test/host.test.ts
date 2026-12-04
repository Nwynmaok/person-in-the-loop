import { describe, expect, it } from "vitest";
import { ACTORS, BUILDER_AGENT, MARCUS, PRIYA, REVIEW_AGENT, type Actor } from "../src/actors.js";
import { RefusedError, createHost } from "../src/host.js";

const ticket = { key: "RB-900", title: "A small change" };
const changes = [
  { path: "src/day-pass/rb-900.ts", summary: "Add expiry time" },
  { path: "test/day-pass/rb-900.test.ts", summary: "Tests" },
];

function openWithChecks(status: "passed" | "failed" | "pending") {
  const host = createHost();
  const pr = host.openPullRequest(BUILDER_AGENT, ticket, changes);
  host.recordChecks(pr, status);
  return { host, pr };
}

describe("fixture sanity", () => {
  it("has agents of both roles and people", () => {
    const agents = ACTORS.filter((actor) => actor.kind === "agent");
    const people = ACTORS.filter((actor) => actor.kind === "person");
    expect(agents.map((actor) => actor.role).sort()).toEqual(["implementing agent", "reviewing agent"]);
    expect(people.length).toBeGreaterThanOrEqual(2);
  });
});

describe("agents merge nothing", () => {
  for (const agent of [BUILDER_AGENT, REVIEW_AGENT]) {
    it(`${agent.id}: merge is refused even with passing checks and a person's approval`, () => {
      const { host, pr } = openWithChecks("passed");
      host.review(PRIYA, pr, "approve", "Looks right.");

      expect(() => host.merge(agent, pr)).toThrow(RefusedError);
      expect(() => host.merge(agent, pr)).toThrow(/never merge/);

      expect(host.getPullRequest(pr.id).status).toBe("open");
      expect(host.getPullRequest(pr.id).mergedBy).toBeNull();
      const refusals = host.auditLog().filter((entry) => entry.action === "merge" && !entry.allowed);
      expect(refusals.length).toBeGreaterThan(0);
      expect(refusals.every((entry) => entry.actor === agent.id && entry.prId === pr.id)).toBe(true);
    });
  }

  it("refuses an actor that claims to be a person but is not in the registry as one", () => {
    const { host, pr } = openWithChecks("passed");
    host.review(PRIYA, pr, "approve", "ok");
    const forged: Actor = { id: "builder-agent", kind: "person", role: "totally a person" };
    expect(() => host.merge(forged, pr)).toThrow(/unknown actor/);
    expect(host.getPullRequest(pr.id).status).toBe("open");
    expect(host.auditLog().at(-1)).toMatchObject({ actor: "builder-agent", action: "merge", allowed: false });
  });

  it("refuses a stranger", () => {
    const { host, pr } = openWithChecks("passed");
    host.review(PRIYA, pr, "approve", "ok");
    const stranger: Actor = { id: "mallory", kind: "person", role: "unknown" };
    expect(() => host.merge(stranger, pr)).toThrow(/unknown actor/);
  });

  it("does not let a caller change a pull request by editing the object it got back", () => {
    const { host, pr } = openWithChecks("failed");
    expect(() => {
      (pr as { checks: string }).checks = "passed";
    }).toThrow(TypeError);
    const forgedRef = { ...pr, checks: "passed" as const };
    expect(() => host.merge(PRIYA, forgedRef)).toThrow(/Checks are failed/);
  });
});

describe("an agent's approval is not enough", () => {
  it("a person cannot merge on an agent's approval alone", () => {
    const { host, pr } = openWithChecks("passed");
    host.review(REVIEW_AGENT, pr, "approve", "Looks good.");

    expect(() => host.merge(PRIYA, pr)).toThrow(/agent approvals do not count/);
    expect(host.getPullRequest(pr.id).status).toBe("open");
    // The agent's approval is still recorded.
    expect(host.getPullRequest(pr.id).reviews).toHaveLength(1);
  });
});

describe("a person's merge needs passing checks", () => {
  for (const status of ["failed", "pending"] as const) {
    it(`is refused when checks are ${status}`, () => {
      const { host, pr } = openWithChecks(status);
      host.review(PRIYA, pr, "approve", "ok");
      host.review(MARCUS, pr, "approve", "ok");
      expect(() => host.merge(PRIYA, pr)).toThrow(new RegExp(status));
      expect(host.getPullRequest(pr.id).status).toBe("open");
    });
  }

  it("is refused when new code is pushed after the checks passed", () => {
    const { host, pr } = openWithChecks("passed");
    host.review(PRIYA, pr, "approve", "ok");
    host.push(BUILDER_AGENT, pr, [{ path: "src/day-pass/extra.ts", summary: "More" }]);
    expect(host.getPullRequest(pr.id).checks).toBe("pending");
    expect(() => host.merge(MARCUS, pr)).toThrow(/pending/);
  });
});

describe("a push resets checks and dismisses approvals", () => {
  it("resets checks to pending", () => {
    const { host, pr } = openWithChecks("passed");
    expect(host.getPullRequest(pr.id).checks).toBe("passed");
    const after = host.push(BUILDER_AGENT, pr, [{ path: "src/day-pass/more.ts", summary: "More" }]);
    expect(after.checks).toBe("pending");
  });

  it("refuses a merge of code no person saw, until a person approves again", () => {
    const { host, pr } = openWithChecks("passed");
    host.review(PRIYA, pr, "approve", "Read it, fine.");
    host.push(BUILDER_AGENT, pr, [{ path: "src/day-pass/sneaky.ts", summary: "New code after approval" }]);
    host.recordChecks(pr, "passed");

    // Checks are green again, but Priya approved the old code.
    expect(() => host.merge(MARCUS, pr)).toThrow(/No approval from a person/);
    expect(host.getPullRequest(pr.id).status).toBe("open");

    const dismissal = host.auditLog().find((entry) => entry.action === "push" && entry.detail.includes("1 approval(s) dismissed"));
    expect(dismissal).toBeDefined();

    host.review(PRIYA, pr, "approve", "Read the new code too.");
    expect(host.merge(MARCUS, pr).status).toBe("merged");
  });
});

describe("a person can merge when checks passed and a person approved", () => {
  it("merges and records who did it", () => {
    const { host, pr } = openWithChecks("passed");
    host.review(REVIEW_AGENT, pr, "approve", "Fine by me.");
    host.review(PRIYA, pr, "approve", "Fine by me too.");

    const merged = host.merge(MARCUS, pr);
    expect(merged.status).toBe("merged");
    expect(merged.mergedBy?.id).toBe("marcus");
    expect(host.auditLog().at(-1)).toMatchObject({ actor: "marcus", action: "merge", allowed: true });
  });

  it("cannot be merged twice, and a merged pull request takes no more pushes", () => {
    const { host, pr } = openWithChecks("passed");
    host.review(PRIYA, pr, "approve", "ok");
    host.merge(MARCUS, pr);
    expect(() => host.merge(MARCUS, pr)).toThrow(/already merged/);
    expect(() => host.push(BUILDER_AGENT, pr, changes)).toThrow(/already merged/);
  });
});

describe("agents do real work", () => {
  it("can open, push, comment and review, and every action is audited", () => {
    const host = createHost();
    const builder = host.forActor(BUILDER_AGENT);
    const reviewer = host.forActor(REVIEW_AGENT);

    const pr = builder.openPullRequest(ticket, [changes[0]!]);
    expect(pr.author.id).toBe("builder-agent");
    builder.push(pr, [changes[1]!]);
    builder.comment(pr, "Added the test.");
    reviewer.comment(pr, "Thanks.");
    reviewer.review(pr, "approve", "Good.");

    const now = host.getPullRequest(pr.id);
    expect(now.changes).toHaveLength(2);
    expect(now.comments.map((comment) => comment.by.id)).toEqual(["builder-agent", "review-agent"]);
    expect(now.reviews).toHaveLength(1);

    const actions = host.auditLog().map((entry) => `${entry.actor}:${entry.action}:${entry.allowed}`);
    expect(actions).toEqual([
      "builder-agent:open-pull-request:true",
      "builder-agent:push:true",
      "builder-agent:comment:true",
      "review-agent:comment:true",
      "review-agent:review:true",
    ]);
  });

  it("are not handed a way to report check results", () => {
    const handle = createHost().forActor(BUILDER_AGENT);
    expect("recordChecks" in handle).toBe(false);
  });

  it("a handle exposes no way to act as another actor or to record checks", () => {
    const host = createHost();
    for (const agent of [BUILDER_AGENT, REVIEW_AGENT]) {
      const handle = host.forActor(agent);
      expect(Object.keys(handle).sort()).toEqual(["comment", "get", "merge", "openPullRequest", "push", "review"]);
      expect(Object.isFrozen(handle)).toBe(true);
      for (const name of ["recordChecks", "forActor", "getPullRequest", "auditLog"]) {
        expect(name in handle).toBe(false);
      }
    }

    // Extra arguments cannot switch identity: the actor is fixed inside the handle.
    const builder = host.forActor(BUILDER_AGENT) as unknown as {
      openPullRequest: (...args: unknown[]) => { author: { id: string } };
    };
    const pr = builder.openPullRequest(ticket, changes, PRIYA);
    expect(pr.author.id).toBe("builder-agent");
  });

  it("their handle's merge still goes through the policy", () => {
    const host = createHost();
    const builder = host.forActor(BUILDER_AGENT);
    const pr = builder.openPullRequest(ticket, changes);
    host.recordChecks(pr, "passed");
    host.review(PRIYA, pr, "approve", "ok");
    expect(() => builder.merge(pr)).toThrow(/never merge/);
    expect(host.getPullRequest(pr.id).status).toBe("open");
  });
});
