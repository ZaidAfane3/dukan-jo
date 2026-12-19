import { dateLocale, type Lang } from "./content";
import { JORDAN_TZ } from "./jordanTime";

/* How many store orders the home page, Reports and the report files read (GET /api/orders?all=1, page by page:
   components/useStoreOrders.ts fetchStoreOrders), and the one note every page and file built from them shows when a
   store has more than that (R26, R32). */

/** The store orders one GET /api/orders?all=1 page gives (app/api/orders/route.ts) */
export const ALL_ORDERS_PAGE = 10_000;

/** The most ?all=1 pages the pages read: a safety stop, past which the oldest orders are not read (`cutBefore`) and every
    page and file built from them says so. Big stores (up to 200,000 orders and more) are read whole (R32). */
export const STORE_ORDERS_PAGES = 30;

/** The most store orders the pages read (300,000) */
export const STORE_ORDERS_CAP = ALL_ORDERS_PAGE * STORE_ORDERS_PAGES;

/** The note shown when not every store order could be read (`cutBefore`: the time the oldest order read was placed),
    null when every order was read. It shows for every period, not only one starting before the cut: an order placed
    before it that was not read can still become a sale, be refunded or start owing commission later, in any period
    (R32). The moment is written to the minute: orders placed earlier on that same day were not read either. `label`:
    the file's line name; `text`: what the page and the file say. */
export function cutNote(cutBefore: number | null | undefined, lang: Lang): { label: string; text: string } | null {
  if (cutBefore == null || !Number.isFinite(cutBefore)) return null;
  const at = new Date(cutBefore).toLocaleString(dateLocale(lang), { timeZone: JORDAN_TZ, day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
  return lang === "ar"
    ? { label: "ملاحظة: الطلبات", text: `لديك طلبات أكثر مما تقرؤه هذه الأرقام: الطلبات المقدَّمة قبل ${at}، وما جرى عليها بعد ذلك من بيع واسترجاع وعمولة، غير محسوبة.` }
    : { label: "Note: orders", text: `You have more orders than these figures read: orders placed before ${at}, and their later sales, refunds and commission, are not counted.` };
}
