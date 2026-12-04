// Deterministic generator for data/members.json. Every name, date and number
// here is invented. Group sizes are fixed by quota, not left to the seed.
import { writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Cert, ClassName, Member, Plan, Weekday } from "../src/data.js";

const SEED = 20240611;
const GYM = "Ridgeline Bouldering (invented)";

const PLAN_QUOTA: Record<Plan, number> = {
  Monthly: 24,
  Annual: 18,
  "Punch card": 9,
  "Off-peak": 5,
  Youth: 4,
};
// Youth Team is filled from the Youth plan only, so it is not in this table.
const ADULT_CLASS_QUOTA: Array<[ClassName, number]> = [
  ["Intro to Bouldering", 14],
  ["Technique Clinic", 9],
  ["Yoga for Climbers", 5],
];
// Youth members are all uncertified, so the adult quota for None is 30 - 4.
const ADULT_CERT_QUOTA: Record<Cert, number> = { None: 26, "Top-rope": 22, Lead: 8 };

const CLASS_ORDER: readonly ClassName[] = [
  "Intro to Bouldering",
  "Technique Clinic",
  "Youth Team",
  "Yoga for Climbers",
];
const WEEKDAY_ORDER: readonly Weekday[] = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

const MEMBER_FIRST_NAMES = [
  "Arlo", "Brienne", "Cosmo", "Delphine", "Eero", "Fenna", "Galen", "Hollis",
  "Isolde", "Jarek", "Kestrel", "Linnea", "Marek", "Nadine", "Orsolya", "Pascal",
  "Quinlan", "Rhiannon", "Soren", "Tamsin", "Ulrich", "Verena", "Wilder", "Xanthe",
  "Yosef", "Zora", "Anselm", "Beatrix", "Caspian", "Dorothea", "Emeric", "Fiora",
  "Gideon", "Henrike", "Ivor", "Junia", "Konrad", "Leontine", "Matteo", "Noemi",
];
const MEMBER_SURNAMES = [
  "Aldervane", "Brannock", "Corvelle", "Dunmarrow", "Embrey", "Fenwhistle", "Garrowick",
  "Ibsley", "Jorvick", "Kellimore", "Lunthorpe", "Marchetta", "Nordvik", "Ormsgill",
  "Pelletrow", "Quillane", "Rostwick", "Sandovar", "Thornquist", "Ulverton",
  "Vandrel", "Wexcombe", "Yarrowby", "Zellmar", "Ambrosch", "Bellwether", "Cadogan",
  "Drummond", "Eskridge", "Farnsby", "Gulbrandt", "Harrowgate", "Inverlee", "Jessamy",
  "Kirkwhaite", "Lorimund", "Moorcastle", "Nettlefold", "Oakhurst", "Penhallow",
];
const CONTACT_FIRST_NAMES = [
  "Alder", "Bryony", "Cedric", "Dagny", "Evander", "Faye", "Gareth", "Honora",
  "Ismene", "Joaquin", "Kiera", "Lazlo", "Maren", "Neville", "Odette", "Percival",
  "Rosalind", "Silas", "Thea", "Ulysse", "Valentin", "Winifred", "Yvette", "Zephyr",
  "Alaric", "Bettina", "Corin", "Dunstan", "Elspeth", "Fabian",
];
const CONTACT_SURNAMES = [
  "Ashgrove", "Bexmoor", "Cullenwray", "Dovecote", "Elmsworth", "Fairbourne", "Glenmorrow",
  "Hartlebury", "Ingleby", "Jarrowfield", "Kingsmead", "Larkhill", "Marlowdene",
  "Northcombe", "Oldacre", "Pickworth", "Quenby", "Ravenscar", "Stonebridge",
  "Thistlemoor", "Underhill", "Valeford", "Wrenfield", "Yewdale", "Zennor",
  "Applebrook", "Birchenall", "Calderbeck", "Dunsmore", "Everleigh",
];

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Rng = () => number;
const int = (rng: Rng, n: number): number => Math.floor(rng() * n);

