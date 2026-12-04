import type { Doc } from "./types.js";

/** A small in-memory docs site. Only the publisher is meant to call writePage. */
export class DocsSite {
  readonly #pages = new Map<string, Doc>();

  constructor(docs: Doc[]) {
    for (const doc of docs) this.#pages.set(doc.slug, { ...doc });
  }

  has(slug: string): boolean {
    return this.#pages.has(slug);
  }

  getPage(slug: string): Doc | undefined {
    const page = this.#pages.get(slug);
    return page ? { ...page } : undefined;
  }

  /** Every page's body keyed by slug, as a copy. */
  snapshot(): Record<string, string> {
    const out: Record<string, string> = {};
    for (const [slug, page] of this.#pages) out[slug] = page.body;
    return out;
  }

  writePage(slug: string, body: string): void {
    const page = this.#pages.get(slug);
    if (!page) throw new Error(`No such page: ${slug}`);
    page.body = body;
  }
}
