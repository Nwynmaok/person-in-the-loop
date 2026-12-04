import docsJson from "../data/docs.json" with { type: "json" };
import codemapJson from "../data/codemap.json" with { type: "json" };
import releaseJson from "../data/release.json" with { type: "json" };
import peopleJson from "../data/people.json" with { type: "json" };
import type { Codemap, Doc, Release } from "./types.js";

export interface Person {
  name: string;
  role: string;
}

export const docs: Doc[] = docsJson;
export const codemap: Codemap = codemapJson;
export const release: Release = releaseJson;
/** The only people who may approve or merge a docs pull request. */
export const reviewers: Person[] = peopleJson;
