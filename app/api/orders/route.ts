import { answer } from "@/server/auth";
import { db } from "@/server/db";
import { allStoreOrders, findStoreOrders, listStoreOrders, onlineRev, storeArchive, storeOrderByNumber, storeOrderCounts, type OrderView } from "@/server/storeOrders";
import { merchantRoute } from "@/server/tickets";

export const dynamic = "force-dynamic";

/* The orders customers placed on the signed-in merchant's public store (server/storeOrders.ts), newest first, with the
   customer's details: only the shop's own owner ever gets them. The Orders page shows them with the orders kept in his
   browser, a page at a time:
     GET /api/orders                the newest page: { orders, next, total, rev }
     GET /api/orders?before=<id>    the page of orders older than that one (its id from "next"), until "next" is null
     GET /api/orders?all=1          every order at once, newest first (up to 10,000), each with its history's dates
                                    (`facts`), and those of the orders kept in his browser: { orders, handFacts }
                                    (the home page's and Reports' numbers)
     GET /api/orders?number=<n>     one order by its number (a link to an order not loaded yet): { orders: [it] or [] }
     GET /api/orders?q=<text>&status=<s>   the newest 100 that match a search and/or are in that status, among all of
                                    them (the page has not loaded every order): { orders, next, total }, `total` counting
                                    only those that match; with &before=<id> (its "next") the page of them older than that
                                    one, so "Load more" keeps the status and the search
   `total`: how many store orders the shop has; `counts`: how many in each status (newest page only); `rev`: the newest store order, so his browser can fetch the stock those
   orders took (components/serverSync.ts).
   &view=board or &view=archive (with any of the lists above but ?all=1 and ?number=): only the orders on the board, or
   only those in the archive (components/orderArchive.ts); `total` and `counts` count only those. The newest page also
   carries `archive`: the store's archive setting (Diwan's switch, the time he chose or Diwan's default), and with
   view=board `archived`: how many store orders are in the archive. Every order
   carries `archived` (when it went to the archive) when it is there. */
/* the most orders ?all=1 gives (100 pages of ORDERS_PAGE) */
const ALL_MAX = 10_000;

export const GET = merchantRoute(async (req, me) => {
  const sp = req.nextUrl.searchParams;
  const number = sp.get("number");
  if (number !== null) {
    const one = await storeOrderByNumber(me.id, number);
    return answer({ result: "ok", orders: one ? [one] : [] });
  }
  const v = sp.get("view");
  const view: OrderView = v === "board" || v === "archive" ? v : "all";
  const q = sp.get("q");
  const status = sp.get("status");
  if (q !== null || status !== null) return answer({ result: "ok", ...(await findStoreOrders(me.id, q ?? "", status, sp.get("before"), undefined, view)) });
  if (sp.get("all") === "1") {
    /* every store order at once (the home page and Reports count them all, components/useStoreOrders.ts), in one query.
       Past ALL_MAX the oldest are left out, as the browser did. */
    /* with each order's dates from its status history, and the same for the orders he keeps himself (`handFacts`, by
       their number: components/useStoreOrders.ts puts them on his browser's orders) */
    const all = await allStoreOrders(me.id, ALL_MAX);
    return answer({ result: "ok", orders: all.orders, handFacts: all.hand, next: null });
  }
  const before = sp.get("before");
  const page = await listStoreOrders(me.id, before, undefined, view);
  /* the board's newest page also says how many orders are in the archive, so a store whose orders are all archived
     still sees its Orders page (the archive's chip and its box) instead of "No orders yet" */
  const archived = !before && view === "board" ? Object.values(await storeOrderCounts(me.id, undefined, "archive")).reduce((s, n) => s + n, 0) : null;
  return answer({
    result: "ok",
    ...page,
    ...(before ? {} : { counts: await storeOrderCounts(me.id, undefined, view), archive: await storeArchive(me.id) }),
    ...(archived !== null ? { archived } : {}),
    rev: await onlineRev(await db(), me.id),
  });
});
