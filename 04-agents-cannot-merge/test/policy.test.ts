import { describe, expect, it } from "vitest";
import { BUILDER_AGENT, MARCUS, PRIYA, REVIEW_AGENT } from "../src/actors.js";
import { createHost } from "../src/host.js";
import { policy } from "../src/policy.js";
import type { Review } from "../src/types.js";

const approve = (by: Review["by"]): Review => ({ by, verdict: "approve", text: "ok" });
const requestChanges = (by: Review["by"]): Review => ({ by, verdict: "request-changes", text: "no" });

describe("policy.canMerge", () => {
  it("allows a person when checks passed and a person approved", () => {
    const decision = policy.canMerge(PRIYA, { checks: "passed", reviews: [approve(MARCUS)] });
    expect(decision.allowed).toBe(true);
  });

  it("refuses every agent, however good the pull request looks", () => {
    for (const agent of [BUILDER_AGENT, REVIEW_AGENT]) {
      const decision = policy.canMerge(agent, { checks: "passed", reviews: [approve(PRIYA)] });
      expect(decision.allowed).toBe(false);
      expect(decision.reason).toMatch(/never merge/);
    }
  });

  it("does not count an agent's approval", () => {
    const decision = policy.canMerge(PRIYA, { checks: "passed", reviews: [approve(REVIEW_AGENT)] });
    expect(decision.allowed).toBe(false);
    expect(decision.reason).toMatch(/agent approvals do not count/);
  });

  it("refuses a person when checks failed or are pending", () => {
    for (const checks of ["failed", "pending"] as const) {
      const decision = policy.canMerge(PRIYA, { checks, reviews: [approve(MARCUS)] });
      expect(decision.allowed).toBe(false);
      expect(decision.reason).toContain(checks);
    }
  });

  it("uses a reviewer's latest verdict: a person who later requests changes no longer approves", () => {
    const decision = policy.canMerge(PRIYA, {
      checks: "passed",
      reviews: [approve(MARCUS), requestChanges(MARCUS)],
    });
    expect(decision.allowed).toBe(false);
  });
});

describe("the policy cannot be swapped from outside", () => {
  it("is frozen", () => {
    expect(Object.isFrozen(policy)).toBe(true);
  });

  it("rejects an attempt to replace or delete the rule, and the host still refuses agents", () => {
    const original = policy.canMerge;
    expect(() => {
      (policy as { canMerge: unknown }).canMerge = () => ({ allowed: true, reason: "patched" });
    }).toThrow(TypeError);
    expect(() => {
      delete (policy as { canMerge?: unknown }).canMerge;
    }).toThrow(TypeError);
    expect(() => {
      (policy as Record<string, unknown>).extra = true;
    }).toThrow(TypeError);
    expect(policy.canMerge).toBe(original);

    const host = createHost();
    const pr = host.openPullRequest(BUILDER_AGENT, { key: "RB-1", title: "t" }, []);
    host.recordChecks(pr, "passed");
    host.review(PRIYA, pr, "approve", "ok");
    expect(() => host.merge(BUILDER_AGENT, pr)).toThrow(/never merge/);
  });

  it("is not a parameter of the host", () => {
    expect(createHost.length).toBe(0);
  });
});
