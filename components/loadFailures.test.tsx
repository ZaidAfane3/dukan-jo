/* A request that failed is said as a failure, never as something else (whole-app review, 23 Dec 2026): 2-step sign-in in
   Settings, the plan card, and the page an invoice email opens. */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { planFailed } from "./planClient";
import type { MerchantPlan } from "./plans";
import { turnOnUnsure, twoStepShown, wrongCodeWord } from "./TwoStepSettings";

const forLink = vi.hoisted(() => vi.fn());
vi.mock("@/server/invoiceEmails", () => ({ invoiceForLink: forLink }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "cf-connecting-ip": "41.0.0.1" }) }));

describe("2-step sign-in in Settings", () => {
  const a = (status: number, data: Record<string, unknown> = {}) => ({ status, data });
  it("hides only when signed out; any other failure says so", () => {
    expect(twoStepShown(a(200, { on: true }))).toBe("on");
    expect(twoStepShown(a(200, { on: false }))).toBe("off");
    expect(twoStepShown(a(401, { result: "none" }))).toBe("hidden");
    for (const r of [null, a(429, { result: "slow-down" }), a(503, { result: "error" }), a(502)]) expect(twoStepShown(r)).toBe("failed");
  });
  it("knows when its own press may have worked with the recovery codes lost", () => {
    for (const r of [null, a(502), a(503, { result: "error" })]) expect(turnOnUnsure(r, false)).toBe(true);
    /* an answer that says nothing about it keeps what was known */
    for (const was of [true, false]) expect(turnOnUnsure(a(429, { result: "slow-down" }), was)).toBe(was);
    /* these show it is still off, or that the codes came */
    for (const r of [a(400, { result: "wrong-password" }), a(400, { result: "wrong-code" }), a(200, { on: true })]) expect(turnOnUnsure(r, true)).toBe(false);
    expect(turnOnUnsure(a(503, { result: "unavailable" }), false)).toBe(false);
  });
  it("a wrong recovery code is not called the code from the newest message", () => {
    expect([wrongCodeWord(true, true), wrongCodeWord(true, false), wrongCodeWord(false, true), wrongCodeWord(false, false)]).toEqual(["wrongRecovery", "wrongRecovery", "wrongCodePhone", "wrongCode"]);
  });
});

describe("the plan card", () => {
  it("a plan that couldn't be read is a failure; one not asked for yet, or another account's, is not", () => {
    expect(planFailed({ who: "a@b.co", plan: null }, "a@b.co")).toBe(true);
    expect(planFailed(null, "a@b.co")).toBe(false);
    expect(planFailed({ who: "a@b.co", plan: null }, "c@d.co")).toBe(false);
    expect(planFailed({ who: "a@b.co", plan: {} as MerchantPlan }, "a@b.co")).toBe(false);
  });
});

describe("the invoice page", () => {
  afterEach(() => vi.restoreAllMocks());
  const open = async () => {
    const page = await import("@/app/invoice/page");
    return renderToStaticMarkup(createElement("div", null, await page.default({ searchParams: Promise.resolve({ t: "x" }) })));
  };
  it("a server hiccup offers Try again in both languages; a wrong link is still a wrong link", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    forLink.mockRejectedValueOnce(new Error("database down"));
    const html = await open();
    expect(html).toContain('data-invoice-state="failed"');
    expect(html).toContain("Try again");
    expect(html).toContain("حاول مجددًا");
    forLink.mockResolvedValueOnce({ why: "missing" });
    const bad = await open();
    expect(bad).toContain('data-invoice-state="missing"');
    expect(bad).not.toContain("<button");
  });
});
