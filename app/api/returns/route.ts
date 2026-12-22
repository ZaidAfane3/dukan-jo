import { answer, currentAccount, readJson } from "@/server/auth";
import { askReturn, returnsOf, saveStoreReturns, storeReturns } from "@/server/returns";
import { merchantRoute } from "@/server/tickets";

export const dynamic = "force-dynamic";

/* The merchant's «طلبات الإرجاع» (server/returns.ts):
   GET: his requests, newest first, and his settings. `on` false: Bastah has the feature off (the page says so), and only
   the ones whose products are back are listed, to be finished.
   PUT { ask, days, except, digital }: his settings.
   POST { source, number, lines, reason, note }: he opens a return himself, from an order's panel; accepted at once. */

export const GET = merchantRoute(async (_req, me) => {
  const settings = await storeReturns(me.id);
  if (!settings.on) {
    const { list } = await returnsOf(me.id, undefined, undefined, "received");
    return answer({ result: "ok", settings, list, total: list.length });
  }
  return answer({ result: "ok", settings, ...(await returnsOf(me.id)) });
});

export const PUT = merchantRoute(async (req, me) => {
  if ((await currentAccount(req))?.suspended) return answer({ result: "suspended" }, 423);
  const r = await saveStoreReturns(me.id, await readJson(req, 60_000));
  return r === "ok" ? answer({ result: "ok", settings: await storeReturns(me.id) }) : answer({ result: r }, r === "off" ? 403 : 400);
});

export const POST = merchantRoute(async (req, me) => {
  if ((await currentAccount(req))?.suspended) return answer({ result: "suspended" }, 423);
  const body = await readJson(req, 40_000);
  const source = body?.source;
  if (!body || (source !== "store" && source !== "hand") || typeof body.number !== "number" || !Number.isSafeInteger(body.number)) return answer({ result: "invalid" }, 400);
  const r = await askReturn({ accountId: me.id, source, number: body.number }, body, "merchant");
  return answer(r, r.result === "ok" ? 200 : r.result === "invalid" ? 400 : r.result === "none" ? 404 : r.result === "off" ? 403 : 409);
});