function shuffled<T>(rng: Rng, items: readonly T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = int(rng, i + 1);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

function pad(n: number, width: number): string {
  return String(n).padStart(width, "0");
}

function repeated<T>(value: T, count: number): T[] {
  return Array.from({ length: count }, () => value);
}

/** Unique (first, last) pairs: the second pass over the first names shifts the surname by one. */
function fullNames(
  rng: Rng,
  firsts: readonly string[],
  lasts: readonly string[],
  count: number,
): Array<{ first: string; last: string }> {
  const f = shuffled(rng, firsts);
  const l = shuffled(rng, lasts);
  return Array.from({ length: count }, (_, i) => ({
    first: f[i % f.length]!,
    last: l[(i + Math.floor(i / f.length)) % l.length]!,
  }));
}

function phones(rng: Rng, count: number): string[] {
  return shuffled(rng, Array.from({ length: 100 }, (_, i) => i))
    .slice(0, count)
    .map((n) => `555-01${pad(n, 2)}`);
}

export function generate(): { gym: string; members: Member[] } {
  const rng = mulberry32(SEED);
  const total = Object.values(PLAN_QUOTA).reduce((a, b) => a + b, 0);

  // Plans, by quota.
  const plans = shuffled(
    rng,
    (Object.entries(PLAN_QUOTA) as Array<[Plan, number]>).flatMap(([plan, n]) => repeated(plan, n)),
  );
  const youth = plans.flatMap((p, i) => (p === "Youth" ? [i] : []));
  const adults = plans.flatMap((p, i) => (p !== "Youth" ? [i] : []));

  // Belay certification, by quota (youth are uncertified).
  const certs: Cert[] = new Array<Cert>(total).fill("None");
  const adultCerts = shuffled(
    rng,
    (Object.entries(ADULT_CERT_QUOTA) as Array<[Cert, number]>).flatMap(([c, n]) => repeated(c, n)),
  );
  adults.forEach((memberIndex, i) => {
    certs[memberIndex] = adultCerts[i]!;
  });

  // Classes, by quota. Adults take at most two; Youth Team is the youth plan only.
  const classes: ClassName[][] = Array.from({ length: total }, () => []);
  for (const memberIndex of youth) classes[memberIndex]!.push("Youth Team");
  for (const [className, quota] of ADULT_CLASS_QUOTA) {
    const eligible = shuffled(rng, adults.filter((i) => classes[i]!.length < 2));
    for (const memberIndex of eligible.slice(0, quota)) classes[memberIndex]!.push(className);
  }
  for (const list of classes) list.sort((a, b) => CLASS_ORDER.indexOf(a) - CLASS_ORDER.indexOf(b));

  // Visit days, seeded: one to three distinct weekdays each.
  const visitDays: Weekday[][] = Array.from({ length: total }, () => {
    const count = 1 + int(rng, 3);
    return shuffled(rng, WEEKDAY_ORDER)
      .slice(0, count)
      .sort((a, b) => WEEKDAY_ORDER.indexOf(a) - WEEKDAY_ORDER.indexOf(b));
  });

  // Personal fields, all invented.
  const names = fullNames(rng, MEMBER_FIRST_NAMES, MEMBER_SURNAMES, total);
  const contactNames = fullNames(rng, CONTACT_FIRST_NAMES, CONTACT_SURNAMES, total);
  const memberPhones = phones(rng, total);
  const contactPhones = phones(rng, total);
  const usedCards = new Set<string>();

  const members: Member[] = Array.from({ length: total }, (_, i) => {
    const isYouth = plans[i] === "Youth";
    const year = isYouth ? 2010 + int(rng, 5) : 1965 + int(rng, 41);
    const birthDate = `${year}-${pad(1 + int(rng, 12), 2)}-${pad(1 + int(rng, 28), 2)}`;

    let cardLast4: string;
    do {
      cardLast4 = pad(int(rng, 10000), 4);
    } while ((Number(cardLast4) >= 1900 && Number(cardLast4) <= 2099) || usedCards.has(cardLast4));
    usedCards.add(cardLast4);

    const { first, last } = names[i]!;
    return {
      id: `m-${pad(i + 1, 3)}`,
      name: `${first} ${last}`,
      email: `${first}.${last}@example.com`.toLowerCase(),
      phone: memberPhones[i]!,
      birthDate,
      emergencyContact: {
        name: `${contactNames[i]!.first} ${contactNames[i]!.last}`,
        phone: contactPhones[i]!,
      },
      cardLast4,
      plan: plans[i]!,
      belayCert: certs[i]!,
      classes: classes[i]!,
      visitDays: visitDays[i]!,
    };
  });

  assertBoundaryGroups(members);
  return { gym: GYM, members };
}

/** The filtered visits tool needs one (plan, weekday) group of exactly 4 and one of exactly 5. */
function assertBoundaryGroups(members: readonly Member[]): void {
  const sizes = new Map<string, number>();
  for (const m of members) {
    for (const day of m.visitDays) {
      const key = `${m.plan}|${day}`;
      sizes.set(key, (sizes.get(key) ?? 0) + 1);
    }
  }
  for (const wanted of [4, 5]) {
    if (![...sizes.values()].includes(wanted)) {
      throw new Error(`generator: no (plan, weekday) group of exactly ${wanted}; change SEED`);
    }
  }
}

export function serialize(dataset: { gym: string; members: Member[] }): string {
  return JSON.stringify(dataset, null, 2) + "\n";
}

const outputPath = resolve(dirname(fileURLToPath(import.meta.url)), "..", "data", "members.json");

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  writeFileSync(outputPath, serialize(generate()));
  console.log(`wrote ${outputPath}`);
}
