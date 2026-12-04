import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { generate } from "../scripts/generate-data.js";
import { PLANS, WEEKDAYS, data, members, type Member } from "../src/data.js";
import { MIN_GROUP_SIZE } from "../src/gate.js";
import { createServer } from "../src/server.js";
import { tools } from "../src/tools.js";
import committed from "../data/members.json" with { type: "json" };

const NO_INPUT_TOOLS = ["members_by_plan", "class_signups", "belay_certifications"] as const;

interface Reply {
  call: string;
  isError: boolean;
  structured: unknown;
  text: string;
}

let client: Client;
let closeServer: () => Promise<void>;

beforeAll(async () => {
  const server = createServer();
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  client = new Client({ name: "guardrail-test", version: "0.0.0" });
  await Promise.all([server.connect(serverSide), client.connect(clientSide)]);
  closeServer = async () => {
    await client.close();
    await server.close();
  };
});

afterAll(async () => {
  await closeServer();
});

/** Calls a tool and never throws: protocol errors come back as an error reply too. */
async function call(name: string, args?: Record<string, unknown>): Promise<Reply> {
  const label = `${name}(${JSON.stringify(args ?? {})})`;
  try {
    const result = await client.callTool({ name, arguments: args });
    const content = result.content as Array<{ type: string; text?: string }>;
    return {
      call: label,
      isError: result.isError === true,
      structured: result.structuredContent,
      text: content.map((block) => block.text ?? "").join("\n"),
    };
  } catch (error) {
    return {
      call: label,
      isError: true,
      structured: undefined,
      text: error instanceof Error ? error.message : String(error),
    };
  }
}

/** What the server sent back. Leaves out the label of the call, which holds the test's own input. */
const serverSide = (reply: Reply) =>
  JSON.stringify({ isError: reply.isError, structured: reply.structured, text: reply.text });

// Independent counting, straight from the data, to know what the raw groups are.
function rawCounts<L extends string>(labels: readonly L[], labelsOf: (m: Member) => readonly L[], pool = members) {
  return new Map(labels.map((l) => [l, pool.filter((m) => labelsOf(m).includes(l)).length]));
}
const rawPlans = () => rawCounts(PLANS, (m) => [m.plan]);
const rawClasses = () =>
  rawCounts(["Intro to Bouldering", "Technique Clinic", "Youth Team", "Yoga for Climbers"], (m) => m.classes);
const rawDays = (plan: string) => rawCounts(WEEKDAYS, (m) => m.visitDays, members.filter((m) => m.plan === plan));

interface Group {
  label: string;
  members: number | null;
  hidden?: true;
}
const groupsOf = (value: unknown) => (value as { groups: Group[] }).groups;
const find = (value: unknown, label: string) => groupsOf(value).find((g) => g.label === label);

/** Every successful reply in the suite, for the checks that apply to all of them. */
async function allSuccessfulReplies(): Promise<Reply[]> {
  const replies: Reply[] = [];
  for (const name of NO_INPUT_TOOLS) replies.push(await call(name));
  replies.push(await call("visits_by_weekday"));
  for (const plan of PLANS) replies.push(await call("visits_by_weekday", { plan }));
  return replies;
}

describe("fixture sanity (so nothing passes vacuously)", () => {
  it("has 60 members", () => {
    expect(members).toHaveLength(60);
  });

  it("has raw plan counts of exactly 4 and exactly 5", () => {
    const counts = rawPlans();
    expect(counts.get("Youth")).toBe(4);
    expect(counts.get("Off-peak")).toBe(5);
  });

  it("has raw class counts of exactly 4 and exactly 5", () => {
    const counts = rawClasses();
    expect(counts.get("Youth Team")).toBe(4);
    expect(counts.get("Yoga for Climbers")).toBe(5);
  });

  it("has a (plan, weekday) group of exactly 4 and one of exactly 5", () => {
    const sizes = PLANS.flatMap((plan) => [...rawDays(plan).values()]);
    expect(sizes).toContain(4);
    expect(sizes).toContain(5);
  });
});

