import { approvers, weekTwoMessages } from "../src/data.js";
import { createPipeline } from "../src/pipeline.js";

const pipeline = createPipeline();
const digest = pipeline.runWeeklySweep();
const line = (text = "") => console.log(text);

line(`Weekly digest for the week of ${digest.weekOf}`);
line("(the AI stand-in read the channel; nothing has been filed or posted)");
line();

line("Proposals, waiting for a person:");
for (const p of digest.proposals) {
  line(`  ${p.id}  ${p.title}  [from ${p.sourceMessageIds.join(", ")}, reply goes to ${p.threadId}]`);
}
line();

line("Already covered, never filed:");
for (const d of digest.alreadyCovered) {
  line(`  ${d.messageId} repeats ${d.duplicateOf}`);
}
line();

line(`Ignored as chatter: ${digest.ignoredMessageIds.join(", ")}`);
line(`Tickets after the sweep: ${pipeline.tracker.tickets.length}, replies posted: ${pipeline.chat.replies.length}`);
line();

const chosen = digest.proposals[1]!;
const approver = approvers[0]!;
line(`${approver.name} (${approver.role}) approves ${chosen.id}: ${chosen.title}`);
const key = pipeline.approveAndFile(digest, chosen.id, approver.id);
line(`  Filed as ${key}`);
const reply = pipeline.chat.replies[0]!;
line(`  Reply posted in ${reply.threadId}: "${reply.text}"`);
line();

line("The AI tries to approve a proposal in its own name:");
try {
  pipeline.approveAndFile(digest, digest.proposals[0]!.id, "intake-assistant");
} catch (error) {
  line(`  Refused: ${(error as Error).message}`);
}
line(`Tickets now: ${pipeline.tracker.tickets.length} (one filed by a person), replies: ${pipeline.chat.replies.length}`);
line();

line("Next week. The sweep now sees the ticket filed last week:");
const weekTwo = pipeline.runWeeklySweep(weekTwoMessages);
for (const d of weekTwo.alreadyCovered) line(`  ${d.messageId} repeats ${d.duplicateOf} (already covered, not proposed again)`);
for (const p of weekTwo.proposals) line(`  New proposal ${p.id}: ${p.title}`);
line(`Someone approves last week's ${chosen.id} again from the old digest:`);
try {
  pipeline.approveAndFile(digest, chosen.id, approvers[1]!.id);
} catch (error) {
  line(`  Refused: ${(error as Error).message}`);
}
line(`Tickets still: ${pipeline.tracker.tickets.length}, replies: ${pipeline.chat.replies.length}`);
