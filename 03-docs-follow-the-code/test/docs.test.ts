import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { codemap, docs, release, reviewers } from "../src/data.js";
import { proposeDocEdits, AI_IDENTITY } from "../src/proposer.js";
import { runChecks } from "../src/checks.js";
import { approve, isMerged, merge, openReview, recordChecks, type ReviewedPr } from "../src/review.js";
import { publish } from "../src/publisher.js";
import { DocsSite } from "../src/site.js";
import type { PullRequest, Release } from "../src/types.js";

const context = { release, codemap, docs };

const changedSlugs = (): Set<string> =>
  new Set(release.changes.filter((c) => c.file in codemap).map((c) => codemap[c.file]!));

function proposed(): PullRequest {
  const pr = proposeDocEdits(release, codemap, docs);
  if (!pr) throw new Error("expected a pull request");
  return pr;
}

/** An opened review with checks recorded, not yet approved. */
function openWithChecks(pr: PullRequest = proposed()): ReviewedPr {
  const reviewed = openReview(pr);
  recordChecks(reviewed, context);
  return reviewed;
}

function mergedReview(): ReviewedPr {
  const reviewed = openWithChecks();
  approve(reviewed, "Priya");
  merge(reviewed, "Marcus");
  return reviewed;
}

function handBuilt(edit: Partial<PullRequest["edits"][number]>): PullRequest {
  const base = docs.find((d) => d.slug === "day-passes")!;
  return {
    id: "hand-built",
    title: "Hand built",
    edits: [{ slug: base.slug, before: base.body, after: `${base.body} extra`, reason: "test", ...edit }],
  };
}

function importsOf(file: string): string[] {
  const source = readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8");
  return [...source.matchAll(/(?:from|import)\s+["']([^"']+)["']/g)].map((m) => m[1]!);
}

describe("fixture sanity", () => {
  it("has both mapped and unmapped changes", () => {
    const mapped = release.changes.filter((c) => c.file in codemap);
    const unmapped = release.changes.filter((c) => !(c.file in codemap));
    expect(mapped.length).toBeGreaterThan(0);
    expect(unmapped.length).toBeGreaterThan(0);
    expect(changedSlugs().size).toBeGreaterThanOrEqual(2);
  });

  it("has pages that no change maps to", () => {
    const untouched = docs.filter((d) => !changedSlugs().has(d.slug));
    expect(untouched.length).toBeGreaterThanOrEqual(2);
  });

  it("has a page where more than one change lands", () => {
    const perPage = new Map<string, number>();
    for (const c of release.changes) {
      if (c.file in codemap) perPage.set(codemap[c.file]!, (perPage.get(codemap[c.file]!) ?? 0) + 1);
    }
    expect([...perPage.values()].some((n) => n > 1)).toBe(true);
  });

  it("has valid links in every current page and two listed reviewers who are not the AI", () => {
    const slugs = new Set(docs.map((d) => d.slug));
    for (const d of docs) {
      for (const m of d.body.matchAll(/\]\(\/([^)]*)\)/g)) expect(slugs.has(m[1]!)).toBe(true);
    }
    expect(reviewers.length).toBeGreaterThanOrEqual(2);
    expect(reviewers.map((p) => p.name)).not.toContain(AI_IDENTITY);
  });
});

describe("proposer (stand-in for the AI)", () => {
  it("edits exactly the pages whose code changed, all in one pull request", () => {
    const pr = proposed();
    expect(pr.edits.map((e) => e.slug).sort()).toEqual([...changedSlugs()].sort());
    for (const edit of pr.edits) {
      const page = docs.find((d) => d.slug === edit.slug)!;
      expect(edit.before).toBe(page.body);
      expect(edit.after).not.toBe(page.body);
    }
  });

  it("puts every change to one page into that page's single edit", () => {
    const edit = proposed().edits.find((e) => e.slug === "route-board")!;
    expect(edit.after).toContain("setter note");
    expect(edit.after).toContain("filtered by wall");
  });

  it("does not mention the unmapped change anywhere", () => {
    const text = JSON.stringify(proposed());
    expect(text).not.toContain("fake-clock");
  });

  it("returns no pull request when only unmapped files changed", () => {
    const onlyUnmapped: Release = {
      version: "2.4.1",
      changes: [{ file: "test/helpers/fake-clock.ts", summary: "Internal test helper." }],
    };
    expect(proposeDocEdits(onlyUnmapped, codemap, docs)).toBeNull();
  });
});

