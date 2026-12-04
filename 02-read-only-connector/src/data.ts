import raw from "../data/members.json" with { type: "json" };

export const PLANS = ["Monthly", "Annual", "Punch card", "Off-peak", "Youth"] as const;
export const CERTS = ["None", "Top-rope", "Lead"] as const;
export const CLASS_NAMES = [
  "Intro to Bouldering",
  "Technique Clinic",
  "Youth Team",
  "Yoga for Climbers",
] as const;
export const WEEKDAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

export type Plan = (typeof PLANS)[number];
export type Cert = (typeof CERTS)[number];
export type ClassName = (typeof CLASS_NAMES)[number];
export type Weekday = (typeof WEEKDAYS)[number];

export interface Member {
  id: string;
  // Personal fields: these must never leave the server.
  name: string;
  email: string;
  phone: string;
  birthDate: string;
  emergencyContact: { name: string; phone: string };
  cardLast4: string;
  // Non-personal fields: only these are ever counted.
  plan: Plan;
  belayCert: Cert;
  classes: ClassName[];
  visitDays: Weekday[];
}

export interface Dataset {
  gym: string;
  members: Member[];
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}

// Loaded once at startup and frozen: nothing in the server can modify it.
export const data: Readonly<Dataset> = deepFreeze(raw as unknown as Dataset);
export const members: readonly Member[] = data.members;