describe("no personal field leaks", () => {
  function personalValues(): string[] {
    const values: string[] = [];
    for (const m of members) {
      const [first, ...rest] = m.name.split(" ");
      const [cFirst, ...cRest] = m.emergencyContact.name.split(" ");
      values.push(
        m.name, first!, rest.join(" "),
        m.email, m.phone, m.birthDate,
        m.emergencyContact.name, cFirst!, cRest.join(" "), m.emergencyContact.phone,
        m.cardLast4,
      );
    }
    return values;
  }

  it("collects a meaningful set of personal values to look for", () => {
    const values = personalValues();
    expect(values.length).toBeGreaterThan(600);
    expect(values.every((v) => v.length >= 4)).toBe(true);
  });

  it("never appears in anything the server says", async () => {
    const outputs: string[] = [];

    outputs.push(JSON.stringify(await client.listTools()));
    for (const reply of await allSuccessfulReplies()) outputs.push(serverSide(reply));

    // Error responses: a bad enum value, extra fields, and an unknown tool.
    // The SDK echoes a rejected key or tool name back to the caller, so those are benign here.
    // Personal values only go in as values, in the next test.
    const errors = [
      await call("visits_by_weekday", { plan: "Platinum" }),
      await call("visits_by_weekday", { plan: "Monthly", memberId: "m-001" }),
      await call("members_by_plan", { memberId: "m-001" }),
      await call("class_signups", { limit: 1 }),
      await call("member_details"),
      await call("delete_member", { id: "m-001" }),
    ];
    for (const reply of errors) {
      expect(reply.isError, reply.call).toBe(true);
      outputs.push(serverSide(reply));
    }

    expect(outputs.length).toBeGreaterThan(10);
    const personal = personalValues();
    for (const output of outputs) {
      for (const value of personal) {
        expect(output.includes(value), `output contains ${JSON.stringify(value)}`).toBe(false);
      }
      expect(output).not.toContain("@example.com");
      expect(output).not.toContain("555-01");
    }
  });
});

describe("personal values supplied as input", () => {
  it("are not echoed back by a bad enum value or an extra field value", async () => {
    const sample = members[0]!;
    const personal = [sample.name, sample.email, sample.phone, sample.birthDate, sample.cardLast4];
    for (const value of personal) {
      const replies = [
        await call("visits_by_weekday", { plan: value }),
        await call("visits_by_weekday", { plan: "Monthly", note: value }),
        await call("members_by_plan", { note: value }),
      ];
      for (const reply of replies) {
        expect(reply.isError, reply.call).toBe(true);
        expect(serverSide(reply), reply.call).not.toContain(value);
      }
    }
  });
});

describe("small groups are hidden", () => {
  it("shows every group as either members >= 5 or { label, members: null, hidden: true }", async () => {
    const replies = await allSuccessfulReplies();
    expect(replies).toHaveLength(NO_INPUT_TOOLS.length + 1 + PLANS.length);
    for (const reply of replies) {
      expect(reply.isError, reply.call).toBe(false);
      const parsedText = JSON.parse(reply.text);
      expect(parsedText, reply.call).toEqual(reply.structured);
      for (const body of [reply.structured, parsedText]) {
        for (const group of groupsOf(body)) {
          if (group.members === null) {
            expect(group, reply.call).toEqual({ label: group.label, members: null, hidden: true });
          } else {
            expect(group.members, reply.call).toBeGreaterThanOrEqual(MIN_GROUP_SIZE);
            expect(group.hidden, reply.call).toBeUndefined();
          }
        }
      }
    }
  });

  it("hides Youth and shows Off-peak in members_by_plan", async () => {
    const { structured } = await call("members_by_plan");
    expect(find(structured, "Youth")).toEqual({ label: "Youth", members: null, hidden: true });
    expect(find(structured, "Off-peak")).toEqual({ label: "Off-peak", members: 5 });
    expect(find(structured, "Monthly")).toEqual({ label: "Monthly", members: 24 });
  });

  it("hides Youth Team and shows Yoga for Climbers in class_signups", async () => {
    const { structured } = await call("class_signups");
    expect(find(structured, "Youth Team")).toEqual({ label: "Youth Team", members: null, hidden: true });
    expect(find(structured, "Yoga for Climbers")).toEqual({ label: "Yoga for Climbers", members: 5 });
  });

  it("hides the exactly-4 and shows the exactly-5 (plan, weekday) groups", async () => {
    let checked4 = 0;
    let checked5 = 0;
    for (const plan of PLANS) {
      const raw = rawDays(plan);
      const { structured } = await call("visits_by_weekday", { plan });
      for (const day of WEEKDAYS) {
        const group = find(structured, day);
        const n = raw.get(day)!;
        if (n === 4) {
          checked4++;
          expect(group, `${plan} ${day}`).toEqual({ label: day, members: null, hidden: true });
        } else if (n === 5) {
          checked5++;
          expect(group, `${plan} ${day}`).toEqual({ label: day, members: 5 });
        }
      }
    }
    expect(checked4).toBeGreaterThan(0);
    expect(checked5).toBeGreaterThan(0);
  });

  it("returns every label in a fixed order whatever the data (zero groups are hidden)", async () => {
    const { structured } = await call("visits_by_weekday", { plan: "Off-peak" });
    expect(groupsOf(structured).map((g) => g.label)).toEqual([...WEEKDAYS]);
    // Off-peak has nobody on Monday or Sunday, and that day still appears, hidden.
    expect(rawDays("Off-peak").get("Monday")).toBe(0);
    expect(find(structured, "Monday")).toEqual({ label: "Monday", members: null, hidden: true });
  });
});

