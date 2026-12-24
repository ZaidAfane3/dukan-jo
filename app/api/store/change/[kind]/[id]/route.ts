import type { NextRequest } from "next/server";
import { isKind, isList } from "@/components/store/kinds";
import { answer, currentAccount, guarded, otherAccount, readJsonOr, sameOrigin, signedOut, startRunning, tooManyFor, unreadable } from "@/server/auth";
import { onceByKey } from "@/server/onceKey";
import { changeStore, finishChange } from "@/server/store/change";

export const dynamic = "force-dynamic";

/* What a change holds, at most: words, choices and pictures' addresses, never a picture */
const MAX_BODY = 256_000;
const MAX_LIST_BODY = 2_000_000;
/* Other limits of one address ("<kind>/<id>") or kind. `rate`: a name, how many, in how many minutes. */
const LIMITS: Readonly<Record<string, { body?: number; rate?: readonly [string, number, number] }>> = {
  /* a whole design, or two of them, with his page changes; his unsaved work is sent by itself while he designs */
  "design/main": { body: 8_000_000 },
  "draft/kept": { body: 8_000_000 },
  "draft/work": { body: 8_000_000, rate: ["store-work", 120, 10] },
  "themes/undo": { body: 8_000_000 },
  /* the review sends what he changed by itself while he goes through it */
  igDraft: { rate: ["store-ig-draft", 120, 10] },
  themes: { body: 1_500_000 },
  pages: { body: 1_500_000 },
};
/* one account's changes running at the same time, at most: each holds one of the server's few database connections while
   it waits for the store's lock (app/api/store PUT, SAVES_AT_ONCE). A page sends one a kind at a time. */
const AT_ONCE = 4;

const decoded = (s: string) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return "";
  }
};

/** What the merchant did: { do: [op, ...] }, 1 to 20 (components/store/ops.ts), the first about what the address names, so
    a page's request key (components/sendChange.ts) stays that item's own. All of it is done or none.
    Done: `rev`, `versions` of the kinds it named or wrote, `values` of those there is one of, `items` of the lists.
    Not done: 409 "changed" with what is there now, 409 "not-ready" (a store that can't sell yet does not open:
    `missing`, `why`), 409 "off" (Diwan switched it off), or a kind's own word (server/store/rules/). */
export const POST = guarded(async (req: NextRequest) => {
  if (!sameOrigin(req)) return answer({ result: "forbidden" }, 403);
  const a = await currentAccount(req);
  if (!a) return signedOut(req);
  if (otherAccount(req, a)) return answer({ result: "other-account" }, 409);
  if (a.suspended) return answer({ result: "suspended" }, 423);
  const [kind, id] = req.nextUrl.pathname.split("/").slice(-2).map(decoded);
  const own = [`${kind}/${id}`, kind].map((x) => (Object.hasOwn(LIMITS, x) ? LIMITS[x] : {}));
  /* one with a rate of its own uses up none of the others' */
  const [name, most, minutes] = own.find((x) => x.rate)?.rate ?? (["store-change", 300, 10] as const);
  if (tooManyFor(`${name}:${a.id}`, most, minutes)) return answer({ result: "slow-down" }, 429);
  return onceByKey(`acct:${a.id}`, req, async (kept) => {
    const done = startRunning(`store-change:${a.id}`, AT_ONCE);
    if (!done) return answer({ result: "slow-down" }, 429);
    try {
      const read = await readJsonOr(req, own.find((x) => x.body)?.body ?? (isKind(kind) && isList(kind) ? MAX_LIST_BODY : MAX_BODY));
      if (!("body" in read)) return unreadable(read.why);
      const r = await changeStore(a, { kind, id }, read.body, kept);
      if (!("again" in r)) return answer(r.body, r.status);
      await finishChange(a.id, await r.again.clone().text());
      return r.again;
    } finally {
      done();
    }
  }, (body) => finishChange(a.id, body));
});
