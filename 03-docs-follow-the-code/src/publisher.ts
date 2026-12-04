// THE GUARDRAIL. Plain code, no AI.
//
// This is the only place docs reach the site. It refuses unless the pull request was merged
// by a person and its checks all passed, and then it writes exactly each edit's `after` text
// to its page and nothing else. Each edit's `before` must equal the live page right now, so
// a page changed on the site after the merge blocks the publish. A reviewed pull request
// can be published once. It does not import the proposer.

import { isMerged, type ReviewedPr } from "./review.js";
import type { DocsSite } from "./site.js";

const published = new WeakSet<object>();

/** Publishes a merged pull request and returns the slugs it wrote. */
export function publish(reviewed: ReviewedPr, site: DocsSite): string[] {
  if (!isMerged(reviewed)) {
    throw new Error(`Refusing to publish: this pull request was not merged by a person (status: ${reviewed.status}).`);
  }
  // Defence in depth: merge() already requires passing checks, so no public path reaches this.
  if (!reviewed.checks?.allPassed) {
    throw new Error("Refusing to publish: the checks did not all pass.");
  }
  if (published.has(reviewed)) {
    throw new Error("Refusing to publish: this pull request was already published.");
  }
  const edits = reviewed.pr.edits;
  // Verify every target first so a bad edit cannot leave the site half-written.
  for (const edit of edits) {
    const live = site.getPage(edit.slug);
    if (!live) throw new Error(`Refusing to publish: no page called ${edit.slug}.`);
    if (live.body !== edit.before) {
      throw new Error(
        `Refusing to publish: page ${edit.slug} changed on the site since this pull request was written.`,
      );
    }
  }
  for (const edit of edits) site.writePage(edit.slug, edit.after);
  published.add(reviewed);
  return edits.map((e) => e.slug);
}
