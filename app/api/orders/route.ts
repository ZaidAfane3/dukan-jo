import { answer } from "@/server/auth";
import { db } from "@/server/db";
import { allStoreOrders, findStoreOrders, listStoreOrders, onlineRev, storeArchive, storeOrderByNumber, storeOrderCounts, type OrderView } from "@/server/storeOrders";
import { merchantRoute } from "@/server/tickets";
import { orderFactsFor } from "@/server/reportData";
import { ALL_ORDERS_PAGE } from "@/components/orderCut";

export const dynamic = "force-dynamic";

/* The orders customers placed on the signed-in merchant's public store (server/storeOrders.ts), newest first, with the
   customer's details: only the shop's own owner ever gets them. The Orders page shows them with the orders kept in his
   browser, a page at a time:
     GET /api/orders                the newest page: { orders, next, total, rev }
     GET /api/orders?before=<id>    the page of orders older than that one (its id from "next"), until "next" is null
     GET /api/orders?all=1          the orders for the home page's and Reports' numbers, newest first, ALL_PAGE at a time,
                                    each with its history's dates (`facts`), and those of the orders kept in his browser:
                                    { orders, handFacts, next }; with &before=<id> (its "next") the page older than that
                                    one, until "next" is null (components/useStoreOrders.ts reads every page)
     GET /api/orders?hand=1         only the facts of the orders kept in his browser, by their number: { handFacts } (the
                                    Orders page: one ever a sale can't be deleted, components/orderDeleteRule.ts everSale)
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
/* the orders one ?all=1 page gives (components/orderCut.ts ALL_ORDERS_PAGE, shared with the browser's page count); the
   browser asks for the next page until there is none */
const ALL_PAGE = ALL_ORDERS_PAGE;

export const GET = merchantRoute(async (req, me) => {
  const sp = req.nextUrl.searchParams;
  const number = sp.get("number");
  if (number !== null) {
    const one = await storeOrderByNumber(me.id, number);
    return answer({ result: "ok", orders: one ? [one] : [] });
  }
  if (sp.get("hand") === "1") {
    /* the facts of his own orders alone (no store order is read), from their status history */
    const facts = await orderFactsFor(await db(), me.id, []);
    return answer({ result: "ok", handFacts: Object.fromEntries(facts.hand) });
  }
  const v = sp.get("view");
  const view: OrderView = v === "board" || v === "archive" ? v : "all";
  const q = sp.get("q");
  const status = sp.get("status");
  if (q !== null || status !== null) return answer({ result: "ok", ...(await findStoreOrders(me.id, q ?? "", status, sp.get("before"), undefined, view)) });
  if (sp.get("all") === "1") {
    /* the store orders a page at a time (the home page and Reports count them all, components/useStoreOrders.ts reads
       every page: never a silent cut, R26), with each order's dates from its status history, and the same for the orders
       he keeps himself (`handFacts`, by their number, with the first page: components/useStoreOrders.ts puts them on his
       browser's orders) */
    const before = sp.get("before");
    const all = await allStoreOrders(me.id, ALL_PAGE, undefined, before);
    return answer({ result: "ok", orders: all.orders, ...(before ? {} : { handFacts: all.hand }), next: all.next });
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