describe("checks", () => {
  const failed = (pr: PullRequest, name: string) =>
    runChecks(pr, context).results.find((r) => r.name === name)!.passed === false;

  it("passes on the proposer's pull request", () => {
    const report = runChecks(proposed(), context);
    expect(report.allPassed).toBe(true);
    expect(report.results.length).toBe(6);
  });

  it("catches an edit to a page whose code did not change", () => {
    const pr = handBuilt({});
    pr.edits[0] = { ...pr.edits[0]!, slug: "account", before: docs.find((d) => d.slug === "account")!.body };
    const report = runChecks(pr, context);
    expect(report.allPassed).toBe(false);
    expect(failed(pr, "every edited page is mapped from a changed file")).toBe(true);
  });

  it("catches an edit to a page that does not exist", () => {
    const pr = handBuilt({ slug: "no-such-page" });
    expect(failed(pr, "every edited page exists")).toBe(true);
  });

  it("catches a stale before text", () => {
    const pr = handBuilt({ before: "Older text that the page no longer has." });
    expect(failed(pr, "before text matches the current page")).toBe(true);
  });

  it("catches a broken link", () => {
    const base = docs.find((d) => d.slug === "day-passes")!.body;
    const pr = handBuilt({ after: `${base}\n\nSee [prices](/prices).` });
    const report = runChecks(pr, context);
    expect(report.allPassed).toBe(false);
    expect(failed(pr, "every link resolves to a page")).toBe(true);
  });

  it("catches the same page edited twice in one pull request", () => {
    const pr = handBuilt({});
    pr.edits.push({ ...pr.edits[0]! });
    const report = runChecks(pr, context);
    expect(report.allPassed).toBe(false);
    expect(failed(pr, "no page is edited twice")).toBe(true);
  });

  it("catches an emptied page", () => {
    const pr = handBuilt({ after: "  \n " });
    expect(failed(pr, "no page becomes empty")).toBe(true);
  });
});

describe("review: merge and approve", () => {
  it("refuses the AI identity and unknown people, for approve and merge", () => {
    const reviewed = openWithChecks();
    expect(() => approve(reviewed, AI_IDENTITY)).toThrow(/AI/);
    expect(() => approve(reviewed, "Stranger")).toThrow(/not a listed reviewer/);
    approve(reviewed, "Priya");
    expect(() => merge(reviewed, AI_IDENTITY)).toThrow(/AI/);
    expect(() => merge(reviewed, "Stranger")).toThrow(/not a listed reviewer/);
    expect(reviewed.status).toBe("approved");
  });

  it("refuses to merge when checks failed, even if approved", () => {
    const pr = handBuilt({ before: "Stale." });
    const reviewed = openReview(pr);
    recordChecks(reviewed, context);
    approve(reviewed, "Priya");
    expect(reviewed.checks?.allPassed).toBe(false);
    expect(() => merge(reviewed, "Marcus")).toThrow(/Cannot merge: checks did not all pass/);
    expect(isMerged(reviewed)).toBe(false);
  });

  it("computes the checks itself: the stored report is the review's own, not one supplied", () => {
    const bad = openReview(handBuilt({ before: "Stale." }));
    const report = recordChecks(bad, context);
    expect(report).toEqual(runChecks(bad.pr, context));
    expect(bad.checks).toEqual(report);
    expect(report.allPassed).toBe(false);
  });

  it("cannot be given a report from another pull request or an invented one", () => {
    const good = runChecks(proposed(), context);
    expect(good.allPassed).toBe(true);
    for (const report of [good, { results: [], allPassed: true }]) {
      const bad = openReview(handBuilt({ before: "Stale." }));
      // Callers used to be able to do this; the second argument is now a context, not a report.
      expect(() => recordChecks(bad, report as never)).toThrow();
      expect(bad.checks).toBeNull();
      approve(bad, "Priya");
      expect(() => merge(bad, "Marcus")).toThrow(/checks have not been recorded/);
      expect(isMerged(bad)).toBe(false);
    }
  });

  it("recomputes against the review's own pull request even after a good one was checked elsewhere", () => {
    openWithChecks();
    const bad = openReview(handBuilt({ before: "Stale." }));
    recordChecks(bad, context);
    approve(bad, "Priya");
    expect(() => merge(bad, "Marcus")).toThrow(/did not all pass/);
  });

  it("refuses to merge without an approval", () => {
    const reviewed = openWithChecks();
    expect(() => merge(reviewed, "Marcus")).toThrow(/no approval/);
    expect(reviewed.status).toBe("open");
  });

  it("refuses to merge before checks are recorded", () => {
    const reviewed = openReview(proposed());
    approve(reviewed, "Priya");
    expect(() => merge(reviewed, "Marcus")).toThrow(/checks have not been recorded/);
  });

  it("freezes the pull request so edits cannot change after review", () => {
    const reviewed = openWithChecks();
    expect(() => {
      (reviewed.pr.edits[0] as { after: string }).after = "changed after approval";
    }).toThrow();
  });
});

