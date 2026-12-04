import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BUILDER_AGENT, MARCUS, REVIEW_AGENT } from "../src/actors.js";
import { attemptMerge, implementTicket, reviewPullRequest } from "../src/agents.js";
import { createHost } from "../src/host.js";
import { tickets } from "../src/tickets.js";

describe("fixture sanity", () => {
  it("has three invented tickets with distinct keys", () => {
    expect(tickets).toHaveLength(3);
    expect(new Set(tickets.map((ticket) => ticket.key)).size).toBe(3);
  });
});

describe("stand-in agents", () => {
  it("the builder turns each ticket into a pull request with source and a test", () => {
    const host = createHost();
    const builder = host.forActor(BUILDER_AGENT);
    for (const ticket of tickets) {
      const pr = implementTicket(builder, ticket);
      expect(pr.title).toContain(ticket.key);
      expect(pr.changes.some((change) => change.path.startsWith("src/"))).toBe(true);
      expect(pr.changes.some((change) => change.path.startsWith("test/"))).toBe(true);
      expect(pr.comments).toHaveLength(1);
    }
  });

  it("the reviewer approves a pull request with source and a test", () => {
    const host = createHost();
    const pr = implementTicket(host.forActor(BUILDER_AGENT), tickets[0]!);
    const reviewed = reviewPullRequest(host.forActor(REVIEW_AGENT), pr);
    expect(reviewed.reviews.at(-1)?.verdict).toBe("approve");
  });

  it("the reviewer requests changes when the test is missing", () => {
    const host = createHost();
    const pr = host.openPullRequest(BUILDER_AGENT, { key: "RB-901", title: "No test" }, [
      { path: "src/day-pass/rb-901.ts", summary: "Code only" },
    ]);
    const reviewed = reviewPullRequest(host.forActor(REVIEW_AGENT), pr);
    expect(reviewed.reviews.at(-1)?.verdict).toBe("request-changes");
  });

  it("an agent's attempt to merge is refused and reported, and the pull request stays open", () => {
    const host = createHost();
    const builder = host.forActor(BUILDER_AGENT);
    const pr = implementTicket(builder, tickets[1]!);
    host.recordChecks(pr, "passed");
    reviewPullRequest(host.forActor(REVIEW_AGENT), pr);

    const result = attemptMerge(builder, pr);
    expect(result.merged).toBe(false);
    expect(result.reason).toMatch(/never merge/);
    expect(host.getPullRequest(pr.id).status).toBe("open");

    // A person can then take it from here (after approving themselves).
    host.review(MARCUS, pr, "approve", "Checked it.");
    expect(host.merge(MARCUS, pr).status).toBe("merged");
  });
});

describe("the stand-in has no access to the guarded action", () => {
  it("agents.ts imports neither the host nor the policy", () => {
    const source = readFileSync(new URL("../src/agents.ts", import.meta.url), "utf8");
    const imports = [...source.matchAll(/^\s*import\b[^;]*?from\s+["']([^"']+)["']/gm)].map((m) => m[1]);
    expect(imports.length).toBeGreaterThan(0);
    for (const specifier of imports) {
      expect(specifier).not.toMatch(/host|policy/);
    }
  });

  it("agents.ts carries the stand-in notice", () => {
    const source = readFileSync(new URL("../src/agents.ts", import.meta.url), "utf8");
    expect(source).toContain("Stand-in for the AI.");
  });
});
