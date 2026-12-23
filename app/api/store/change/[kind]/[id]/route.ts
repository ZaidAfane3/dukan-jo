import type { NextRequest } from "next/server";
import { answer, currentAccount, guarded, otherAccount, readJsonOr, sameOrigin, signedOut, startRunning, tooManyFor, unreadable } from "@/server/auth";
import { onceByKey } from "@/server/onceKey";
import { changeStore } from "@/server/store/change";

export const dynamic = "force-dynamic";

/* The kinds here hold words, choices and pictures' addresses, never a picture */
const MAX_BODY = 256_000;
/* one account's changes running at the same time, at most: each holds one of the server's few database connections while
   it waits for the store's lock (app/api/store PUT, SAVES_AT_ONCE). A page sends one a kind at a time. */
const AT_ONCE = 4;

/** What the merchant did, one thing at a time: { do: [{ op: "set", kind, id, was, set }] } (components/store/apply.ts). All
    of it is done or none. Answers `rev` and the values as kept; not done: 409 "changed" with the values as they are now,
    409 "not-ready" (a store that can't sell yet does not open: `missing`, `why`), 409 "off" (Diwan switched it off).
    The address names what is changed, so a page's request key (components/sendChange.ts) stays that item's own. */
export const POST = guarded(async (req: NextRequest) => {
  if (!sameOrigin(req)) return answer({ result: "forbidden" }, 403);
  const a = await currentAccount(req);
  if (!a) return signedOut(req);
  if (otherAccount(req, a)) return answer({ result: "other-account" }, 409);
  if (a.suspended) return answer({ result: "suspended" }, 423);
  if (tooManyFor(`store-change:${a.id}`, 300, 10)) return answer({ result: "slow-down" }, 429);
  const [kind, id] = req.nextUrl.pathname.split("/").slice(-2);
  return onceByKey(`acct:${a.id}`, req, async (kept) => {
    const done = startRunning(`store-change:${a.id}`, AT_ONCE);
    if (!done) return answer({ result: "slow-down" }, 429);
    try {
      const read = await readJsonOr(req, MAX_BODY);
      if (!("body" in read)) return unreadable(read.why);
      const r = await changeStore(a, { kind, id }, read.body, kept);
      return "again" in r ? r.again : answer(r.body, r.status);
    } finally {
      done();
    }
  }, "set");
});
