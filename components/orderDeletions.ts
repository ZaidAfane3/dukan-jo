import { signedInAs } from "./demoSandbox";
import { merchantCall, onServer } from "./merchantApi";
import { cleanDeleteReason, deleteReasonOk } from "./orderDeleteRule";
import { cleanLine } from "./safe";
import type { OrderFacts } from "./orderFacts";
import { handFactsOf } from "./useStoreOrders";

/* the reason's rule lives in orderDeleteRule.ts, so the server can use it too */
export { DELETE_REASON, afterDeleteCheck, cleanDeleteReason, deleteReasonOk, everSale } from "./orderDeleteRule";

/* Deleting an order needs a reason. The reason is kept with the deletion so it reaches Bastah if anything goes wrong.

   FOR THE BACKEND: each deletion is one record { orderId, orderNo, reason, deletedAt, by }. Today the records are kept
   in this browser under "seen-orders-deleted", next to the orders ("seen-orders"), in the same per-account storage.
   On the server, deleting an order must require the same reason (checked with deleteReasonOk) and write this record
   in the same step, then send it to Bastah (docs/forms-and-uploads-notes.md).
   For a signed-in account the record is also sent to /api/order-deletions (the order number and the reason only; the
   server takes "by" from the session), where Bastah can see it on the shop's page in Diwan. */

export const DELETED_KEY = "seen-orders-deleted";
/* Older records are dropped first so the browser storage never fills up */
const LOG_MAX = 500;

export type OrderDeletion = { orderId: number; orderNo: string; reason: string; deletedAt: number; by: string };

function cleanDeletion(x: unknown): OrderDeletion | null {
  if (!x || typeof x !== "object") return null;
  const r = x as Record<string, unknown>;
  const orderId = Number(r.orderId);
  const deletedAt = Number(r.deletedAt);
  const reason = cleanDeleteReason(r.reason);
  if (!Number.isSafeInteger(orderId) || orderId <= 0 || !Number.isFinite(deletedAt) || deletedAt <= 0 || !deleteReasonOk(reason)) return null;
  return { orderId, orderNo: cleanLine(r.orderNo, 20) || `#${orderId}`, reason, deletedAt, by: cleanLine(r.by, 254) };
}

/** The deletions kept in this browser, oldest first. Broken or hand-changed records are left out. */
export function loadDeletions(): OrderDeletion[] {
  try {
    const list = JSON.parse(localStorage.getItem(DELETED_KEY) ?? "[]");
    return Array.isArray(list) ? list.map(cleanDeletion).filter((x): x is OrderDeletion => !!x) : [];
  } catch {
    return [];
  }
}

/** Keeps the record of a deleted order. Returns false when the reason is not good enough (nothing is saved). */
export function logDeletion(orderId: number, reason: string): boolean {
  const rec = cleanDeletion({ orderId, orderNo: `#${orderId}`, reason, deletedAt: Date.now(), by: signedInAs() ?? "" });
  if (!rec) return false;
  try {
    localStorage.setItem(DELETED_KEY, JSON.stringify([...loadDeletions(), rec].slice(-LOG_MAX)));
  } catch {
    /* storage unavailable: the order is still deleted */
  }
  if (onServer()) {
    inTurn(rec.orderId, () => sendDeletion(rec));
  }
  return true;
}

/* What is sent for one order goes one at a time (deleted, put back, deleted again): the last one is what Bastah keeps */
function inTurn(orderId: number, send: () => Promise<void>): void {
  const going = (sending.get(orderId) ?? Promise.resolve()).then(send);
  sending.set(orderId, going);
  void going.finally(() => {
    if (sending.get(orderId) === going) sending.delete(orderId);
  });
}

/* what is being sent right now, by order: an undo waits for its deletion to arrive before it takes it back */
const sending = new Map<number, Promise<void>>();
/* the sends waiting to be tried again, by order: an undo ends the wait at once (the send then sees it was undone) */
const waiting = new Map<number, Set<() => void>>();

/* Sends one deletion to Bastah. The server keeps one record per order, so sending it twice does no harm: when the
   server could not be reached, it is tried again a little later (twice at most). The tries all happen inside the one
   promise kept in `sending`, so an undo waits for every one of them: a try still on its way when Undo is clicked can
   never save the record after the undo took it back. */
async function sendDeletion(rec: OrderDeletion): Promise<void> {
  const who = signedInAs();
  for (let tries = 0; ; tries++) {
    /* undone meanwhile (unlogDeletion): nothing to send again */
    if (tries > 0 && !loadDeletions().some((d) => d.orderId === rec.orderId)) return;
    /* another account signed in meanwhile: its order with this number is not this one */
    if (signedInAs() !== who) return;
    const r = await merchantCall("/api/order-deletions", "POST", { orderId: rec.orderId, orderNo: rec.orderNo, reason: rec.reason });
    if (!((r === null || r.status >= 500) && tries < 2)) return;
    await pause(rec.orderId, 5_000 * (tries + 1));
  }
}

/* Waits ms before the next try, or less when the deletion is undone meanwhile (wakeSends) */
function pause(orderId: number, ms: number): Promise<void> {
  return new Promise((done) => {
    const list = waiting.get(orderId) ?? new Set<() => void>();
    waiting.set(orderId, list);
    const wake = () => {
      clearTimeout(timer);
      list.delete(wake);
      if (!list.size && waiting.get(orderId) === list) waiting.delete(orderId);
      done();
    };
    const timer = setTimeout(wake, ms);
    list.add(wake);
  });
}

const wakeSends = (orderId: number) => [...(waiting.get(orderId) ?? [])].forEach((wake) => wake());

/** Takes back the record of a deletion that was undone or put back from the archive, whenever it was made: from this
    browser, and from Bastah's side for a signed-in account. Without
    this an order that was put back would still be listed as deleted, with its reason, in Diwan. */
export function unlogDeletion(orderId: number): void {
  try {
    localStorage.setItem(DELETED_KEY, JSON.stringify(loadDeletions().filter((d) => d.orderId !== orderId)));
  } catch {
    /* storage unavailable: the server's record still goes */
  }
  /* a send waiting to be tried again stops now (it sees the record is gone from this browser) */
  wakeSends(orderId);
  /* after the deletion itself has arrived, with every try of it (else the server would take back nothing, then save
     the record) */
  if (onServer()) inTurn(orderId, () => takeBack(orderId));
}

/* Asks the server to take a deletion's record back; tried again a little later (twice at most) when the server could
   not be reached, unless the order was deleted again meanwhile (that record is a new one, and stays). */
async function takeBack(orderId: number, tries = 0, who = signedInAs()): Promise<void> {
  if (signedInAs() !== who) return;
  if (tries > 0 && loadDeletions().some((d) => d.orderId === orderId)) return;
  const r = await merchantCall(`/api/order-deletions?orderId=${orderId}`, "DELETE");
  if ((r === null || r.status >= 500) && tries < 2) setTimeout(() => void takeBack(orderId, tries + 1, who), 5_000 * (tries + 1));
}

/** The facts of the orders he keeps himself, read from their status history on the server (GET /api/orders?hand=1,
    server/reportData.ts orderFactsFor), by their number: whether one was ever a sale, which can't be deleted (R31,
    orderDeleteRule.ts everSale). null when they could not be read (offline, or refused). */
export async function handFactsNow(): Promise<Map<number, OrderFacts> | null> {
  const r = await merchantCall("/api/orders?hand=1", "GET");
  return r && r.status === 200 && r.data.result === "ok" ? handFactsOf(r.data.handFacts) : null;
}
