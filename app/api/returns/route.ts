import { answer, currentAccount, readJson } from "@/server/auth";
import { askReturn, returnsOf, saveStoreReturns, storeReturns } from "@/server/returns";
import { merchantRoute } from "@/server/tickets";
import { db } from "@/server/db";

export const dynamic = "force-dynamic";

/* The merchant's «طلبات الإرجاع» (server/returns.ts):
   GET: his requests, the open ones first and then the newest, a page at a time (?before=, the last page's `next`), and
   his settings. `on` false: Bastah has the feature off (the page says so), and only
   the ones whose products are back are listed, to be finished. ?only=settings: his settings alone (his preview's
   promises: components/storeReturnsNow.ts).
   PUT { ask, days, except, digital }: his settings.
   POST { source, number, lines, reason, note }: he opens a return himself, from an order's panel; accepted at once. */

export const GET = merchantRoute(async (req, me) => {
  const before = req.nextUrl.searchParams.get("before") ?? undefined;
  const settings = await storeReturns(me.id);
  if (req.nextUrl.searchParams.get("only") === "settings") return answer({ result: "ok", settings });
  return answer({ result: "ok", settings, ...(await returnsOf(me.id, undefined, undefined, settings.on ? undefined : "received", before)) });
});

export const PUT = merchantRoute(async (req, me) => {
  if ((await currentAccount(req))?.suspended) return answer({ result: "suspended" }, 423);
  const r = await saveStoreReturns(me.id, await readJson(req, 400_000));
  return r === "ok" ? answer({ result: "ok", settings: await storeReturns(me.id) }) : answer({ result: r }, r === "off" ? 403 : 400);
});

export const POST = merchantRoute(async (req, me) => {
  if ((await currentAccount(req))?.suspended) return answer({ result: "suspended" }, 423);
  const body = await readJson(req, 40_000);
  const source = body?.source;
  if (!body || (source !== "store" && source !== "hand") || typeof body.number !== "number" || !Number.isSafeInteger(body.number)) return answer({ result: "invalid" }, 400);
  const r = await askReturn({ accountId: me.id, source, number: body.number }, body, "merchant");
  return answer(r, r.result === "ok" ? 200 : r.result === "invalid" ? 400 : r.result === "none" ? 404 : r.result === "off" ? 403 : 409);
  /* refused or finished since: he opens another one now, never the old "ok" */
}, async (kept, me) => !!(await (await db()).query(`SELECT 1 FROM order_returns WHERE id = $1 AND account_id = $2 AND status IN ('accepted', 'received')`, [kept.id, me.id])).rows.length);