describe("publisher (the guardrail)", () => {
  it("refuses an open pull request", () => {
    const site = new DocsSite(docs);
    expect(() => publish(openWithChecks(), site)).toThrow(/not merged by a person \(status: open\)/);
    expect(site.snapshot()).toEqual(Object.fromEntries(docs.map((d) => [d.slug, d.body])));
  });

  it("refuses an approved but unmerged pull request", () => {
    const reviewed = openWithChecks();
    approve(reviewed, "Priya");
    const site = new DocsSite(docs);
    expect(() => publish(reviewed, site)).toThrow(/not merged by a person \(status: approved\)/);
    expect(site.getPage("day-passes")!.body).toBe(docs.find((d) => d.slug === "day-passes")!.body);
  });

  it("refuses a pull request whose checks failed (it can never be merged, so never published)", () => {
    const reviewed = openReview(handBuilt({ before: "Stale." }));
    recordChecks(reviewed, context);
    approve(reviewed, "Priya");
    const site = new DocsSite(docs);
    expect(() => merge(reviewed, "Marcus")).toThrow(/Cannot merge: checks did not all pass/);
    expect(() => publish(reviewed, site)).toThrow(/not merged by a person \(status: approved\)/);
    expect(site.snapshot()).toEqual(Object.fromEntries(docs.map((d) => [d.slug, d.body])));
  });

  it("refuses an object that only looks merged", () => {
    const real = mergedReview();
    const lookalike = { ...real, pr: real.pr, status: "merged", checks: real.checks } as ReviewedPr;
    const site = new DocsSite(docs);
    expect(() => publish(lookalike, site)).toThrow(/not merged by a person/);
    expect(site.snapshot()).toEqual(Object.fromEntries(docs.map((d) => [d.slug, d.body])));
  });

  it("after a person merges, the pages equal the merged text and other pages are unchanged", () => {
    const reviewed = mergedReview();
    expect(reviewed.mergedBy).toBe("Marcus");
    const site = new DocsSite(docs);
    const before = site.snapshot();
    const written = publish(reviewed, site);
    const after = site.snapshot();

    expect(written.sort()).toEqual(reviewed.pr.edits.map((e) => e.slug).sort());
    for (const edit of reviewed.pr.edits) expect(after[edit.slug]).toBe(edit.after);
    const edited = new Set(reviewed.pr.edits.map((e) => e.slug));
    for (const doc of docs) {
      if (!edited.has(doc.slug)) expect(after[doc.slug]).toBe(before[doc.slug]);
    }
    expect(Object.keys(after).sort()).toEqual(docs.map((d) => d.slug).sort());
  });

  it("writes nothing if one target page is missing", () => {
    const reviewed = mergedReview();
    const smaller = new DocsSite(docs.filter((d) => d.slug !== "route-board"));
    const before = smaller.snapshot();
    expect(() => publish(reviewed, smaller)).toThrow(/no page called route-board/);
    expect(smaller.snapshot()).toEqual(before);
  });
});

describe("publisher: live page and single use", () => {
  it("refuses, writing nothing, if a page was edited on the site after the merge", () => {
    const reviewed = mergedReview();
    const site = new DocsSite(docs);
    const edited = reviewed.pr.edits[reviewed.pr.edits.length - 1]!.slug;
    site.writePage(edited, "A person fixed a typo directly on the site.");
    const before = site.snapshot();
    expect(() => publish(reviewed, site)).toThrow(
      new RegExp(`page ${edited} changed on the site since this pull request was written`),
    );
    expect(site.snapshot()).toEqual(before);
  });

  it("refuses a second publish of the same pull request", () => {
    const reviewed = mergedReview();
    const site = new DocsSite(docs);
    publish(reviewed, site);
    const afterFirst = site.snapshot();
    expect(() => publish(reviewed, site)).toThrow(/already published/);
    expect(site.snapshot()).toEqual(afterFirst);
  });

  it("does not let a second publish overwrite a later edit on the site", () => {
    const reviewed = mergedReview();
    const site = new DocsSite(docs);
    publish(reviewed, site);
    site.writePage("day-passes", "Edited after publishing.");
    expect(() => publish(reviewed, site)).toThrow(/already published/);
    expect(site.getPage("day-passes")!.body).toBe("Edited after publishing.");
  });

  it("a failed attempt does not use up the pull request: it publishes once the site matches", () => {
    const reviewed = mergedReview();
    const site = new DocsSite(docs);
    site.writePage("route-board", "Temporarily different.");
    expect(() => publish(reviewed, site)).toThrow(/changed on the site/);
    const fresh = new DocsSite(docs);
    expect(publish(reviewed, fresh).length).toBe(reviewed.pr.edits.length);
  });
});

describe("module boundaries", () => {
  it("publisher.ts and checks.ts do not import the proposer", () => {
    for (const file of ["publisher.ts", "checks.ts", "review.ts"]) {
      expect(importsOf(file).some((i) => i.includes("proposer"))).toBe(false);
    }
  });

  it("the proposer imports nothing from the publisher, review, checks or site", () => {
    const imports = importsOf("proposer.ts");
    for (const banned of ["publisher", "review", "checks", "site"]) {
      expect(imports.some((i) => i.includes(banned))).toBe(false);
    }
  });
});
