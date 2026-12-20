import { cleanLines, visibleLength } from "./safe";
import { saleDate, type WithFacts } from "./orderFacts";
import type { Order } from "./records";
import { saleEntries } from "./storeNumbers";

/* The rule for the reason given when an order is deleted, shared by the delete dialog (Orders.tsx, through
   orderDeletions.ts) and the server (app/api/order-deletions). No React and no browser here, so the server can import it. */

/** The reason must say something: at least `min` visible characters, at most `max` characters. */
export const DELETE_REASON = { min: 5, max: 500 };

/** The reason as it is saved: cleaned, line breaks kept, invisible characters removed, cut to the maximum. */
export const cleanDeleteReason = (s: unknown): string => cleanLines(s, DELETE_REASON.max);

/** True when the reason can be saved: enough visible characters once cleaned. */
export const deleteReasonOk = (s: unknown): boolean => visibleLength(cleanDeleteReason(s)) >= DELETE_REASON.min;

/** An order he keeps himself that was ever a sale (R31): its history says it became one (orderFacts.ts saleDate), or it
    has any move in or out of a sale (storeNumbers.ts saleEntries: what it is now counts too, while its history is behind
    or not kept). Such an order is in a period's sales for good (a closed period never changes), so it can't be deleted:
    he cancels it instead, which counts as a move out on the day he does. One never a sale (a test, or one cancelled while
    still New) can still be deleted. */
export const everSale = (o: Order & WithFacts): boolean => saleDate(o) !== null || saleEntries(o).length > 0;

/** «حذف» in the delete dialog reads the order's history again first (`check`, which may take seconds on a slow line), and
    deletes only for the same opening of the dialog. `turn` is the opening's number when he pressed; `turnNow` gives the
    number now, which changes each time the dialog closes or opens. "gone" when he closed it («إلغاء», Escape, a click
    outside, another order) or opened it again meanwhile: nothing is deleted (r3 PR #47: a delete he cancelled while the
    read was on its way still deleted the order when it came back). "failed" when the history could not be read. */
export async function afterDeleteCheck<T>(turn: number, turnNow: () => number, check: () => Promise<T | null>): Promise<{ kind: "gone" } | { kind: "failed" } | { kind: "ok"; facts: T }> {
  const facts = await check();
  if (turnNow() !== turn) return { kind: "gone" };
  return facts === null ? { kind: "failed" } : { kind: "ok", facts };
}
