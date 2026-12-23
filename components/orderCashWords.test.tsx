/* The merchant's order pages: cash is worded by how the order reaches the customer, always with its mark, and the time
   an order was placed is never shown as the time of its stage. */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CASH_WORDS } from "./customerOrderWords";
import { PayMark, payLine, stageAt, type Row } from "./OrderBoard";
import { OrderPath } from "./OrderPath";
import { ordersCopy, placedAgo } from "./ordersContent";
import { serverRows } from "./storeOrderRows";

const row = (x: Partial<Row>): Row => ({ id: 1, customer: "S", phone: "", total: 5, status: "pending", channel: 1, created: 1, pay: "cash", ...x }) as Row;

describe("cash by how the order goes", () => {
  it.each([["pickup", { fulfil: "pickup", shipBy: "pickup" }], ["none", { fulfil: "delivery", shipBy: "none" }], ["delivery", { fulfil: "delivery", shipBy: "own" }]] as const)("%s", (way, x) => {
    for (const lang of ["ar", "en"] as const) {
      const l = payLine(row(x), ordersCopy[lang], lang);
      expect(l?.text).toBe(CASH_WORDS[way][lang]);
      if (way !== "delivery") expect(l?.hint).not.toBe(ordersCopy[lang].cashHint);
      for (const short of [false, true]) {
        const html = renderToStaticMarkup(<PayMark pay="cash" way={way} lang={lang} short={short} />);
        expect(html).toContain(CASH_WORDS[way][lang]);
        expect(html).toContain("<svg");
      }
    }
  });
});

describe("the times", () => {
  const now = Date.now();
  it("when it was placed is named as such", () => {
    expect(placedAgo(now - 6 * 3_600_000, "en", now)).toBe("Placed 6 h ago");
    expect(placedAgo(now, "en", now)).toBe("Placed just now");
    expect(placedAgo(now - 6 * 3_600_000, "ar", now)).toBe("أُنشئ الطلب قبل 6 ساعات");
  });
  it("a stage shows its own time, or none", () => {
    const path = (at: number, s?: number) => renderToStaticMarkup(<OrderPath lang="en" at={at} created={now - 6 * 3_600_000} stageAt={s} method="" address="" />);
    expect(path(3, now)).toContain(">Just now</span>");
    expect(path(3, now)).not.toContain("6 h ago");
    expect(path(2)).not.toContain("ago");
    expect(path(0)).toContain("Placed 6 h ago");
    expect(stageAt(row({ status: "delivered", doneAt: 9 }))).toBe(9);
    expect(stageAt(row({ status: "processing" }))).toBeUndefined();
  });
  it("the server's time comes with the row", () => {
    const got = serverRows([{ serverId: "4", id: 4, customer: "S", phone: "", total: 5, status: "delivered", channel: 1, created: now - 9_000, pay: "cash", items: [], statusAt: now - 1_000 }]);
    expect(got[0]?.statusAt).toBe(now - 1_000);
  });
});
