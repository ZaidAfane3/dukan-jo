import { cleanRichBi } from "@/components/safeDesign";
import type { InfoPagesSwitches } from "@/components/diwan/platformSettings";
import type { InfoPage } from "@/components/InfoPages";
import { pagesRule } from "@/components/store/design";
import type { PoolClient } from "pg";
import { open } from "./crypto";
import { startingPages } from "./legalPages";
import { savedKeys, savedValue, type Reader } from "./store/values";

/* A save of the store's info pages ("seen-pages", app/api/store) as the server keeps it. The browser's copy is never
   trusted: each page's formatted text is cleaned again by the same rules the store reads it with
   (components/safeDesign.ts cleanRich: no HTML, only the blocks, marks and safe links the editor makes).

   What Diwan has switched off (platform setting info_pages) can't be added by a save: a page keeps the value it had on
   the server before this save, or none. It is not wiped from pages that already had it, so a part switched off for a
   while and on again finds every page as it was (meanwhile the store shows the pages without it:
   platformSettings.ts pagesForShow). The parts:
   - rich: the formatted text (a language whose plain text changed while it was off drops it, as it no longer matches)
   - auto: «استخدم السياسة التلقائية» on a policy
   - pol: a policy of his own («+ سياسة جديدة»)
   Only these fields (and "legal", one of the three policies) are looked at; everything else of the list is saved as it
   came (the store's readers check it). */

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const LEGAL = ["returns", "terms", "privacy"];

/** The pages as the server has them now, by id (only read when a part is switched off). Read in the save's own
    transaction and held (FOR UPDATE) until it ends, so a save of the pages running at the same time waits, and this one
    keeps what that one stored, never an older copy. */
async function storedPages(c: PoolClient, accountId: string | number): Promise<Map<number, Record<string, unknown>>> {
  const out = new Map<number, Record<string, unknown>>();
  /* a failed read is not swallowed: it would leave the save's transaction unusable */
  const saved = await savedValue(c, accountId, "seen-pages", "hold");
  try {
    const list = saved !== null ? JSON.parse(open(saved)) : [];
    if (Array.isArray(list)) for (const p of list) if (isObj(p) && typeof p.id === "number") out.set(p.id, p);
  } catch {
    /* unreadable: nothing switched off is kept from it */
  }
  return out;
}

/** The list to keep instead of the one sent, or null when the one sent is kept as it is (or is not a list). Run inside
    the save's transaction (c), as app/api/store PUT does. */
export async function enforcePagesSave(c: PoolClient, raw: string, sw: InfoPagesSwitches, accountId: string | number): Promise<string | null> {
  let list: unknown;
  try {
    list = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!Array.isArray(list)) return null;
  const before = !sw.rich || !sw.auto || !sw.ownPolicies ? await storedPages(c, accountId) : null;
  /* a switched-off field: what this page had on the server before, else nothing */
  const kept = (next: Record<string, unknown>, id: unknown, field: string) => {
    const was = typeof id === "number" ? before?.get(id) : undefined;
    if (was && field in was) next[field] = was[field];
    else delete next[field];
  };
  let changed = false;
  const out = list.map((p) => {
    if (!isObj(p)) return p;
    const next: Record<string, unknown> = { ...p };
    if (!sw.rich) {
      kept(next, p.id, "rich");
      /* a language whose text he changed meanwhile (as plain text) drops its old formatted copy, which no longer
         matches: on again, the store shows what he wrote */
      const was = typeof p.id === "number" ? before?.get(p.id) : undefined;
      if (isObj(next.rich) && was) {
        const r: Record<string, unknown> = { ...next.rich };
        const text = (x: Record<string, unknown> | undefined, l: string) => (isObj(x?.content) ? x.content[l] : undefined);
        for (const l of ["en", "ar"]) if (text(next, l) !== text(was, l)) delete r[l];
        next.rich = r;
      }
    }
    if ("rich" in next) {
      const rich = cleanRichBi(next.rich);
      if (rich === undefined) delete next.rich;
      else next.rich = rich;
    }
    if (!sw.auto) kept(next, p.id, "auto");
    if ("auto" in next && next.auto !== true) delete next.auto;
    if (!sw.ownPolicies) kept(next, p.id, "pol");
    if ("pol" in next && next.pol !== true) delete next.pol;
    if ("legal" in next && !(typeof next.legal === "string" && LEGAL.includes(next.legal))) delete next.legal;
    if (JSON.stringify(next) !== JSON.stringify(p)) changed = true;
    return next;
  });
  return changed ? JSON.stringify(out) : null;
}

/** The pages of a store that saved none of its own: a live one has the policies its customers see (server/legalPages.ts),
    one not live yet starts with none (components/InfoPages.tsx starterPages) */
export async function startPages(q: Reader, accountId: string): Promise<InfoPage[]> {
  if (!(await savedKeys(q, accountId, ["seen-storefront"])).size) return [];
  return pagesRule.read(JSON.parse(await startingPages(q as Parameters<typeof startingPages>[0], accountId))).list;
}
