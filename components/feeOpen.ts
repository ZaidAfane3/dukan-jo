/* His own courier with no fee set: the order's total has no delivery fee, and the store confirms it with the customer.
   Never "Free" nor "0.00". The one rule and the one wording of it, for the checkout, the customer's orders, the merchant's
   order, the invoices and the emails. */

/** `delivery`: the fee in the order's total; `ships`: false for a pickup or an order with nothing to deliver */
export const feeIsOpen = (o: { feeOpen?: unknown; delivery?: unknown; ships: boolean }) => o.ships && o.feeOpen === true && !(Number(o.delivery) > 0);

export const feeOpenWords: Record<"en" | "ar", { byStore: string; totalBefore: string }> = {
  en: { byStore: "Confirmed by the store", totalBefore: "Total before delivery" },
  ar: { byStore: "يؤكدها المتجر", totalBefore: "الإجمالي قبل التوصيل" },
};
