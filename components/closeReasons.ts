/* Why a merchant asks Dukkan to close his account (Settings > Close account, CloseAccount.tsx). One must be chosen; the
   server (app/api/account/close) takes only these numbers and writes the chosen reason into the request's ticket, so
   the team sees it. "Other" (the last) asks for nothing more than the optional note any reason has. */

import type { Lang } from "./content";

export const CLOSE_REASONS: Record<Lang, readonly string[]> = {
  en: ["I stopped selling", "The fees are too high", "I'm moving to another platform", "It's missing something I need", "It's hard to use", "Another reason"],
  ar: ["توقفت عن البيع", "الرسوم مرتفعة", "سأنتقل إلى منصة أخرى", "ينقصه شيء أحتاجه", "صعب الاستخدام", "سبب آخر"],
};

/** The longest note the merchant can add to his reason */
export const CLOSE_NOTE_MAX = 500;

/** True for one of the reasons' numbers */
export const isCloseReason = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n >= 0 && n < CLOSE_REASONS.en.length;
