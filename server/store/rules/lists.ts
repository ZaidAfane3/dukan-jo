import { LIST_KEYS, listMarks, mergeList, VERSION_KEYS } from "@/components/listMerge";
import { valueVersion } from "@/server/storeVersion";
import { savedValue, savedValues } from "../values";
import { MAX_VALUE, tooBig, touchedKeys, type Client, type Entry, type Refusal, type Save } from "./context";

/* The versions of the lists and settings a page saves: a value changed on the server since the page's copy is never written
   over. (Goes away once pages send one change at a time.) */

/** the keys whose save may name the version it was made from */
export const VERSIONED = (k: string) => LIST_KEYS.has(k) || VERSION_KEYS.has(k);

/* the version each list's copy came from ("" when the browser had none on the server): a list changed since is not
   saved, and the answer gives it as it is now ("stale"), for the browser to merge with its own and send again. The
   other VERSION_KEYS (the setup, the pause, the invoice settings, ...) name one only when the browser sends a change
   it kept waiting from before (its outbox), the design on every save (serverSync.ts request): one another window or device saved since is not
   kept either, and the browser takes the server's copy (the designer says so and lets him choose). */
export function basesOf(sentBase: unknown): Record<string, string> {
  const base: Record<string, string> = {};
  if (sentBase && typeof sentBase === "object" && !Array.isArray(sentBase))
    for (const [k, v] of Object.entries(sentBase as Record<string, unknown>)) if (VERSIONED(k) && typeof v === "string" && v.length <= 64) base[k] = v;
  return base;
}

/* a list sent with no version by a page that names the ones it knows (serverSync.ts CLIENT_HEADER): that page never saw
   the server's, so it is merged with it below, item by item, never put over it. (A tab from before that header names
   no version at all, and saves whole as it always did.) */
export const unseenOf = (set: Entry[], base: Record<string, string>, namesVersions: boolean): Entry[] => (namesVersions ? set.filter(([k]) => LIST_KEYS.has(k) && !Object.hasOwn(base, k)) : []);

/** The keys this save names a version for */
export const askedOf = (s: Save): string[] => touchedKeys(s).filter((k) => Object.hasOwn(s.base, k));

/** Inside the transaction, under the save lock: what changed since the page's copy is not kept and goes back */
export async function staleRule({ a, set, remove, base, rewritten, stale }: Save, client: Client, asked: string[]): Promise<void> {
  const now = await savedValues(client, a.id, asked, "hold");
  for (const k of asked) {
    const cur = now.get(k) ?? null;
    const v = cur === null ? "" : valueVersion(cur);
    /* (removed, and none here any more: nothing to keep) */
    if (v !== base[k] && !(cur === null && remove.includes(k))) stale[k] = { value: cur, v };
  }
  /* the theme in use goes with the design it was put on with (My themes "Use this theme", or a theme tried in the
     designer and saved): a design not kept because another window or device saved one since keeps the themes sent
     with it from being kept too, so the store never says it uses a theme its design is not (QA EDGE-035). They come
     back "stale" with the server's copy, which the browser takes back, as for the design. */
  if (stale["seen-storefront"] && !stale["seen-themes"] && set.some(([k]) => k === "seen-themes")) {
    const cur = await savedValue(client, a.id, "seen-themes", "hold");
    stale["seen-themes"] = { value: cur, v: cur === null ? "" : valueVersion(cur) };
  }
  for (let i = set.length - 1; i >= 0; i--) if (Object.hasOwn(stale, set[i][0])) set.splice(i, 1);
  /* a list removed by a page that has not seen it as it is now stays, and goes back to that page */
  for (let i = remove.length - 1; i >= 0; i--) if (Object.hasOwn(stale, remove[i])) remove.splice(i, 1);
  for (const k of Object.keys(stale)) delete rewritten[k];
}

/** Inside the transaction, under the save lock: a list from a page that never saw the server's is merged with it */
export async function unseenRule({ a, unseen, rewritten }: Save, client: Client): Promise<Refusal | null> {
  const now = await savedValues(client, a.id, unseen.map(([k]) => k), "hold");
  for (const entry of unseen) {
    const cur = now.get(entry[0]);
    if (cur === undefined || cur === entry[1] || listMarks(cur) === null) continue;
    /* one that can't be merged leaves the server's as it is */
    const both = mergeList(entry[0], { m: {} }, entry[1], cur) ?? cur;
    if (both.length > MAX_VALUE) return tooBig(entry[0]);
    entry[1] = both;
    rewritten[entry[0]] = both;
  }
  return null;
}
