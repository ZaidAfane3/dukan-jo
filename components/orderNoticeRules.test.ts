/* The starting words of a store's order emails, by how the order reaches its customer */
import { describe, expect, it } from "vitest";
import { NOTICE_DEFAULTS, NOTICE_STEPS, NOTICE_WAY_DEFAULTS, noticeTooLong, noticeWay, noticeWordsFor, type NoticeText } from "./orderNoticeRules";

const DELIVERY = /on its way|out for delivery|delivered|has arrived|توصيل|وصل|الطريق/;

describe("order emails", () => {
  it("how an order reaches its customer", () => {
    expect(noticeWay({ fulfil: "pickup", shipBy: null })).toBe("pickup");
    expect(noticeWay({ fulfil: "delivery", shipBy: "pickup" })).toBe("pickup");
    expect(noticeWay({ fulfil: "delivery", shipBy: "none" })).toBe("none");
    /* kept as a pickup before (23 Dec 2026), with nothing to deliver */
    expect(noticeWay({ fulfil: "pickup", shipBy: "none" })).toBe("none");
    expect(noticeWay({ fulfil: "delivery", shipBy: "seen" })).toBe("delivery");
    expect(noticeWay({})).toBe("delivery");
  });
  it.each(["pickup", "none"] as const)("%s: no starting word speaks of a delivery, in either language", (way) => {
    for (const step of NOTICE_STEPS.filter((s) => s !== "shipping"))
      for (const lang of ["ar", "en"] as const) {
        const w = noticeWordsFor(step, null, lang, way);
        /* «وصلنا طلبك» is the store receiving the order */
        expect(`${w.subject} ${w.body}`.replaceAll("وصلنا", ""), `${step} ${lang}`).not.toMatch(DELIVERY);
      }
    for (const t of Object.values(NOTICE_WAY_DEFAULTS[way])) expect(noticeTooLong(t)).toEqual([]);
  });
  it("a delivered order keeps its words, and his own words always win", () => {
    expect(noticeWordsFor("confirmed", null, "en")).toEqual(NOTICE_DEFAULTS.confirmed.en);
    const his: NoticeText = { ar: { subject: "عنواني", body: "" }, en: { subject: "", body: "My words" } };
    expect(noticeWordsFor("delivered", his, "en", "pickup")).toEqual({ subject: "Your order {order} is complete", body: "My words" });
    expect(noticeWordsFor("delivered", his, "ar", "none").subject).toBe("عنواني");
  });
});
