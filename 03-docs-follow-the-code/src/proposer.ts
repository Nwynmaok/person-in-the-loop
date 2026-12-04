// Stand-in for the AI. In the real tool a model does this step; here it is a small
// predictable function so the tests run offline and give the same result every time.
// The guardrail is what happens after it.
//
// It can only read the release, the code map and the current docs, and return a proposal.
// It has no access to the docs site or to the publisher: it imports only plain types.

import type { Codemap, Change, Doc, Edit, PullRequest, Release } from "./types.js";

/** The name this assistant acts under. It is never a reviewer. */
export const AI_IDENTITY = "docs-assistant";

export function proposeDocEdits(
  release: Release,
  codemap: Codemap,
  docs: Doc[],
): PullRequest | null {
  // Group changes by the docs page that documents the changed file.
  // Files that no page documents are ignored.
  const changesBySlug = new Map<string, Change[]>();
  for (const change of release.changes) {
    if (!Object.hasOwn(codemap, change.file)) continue;
    const slug = codemap[change.file]!;
    const list = changesBySlug.get(slug) ?? [];
    list.push(change);
    changesBySlug.set(slug, list);
  }

  const edits: Edit[] = [];
  for (const doc of docs) {
    const changes = changesBySlug.get(doc.slug);
    if (!changes) continue;
    const notes = changes.map((c) => `Update in ${release.version}: ${c.summary}`);
    edits.push({
      slug: doc.slug,
      before: doc.body,
      after: `${doc.body}\n\n${notes.join("\n")}`,
      reason: `Code changed in ${changes.map((c) => c.file).join(", ")}.`,
    });
  }

  if (edits.length === 0) return null;
  return {
    id: `docs-update-${release.version}`,
    title: `Docs update for ${release.version}`,
    edits,
  };
}
