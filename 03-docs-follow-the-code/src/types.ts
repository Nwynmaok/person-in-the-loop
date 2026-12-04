// Plain shared types. No behaviour lives here.

export interface Doc {
  slug: string;
  title: string;
  body: string;
}

/** Maps a source file path to the slug of the docs page that documents it. */
export type Codemap = Record<string, string>;

export interface Change {
  file: string;
  summary: string;
}

export interface Release {
  version: string;
  changes: Change[];
}

export interface Edit {
  slug: string;
  before: string;
  after: string;
  reason: string;
}

/** One pull request holding every proposed docs edit for a release. */
export interface PullRequest {
  id: string;
  title: string;
  edits: Edit[];
}

export interface CheckResult {
  name: string;
  passed: boolean;
  detail: string;
}

export interface CheckReport {
  results: CheckResult[];
  allPassed: boolean;
}