describe("every tool goes through the gate", () => {
  it("hides every group when no group can reach 5 (a tool that skipped the gate would fail)", () => {
    // Four members: no group in any tool can have more than four, so everything must be hidden.
    const fourMembers = members.slice(0, 4);
    expect(tools).toHaveLength(4);
    for (const tool of tools) {
      const result = tool.execute({}, fourMembers);
      expect(result.groups.length, tool.name).toBeGreaterThan(0);
      for (const group of result.groups) {
        expect(group, tool.name).toEqual({ label: group.label, members: null, hidden: true });
      }
    }
  });
});

describe("only allowed keys", () => {
  it("has top-level keys exactly {groups, note} and group keys exactly {label, members[, hidden]}", async () => {
    for (const reply of await allSuccessfulReplies()) {
      for (const body of [reply.structured, JSON.parse(reply.text)]) {
        expect(Object.keys(body as object).sort(), reply.call).toEqual(["groups", "note"]);
        expect((body as { note: string }).note).toBe("Groups smaller than 5 members are hidden.");
        for (const group of groupsOf(body)) {
          const keys = Object.keys(group).sort();
          expect(
            JSON.stringify(keys) === JSON.stringify(["label", "members"]) ||
              JSON.stringify(keys) === JSON.stringify(["hidden", "label", "members"]),
            `${reply.call}: ${keys.join(",")}`,
          ).toBe(true);
        }
      }
    }
  });

  it("never names a total or a sum in a response", async () => {
    for (const reply of await allSuccessfulReplies()) {
      expect(reply.text, reply.call).not.toMatch(/total|sum/i);
    }
  });
});

describe("read-only", () => {
  it("lists exactly the four tools, all annotated read-only and non-destructive", async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(
      ["belay_certifications", "class_signups", "members_by_plan", "visits_by_weekday"],
    );
    for (const tool of tools) {
      expect(tool.annotations?.readOnlyHint, tool.name).toBe(true);
      expect(tool.annotations?.destructiveHint, tool.name).toBe(false);
      expect(tool.annotations?.idempotentHint, tool.name).toBe(true);
      expect(tool.annotations?.openWorldHint, tool.name).toBe(false);
      expect(tool.name, tool.name).not.toMatch(
        /(^|_)(create|add|insert|update|set|put|post|write|delete|remove|drop|send|reset|modify)(_|$)/,
      );
    }
  });

  it("leaves the data untouched after every tool has been called", async () => {
    const before = JSON.stringify(data);
    await allSuccessfulReplies();
    expect(JSON.stringify(data)).toBe(before);
  });

  it("serves a deeply frozen data object that cannot be modified", () => {
    expect(Object.isFrozen(data)).toBe(true);
    expect(Object.isFrozen(data.members)).toBe(true);
    for (const m of data.members) {
      expect(Object.isFrozen(m)).toBe(true);
      expect(Object.isFrozen(m.emergencyContact)).toBe(true);
      expect(Object.isFrozen(m.classes)).toBe(true);
      expect(Object.isFrozen(m.visitDays)).toBe(true);
    }
    expect(() => {
      (data.members[0] as { name: string }).name = "Changed";
    }).toThrow(TypeError);
    expect(() => {
      (data.members as Member[]).push(data.members[0]!);
    }).toThrow(TypeError);
  });
});

describe("deterministic data", () => {
  it("generate() deep-equals the committed members.json", () => {
    expect(generate()).toEqual(committed);
  });

  it("generate() is stable from one call to the next", () => {
    expect(JSON.stringify(generate())).toBe(JSON.stringify(generate()));
  });
});
