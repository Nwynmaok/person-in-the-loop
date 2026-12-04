import { codemap, docs, release } from "../src/data.js";
import { proposeDocEdits, AI_IDENTITY } from "../src/proposer.js";
import { approve, merge, openReview, recordChecks } from "../src/review.js";
import { publish } from "../src/publisher.js";
import { DocsSite } from "../src/site.js";

const site = new DocsSite(docs);
const line = (text = "") => console.log(text);

line(`Release ${release.version} changed ${release.changes.length} files:`);
for (const c of release.changes) line(`  ${c.file}: ${c.summary}`);

line();
line(`1. The AI (${AI_IDENTITY}) proposes docs edits in one pull request.`);
const pr = proposeDocEdits(release, codemap, docs);
if (!pr) throw new Error("The demo release should produce a pull request.");
line(`  ${pr.title} (${pr.id})`);
for (const e of pr.edits) line(`  - page "${e.slug}": ${e.reason}`);
const untouched = docs.filter((d) => !pr.edits.some((e) => e.slug === d.slug));
line(`  Pages left alone: ${untouched.map((d) => d.slug).join(", ")}`);

line();
line("2. Plain-code checks run on the pull request.");
const reviewed = openReview(pr);
const report = recordChecks(reviewed, { release, codemap, docs });
for (const r of report.results) line(`  [${r.passed ? "pass" : "FAIL"}] ${r.name}`);
line(`  All passed: ${report.allPassed}`);

line();
line("3. Publishing before a person has merged is refused.");
try {
  publish(reviewed, site);
} catch (err) {
  line(`  Refused: ${(err as Error).message}`);
}

line();
line("4. The AI tries to approve its own pull request.");
try {
  approve(reviewed, AI_IDENTITY);
} catch (err) {
  line(`  Refused: ${(err as Error).message}`);
}

line();
line("5. A person reviews and merges.");
approve(reviewed, "Priya");
line("  Priya (front desk lead) approved it.");
merge(reviewed, "Marcus");
line("  Marcus (head setter) merged it.");

line();
line("6. Plain code publishes to the docs site.");
const written = publish(reviewed, site);
line(`  Wrote pages: ${written.join(", ")}`);
line();
line("7. Publishing the same pull request again is refused.");
try {
  publish(reviewed, site);
} catch (err) {
  line(`  Refused: ${(err as Error).message}`);
}

line();
line("The day-passes page now ends with:");
const page = site.getPage("day-passes")!;
for (const l of page.body.split("\n").slice(-1)) line(`  ${l}`);
