// Plain-code checks over a docs pull request. No AI, and no import of the proposer.

import type { Codemap, CheckReport, CheckResult, Doc, PullRequest, Release } from "./types.js";

const LINK = /\]\(\/([^)\s]*)\)/g;

export function runChecks(
  pr: PullRequest,
  context: { release: Release; codemap: Codemap; docs: Doc[] },
): CheckReport {
  const { release, codemap, docs } = context;
  const current = new Map(docs.map((d) => [d.slug, d]));
  const changedPages = new Set<string>();
  for (const change of release.changes) {
    if (Object.hasOwn(codemap, change.file)) changedPages.add(codemap[change.file]!);
  }

  const list = (slugs: string[]) => (slugs.length ? slugs.join(", ") : "none");
  const results: CheckResult[] = [];
  const add = (name: string, bad: string[], okDetail: string) =>
    results.push({
      name,
      passed: bad.length === 0,
      detail: bad.length === 0 ? okDetail : `Problem: ${list(bad)}`,
    });

  add(
    "every edited page exists",
    pr.edits.filter((e) => !current.has(e.slug)).map((e) => e.slug),
    "all edited pages exist",
  );
  const seen = new Set<string>();
  const repeated = new Set<string>();
  for (const e of pr.edits) {
    if (seen.has(e.slug)) repeated.add(e.slug);
    seen.add(e.slug);
  }
  add("no page is edited twice", [...repeated], "each page is edited once");
  add(
    "every edited page is mapped from a changed file",
    pr.edits.filter((e) => !changedPages.has(e.slug)).map((e) => e.slug),
    "all edited pages have changed code",
  );
  add(
    "before text matches the current page",
    pr.edits.filter((e) => current.get(e.slug)?.body !== e.before).map((e) => e.slug),
    "all before text is current",
  );
  add(
    "no page becomes empty",
    pr.edits.filter((e) => e.after.trim() === "").map((e) => e.slug),
    "no page is emptied",
  );
  const broken: string[] = [];
  for (const edit of pr.edits) {
    for (const match of edit.after.matchAll(LINK)) {
      if (!current.has(match[1]!)) broken.push(`${edit.slug} -> /${match[1]}`);
    }
  }
  add("every link resolves to a page", broken, "all links resolve");

  return { results, allPassed: results.every((r) => r.passed) };
}
