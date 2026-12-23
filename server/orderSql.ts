/* What counts as an order and a sale of the store's page, inside a query: the merchant's own rules
   (components/storeNumbers.ts isTestOrder, saleState, saleEntries) in SQL, for Diwan's figures, the Wallet, the plans'
   limits and the next order's code. The one place a query says it (sharedRules.test.ts); diwanSales.pg.test.ts holds the
   two against each other, to the fils, on random orders. */

/** The orders customers placed on the store's page (store_orders) of the shop `s`, as a LATERAL subquery: counted the
    way the merchant's Home counts them (components/storeNumbers.ts). Every one is a store order, so one paid by card or
    CliQ is a test order (no payment is taken online yet: isTestOrder) and is not counted, until the merchant marks its
    payment received (payment_status 'paid'): then it is an order, and a sale while not cancelled or refunded; a cash one
    is an order whatever its status, and a sale once delivered (saleState), less what was given back of it through its
    returns; one whose every piece came back keeps the rest (KEPT_SQL). n: its orders; test: the test orders left
    out; sales: what the sales brought in. Only counts and a total leave the database, never the orders. */
export const REAL_STORE_ORDER = (o = "o") => `(${o}.payment_method NOT IN ('card', 'cliq') OR ${o}.payment_status = 'paid')`;
/** Whether a store order `o` with this status and payment is a sale (saleState): cash once delivered, card or CliQ once its
    payment was marked received and while it is not cancelled or refunded ('': not made yet) */
const SOLD_SQL = (status = "o.status", payment = "o.payment_status") =>
  `COALESCE(CASE WHEN o.payment_method IN ('card', 'cliq') THEN ${payment} = 'paid' AND ${status} NOT IN ('', 'cancelled', 'refunded') ELSE ${status} = 'delivered' END, false)`;
/** What was given back of a store order through its returns (order_refunds rows that name their lines) */
export const PART_BACK_SQL = (o = "o") => `COALESCE((SELECT sum(r.amount) FROM order_refunds r WHERE r.store_order_id = ${o}.id AND r.lines IS NOT NULL AND r.undone_at IS NULL), 0)`;
/** Every piece of a store order came back through returns */
const ALL_BACK_SQL = (more = "") => `EXISTS (SELECT 1 FROM order_returns q WHERE q.account_id = o.account_id AND q.source = 'store' AND q.order_no = o.number AND q.full_return AND q.status = 'refunded' ${more})`;
/** What the merchant keeps of a store order (keptOf, in SQL) */
const KEPT_SQL = `(CASE WHEN ${SOLD_SQL()} OR ${ALL_BACK_SQL()} THEN GREATEST(o.total - ${PART_BACK_SQL()}, 0) ELSE 0 END)`;
export const STORE_ORDERS_SQL = (s = "s") => `(SELECT count(*) FILTER (WHERE ${REAL_STORE_ORDER()})::int AS n,
         count(*) FILTER (WHERE NOT ${REAL_STORE_ORDER()})::int AS test,
         COALESCE(sum(${KEPT_SQL}), 0) AS sales
    FROM store_orders o WHERE o.account_id = ${s}.account_id)`;

/* a field's value: what its last change before the moment made it, else what its first change found, else what it is now */
const WAS_SQL = (field: string, before: string, now: string) => `COALESCE(
           (SELECT x.to_value FROM order_status_history x WHERE x.store_order_id = o.id AND x.field = ${field} AND ${before} ORDER BY x.id DESC LIMIT 1),
           (SELECT COALESCE(x.from_value, '') FROM order_status_history x WHERE x.store_order_id = o.id AND x.field = ${field} ORDER BY x.id LIMIT 1), ${now})`;
/** The store page's sales of every store as they happened since the moment `from` (an SQL expression): rows of `at` and
    `amount`, on the days the merchant's own figures use (storeNumbers.ts saleEntries, backEntries; orderHistory.ts
    factsOf). An order comes in on the day it became a sale and stays there; each later move out of a sale (a refund, a
    cancel, a move back) takes off what is left of it on its own day, a move back in puts it back, and a return takes off
    what it gave back on the day it was given. One whose every piece came back has nothing left to take off: the rest
    stays. All of an order's rows together come to KEPT_SQL. Three parts, each read from an index on its own time:
    1. the changes kept in order_status_history, with what the order's other field (its payment or its status) was then;
    2. orders already a sale before their history began (or with none): on the day they were placed;
    3. the returns, while the order was a sale.
    OFFSET 0: each look back into the history runs once a row, not once for every place its answer is used. */
export const SALE_MOVES_SQL = (from: string) => `(
      SELECT h.changed_at AS at,
             (CASE WHEN m.after THEN 1 ELSE -1 END) * GREATEST(o.total - COALESCE((SELECT sum(r.amount) FROM order_refunds r
                WHERE r.store_order_id = o.id AND r.lines IS NOT NULL AND r.undone_at IS NULL AND r.refunded_at <= h.changed_at), 0), 0) AS amount
        FROM order_status_history h JOIN store_orders o ON o.id = h.store_order_id
        CROSS JOIN LATERAL (SELECT CASE WHEN o.payment_method NOT IN ('card', 'cliq') THEN ''
               WHEN h.field = 'status' THEN ${WAS_SQL("'payment'", "x.id < h.id", "o.payment_status")}
               ELSE ${WAS_SQL("'status'", "x.id < h.id", "o.status")} END AS v OFFSET 0) other
        CROSS JOIN LATERAL (SELECT CASE WHEN h.field = 'status' THEN ${SOLD_SQL("h.from_value", "other.v")} ELSE ${SOLD_SQL("other.v", "h.from_value")} END AS before,
                                   CASE WHEN h.field = 'status' THEN ${SOLD_SQL("h.to_value", "other.v")} ELSE ${SOLD_SQL("other.v", "h.to_value")} END AS after OFFSET 0) m
       WHERE h.changed_at >= ${from} AND h.source = 'store' AND m.before <> m.after
         /* only the changes that can make or end a sale are looked at closer (an order is made unpaid) */
         AND CASE WHEN o.payment_method NOT IN ('card', 'cliq') THEN h.field = 'status' AND 'delivered' IN (h.to_value, h.from_value)
                  ELSE h.field = 'payment' OR h.from_value IN ('cancelled', 'refunded') OR (h.from_value IS NOT NULL AND h.to_value IN ('cancelled', 'refunded')) END
         AND NOT (h.field = 'status' AND h.to_value = 'refunded' AND ${ALL_BACK_SQL("AND q.refunded_at <= h.changed_at")})
      UNION ALL
      SELECT o.created_at, o.total FROM (SELECT o.id, o.created_at, o.total, o.status, o.payment_method, o.payment_status FROM store_orders o WHERE o.created_at >= ${from}
           AND NOT EXISTS (SELECT 1 FROM order_status_history x WHERE x.store_order_id = o.id AND x.field = 'status' AND x.from_value IS NULL) OFFSET 0) o
       WHERE ${SOLD_SQL(WAS_SQL("'status'", "false", "o.status"), WAS_SQL("'payment'", "false", "o.payment_status"))}
      UNION ALL
      SELECT r.refunded_at, -r.amount FROM order_refunds r JOIN store_orders o ON o.id = r.store_order_id
       WHERE r.refunded_at >= ${from} AND r.lines IS NOT NULL AND r.undone_at IS NULL
         AND ${SOLD_SQL(WAS_SQL("'status'", "x.changed_at < r.refunded_at", "o.status"), WAS_SQL("'payment'", "x.changed_at < r.refunded_at", "o.payment_status"))})`;
