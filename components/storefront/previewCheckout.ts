import { publicSettings, refreshPublicSettings } from "../platformPublic";
import type { CheckoutValue } from "../safeOrder";
import { pullOnlineKeys } from "../serverSync";
import { staffStorePage } from "../staffStore";
import type { Outcome } from "../store/backend";
import { tempId } from "../store/item";
import { reload, send } from "../store/memory";
import { cleanOwnOrder, type OwnOrder } from "../store/ownOrders";
import { placedPreview, previewCatalog, pricePreview, type PlacedPreview, type PreviewForm, type PreviewSample, type PreviewTerms } from "../store/previewOrder";
import type { CategoryItem } from "./categories";
import { ORDER_NUMBER_START } from "../orderNumbers";

/* An order placed in the merchant's own store preview (Cart.tsx place). Loaded as he places it: a visitor's page never
   loads what asks for the merchant's store. */

export { tempId };

const hasProducts = (): boolean => {
  try {
    const v: unknown = JSON.parse(localStorage.getItem("seen-products") ?? "[]");
    return Array.isArray(v) && v.length > 0;
  } catch {
    return false;
  }
};

/** Places it. `form.lines`: each with its sample, which only a store with no product sends. `shown`: the total he saw.
    `to`, `terms` and `categories`: the checkout as the page has it, for Bastah's own designs, where nothing is sent or
    kept. */
export async function placeInPreview(id: string, form: PreviewForm, shown: number, page: { to: CheckoutValue; terms: PreviewTerms; categories: CategoryItem[] }): Promise<Outcome> {
  if (staffStorePage()) {
    const catalog = previewCatalog([], form.lines);
    const r = pricePreview({ lines: form.lines, code: form.code, ...page, catalog, discounts: [], features: publicSettings().discount_features, orders: [], now: Date.now() });
    if ("no" in r) return { result: "refused", code: r.no, said: { ...r } };
    const order = cleanOwnOrder({ ...r.made, id: ORDER_NUMBER_START + 1, status: "pending", created: Date.now() }) as OwnOrder;
    return { result: "ok", data: { placed: placedPreview(order, false) satisfies PlacedPreview } };
  }
  const lines = hasProducts() ? form.lines.map(({ sample: _s, ...l }) => l) : form.lines;
  const r = await send([{ op: "preview", kind: "orders", id, value: { ...form, lines }, expect: shown }]);
  /* something of the store is not as this page has it: read again */
  if (r.result === "changed" || r.result === "refused") {
    void pullOnlineKeys();
    void reload(["discounts", "setup"]);
    void refreshPublicSettings(true);
  }
  return r;
}

/** What a line of a sample product says of it */
export const sampleOf = (p: PreviewSample): PreviewSample => {
  const { image, ...rest } = p;
  /* (a picture's address, never its data) */
  return { ...rest, ...(image && image.length <= 300 ? { image } : {}) };
};
