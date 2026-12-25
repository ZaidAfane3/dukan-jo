import { cleanCoupon, type Coupon } from "../records";
import { storeToday } from "../jordanTime";
import type { ListRule } from "./kinds";

/** The discounts (the Discounts page), the newest first. Its uses are counted by the server only (server/store/uses.ts;
    freeDeliveryStore.ts noteUses for the tour and a guest). */
export const discountList: ListRule<Coupon> = {
  key: "seen-coupons",
  clean: cleanCoupon,
  groups: [
    ["type", "dtype", "kind", "value", "validDays"],
    ["method", "code", "name"],
    ["applies", "picks", "cats"],
    ["buyBy", "buyQty", "buyAmt", "buyPicks", "getQty", "getPicks", "getKind", "getVal", "perOrder"],
    ["cities", "cap"],
    ["minOrder", "minQty"],
    ["start", "startT", "end", "endT"],
    ["limit"],
    ["who"],
    ["oneEach"],
    ["comb"],
    ["active"],
    ["description"],
  ],
  settle: (c, now) => ({ ...c, used: 0, created: now, ...(c.type === 3 ? { from: storeToday(new Date(now)) } : {}) }),
};
