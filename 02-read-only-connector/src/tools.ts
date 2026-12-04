import { z } from "zod";
import {
  CERTS,
  CLASS_NAMES,
  PLANS,
  WEEKDAYS,
  members as allMembers,
  type Member,
} from "./data.js";
import { gate, type GatedResult, type GroupRow } from "./gate.js";

// Shape of every tool result. Strict, so an extra key would fail validation.
export const resultSchema = z.strictObject({
  groups: z.array(
    z.union([
      z.strictObject({ label: z.string(), members: z.number().int().nonnegative() }),
      z.strictObject({ label: z.string(), members: z.null(), hidden: z.literal(true) }),
    ]),
  ),
  note: z.string(),
});

export const READ_ONLY_ANNOTATIONS = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
} as const;

export interface ToolDefinition {
  name: string;
  title: string;
  description: string;
  inputSchema: z.ZodType;
  /** Validates the raw input, counts, and returns the gated result. */
  execute: (rawInput: unknown, source?: readonly Member[]) => GatedResult;
}

function defineTool<S extends z.ZodType>(def: {
  name: string;
  title: string;
  description: string;
  inputSchema: S;
  run: (input: z.output<S>, source: readonly Member[]) => GatedResult;
}): ToolDefinition {
  return {
    name: def.name,
    title: def.title,
    description: def.description,
    inputSchema: def.inputSchema,
    execute: (rawInput, source = allMembers) => def.run(def.inputSchema.parse(rawInput ?? {}), source),
  };
}

function countBy<L extends string>(
  labels: readonly L[],
  source: readonly Member[],
  labelsOf: (member: Member) => readonly L[],
): GroupRow[] {
  return labels.map((label) => ({
    label,
    members: source.filter((member) => labelsOf(member).includes(label)).length,
  }));
}

const noInput = z.strictObject({});

export const tools: readonly ToolDefinition[] = [
  defineTool({
    name: "members_by_plan",
    title: "Members by plan",
    description: "Number of members on each membership plan. Small groups are hidden.",
    inputSchema: noInput,
    run: (_input, source) => gate(PLANS, countBy(PLANS, source, (m) => [m.plan])),
  }),
  defineTool({
    name: "class_signups",
    title: "Class sign-ups",
    description: "Number of members signed up for each class. Small groups are hidden.",
    inputSchema: noInput,
    run: (_input, source) => gate(CLASS_NAMES, countBy(CLASS_NAMES, source, (m) => m.classes)),
  }),
  defineTool({
    name: "visits_by_weekday",
    title: "Visits by weekday",
    description:
      "Number of distinct members who visit on each weekday, optionally only members on one plan. Small groups are hidden.",
    inputSchema: z.strictObject({ plan: z.enum(PLANS).optional() }),
    run: ({ plan }, source) => {
      const pool = plan === undefined ? source : source.filter((m) => m.plan === plan);
      return gate(WEEKDAYS, countBy(WEEKDAYS, pool, (m) => m.visitDays));
    },
  }),
  defineTool({
    name: "belay_certifications",
    title: "Belay certifications",
    description: "Number of members at each belay certification level. Small groups are hidden.",
    inputSchema: noInput,
    run: (_input, source) => gate(CERTS, countBy(CERTS, source, (m) => [m.belayCert])),
  }),
];
