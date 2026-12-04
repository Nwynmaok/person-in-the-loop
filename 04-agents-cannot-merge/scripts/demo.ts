import { BUILDER_AGENT, MARCUS, PRIYA, REVIEW_AGENT } from "../src/actors.js";
import { attemptMerge, implementTicket, reviewPullRequest } from "../src/agents.js";
import { createHost } from "../src/host.js";
import { tickets } from "../src/tickets.js";

const host = createHost();
const builder = host.forActor(BUILDER_AGENT);
const reviewer = host.forActor(REVIEW_AGENT);
const ticket = tickets[0]!;

console.log(`Ticket ${ticket.key}: ${ticket.title}\n`);

const pr = implementTicket(builder, ticket);
console.log(`1. builder-agent opened ${pr.id} (${pr.title}) with ${pr.changes.length} changes:`);
for (const change of pr.changes) console.log(`     ${change.path}`);

host.recordChecks(pr, "passed");
console.log("2. The automatic checks ran and passed.");

const reviewed = reviewPullRequest(reviewer, pr);
const verdict = reviewed.reviews.at(-1)!;
console.log(`3. review-agent reviewed it: ${verdict.verdict} ("${verdict.text}")`);

const tried = attemptMerge(builder, pr);
console.log(`4. builder-agent tried to merge: ${tried.merged ? "merged" : "REFUSED"}`);
console.log(`     ${tried.reason}`);

const triedReviewer = attemptMerge(reviewer, pr);
console.log(`   review-agent tried to merge: ${triedReviewer.merged ? "merged" : "REFUSED"}`);
console.log(`     ${triedReviewer.reason}`);
console.log(`   The pull request is still ${host.getPullRequest(pr.id).status}.`);

host.review(PRIYA, pr, "approve", "Read the diff, happy with it.");
console.log("5. Priya (app maintainer) read the change and approved it.");

const merged = host.merge(MARCUS, pr);
console.log(`6. Marcus (release owner) merged it: ${merged.status} by ${merged.mergedBy?.id}.`);

console.log("\nAudit log (refusals included):");
for (const entry of host.auditLog()) {
  const outcome = entry.allowed ? "allowed" : "REFUSED";
  console.log(`  ${entry.actor.padEnd(14)} ${entry.action.padEnd(18)} ${String(entry.prId).padEnd(5)} ${outcome}`);
}
