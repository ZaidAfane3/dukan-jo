/* The customer's account pages: signed out only when the server says so, nothing closes a delete on its way, and a rating
   typed while the last one was being sent stays */
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { sessionOver } from "../signedOut";
import { onForgotten } from "./checkoutAttempt";
import { lostGoesHome } from "./partWay";
import { ratingAfter } from "./ratingRules";
import { meAfter, NOBODY, refreshShopper, signOutNow } from "./ShopperAccount";
import { ConfirmRemove, HowToPay, OrderDetails } from "./ShopperPages";
import type { ShopperOrder } from "@/server/shoppers";

const answer = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status });
/* each address answers in turn (null: no connection) */
const server = (logout: Response | null, me: Response | null) =>
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    const r = url.endsWith("/logout") ? logout : me;
    if (!r) throw new TypeError("offline");
    return r;
  }));
const signedIn = async () => {
  server(null, answer(200, { signedIn: true, name: "Sara" }));
  await refreshShopper();
};
afterEach(() => vi.unstubAllGlobals());

describe("sign out", () => {
  it("done when the server ended the session, or had none", async () => {
    for (const r of [answer(200, { result: "ok" }), answer(401)]) {
      await signedIn();
      server(r, null);
      expect(await signOutNow()).toBe(true);
    }
  });
  it("still signed in: offline, a failing server, or refused", async () => {
    for (const [logout, me] of [[null, null], [answer(503), answer(503)], [answer(403), answer(200, { signedIn: true, name: "Sara" })]] as const) {
      await signedIn();
      server(logout, me);
      expect(await signOutNow()).toBe(false);
    }
  });
  it("the answer got lost, but the server says he is out", async () => {
    await signedIn();
    server(null, answer(200, { signedIn: false }));
    expect(await signOutNow()).toBe(true);
  });
  it("what he typed at checkout goes from the browser once he is out, at every store, and never before", async () => {
    const kept = (o: Record<string, string>) => {
      const m = new Map(Object.entries(o));
      return { get length() { return m.size; }, key: (i: number) => [...m.keys()][i] ?? null, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), keys: () => [...m.keys()] };
    };
    const mine = { "bastah-details:rose": "{}", "bastah-details:oud": "{}", "bastah-cart-key:rose": "{}", "bastah-cart-key:oud": "{}", "bastah-cart:rose": "{}" };
    const now = { "bastah-checkout:rose": "{}", "bastah-checkout-quick:rose": "{}", "bastah-coupon:rose": "SAVE" };
    const [local, session] = [kept(mine), kept(now)];
    let emptied = 0;
    const stop = onForgotten(() => void emptied++);
    await signedIn();
    vi.stubGlobal("localStorage", local);
    vi.stubGlobal("sessionStorage", session);
    server(answer(503), answer(503));
    expect(await signOutNow()).toBe(false);
    expect([local.keys(), session.keys(), emptied]).toEqual([Object.keys(mine), Object.keys(now), 0]);
    /* its answer lost, and the server says he is out */
    server(null, answer(200, { signedIn: false }));
    expect(await signOutNow()).toBe(true);
    expect([local.keys(), session.keys(), emptied]).toEqual([["bastah-cart:rose"], ["bastah-coupon:rose"], 1]);
    /* a checkout no longer on the page is not told */
    stop();
    await signedIn();
    server(answer(200, { result: "ok" }), null);
    expect(await signOutNow()).toBe(true);
    expect(emptied).toBe(1);
  });
  it("one rule for the merchant's too", () => {
    expect([200, 204, 401].map((status) => sessionOver({ status }))).toEqual([true, true, true]);
    expect([403, 404, 408, 429, 500, 503].some((status) => sessionOver({ status }))).toBe(false);
    expect(sessionOver(null)).toBe(false);
  });
});

describe("an order of his", () => {
  const order = (x: Partial<ShopperOrder> = {}): ShopperOrder => ({ key: "rose-1009", number: 1009, store: { name: "Rose", slug: "rose" }, created: Date.now(), status: "delivered", items: [{ name: "Oud", qty: 3, price: 44.2 }], subtotal: 132.6, discount: 0, delivery: 0, total: 132.6, fulfil: "delivery", city: "Amman", pay: "cash", paid: true, awaitingPayment: false, ...x });
  const text = (x: Partial<ShopperOrder>, lang: "ar" | "en") => renderToStaticMarkup(<OrderDetails id="o" o={order(x)} lang={lang} money={(n) => `${n.toFixed(2)} JOD`} onRated={() => {}} />);
  it.each([
    [{ status: "refunded", amount: 80.5 }, "Return request: Money returned 80.50 JOD", "طلب الإرجاع: أُعيد المبلغ 80.50 JOD"],
    [{ status: "accepted" }, "Return request: Accepted", "طلب الإرجاع: مقبول"],
    [{ status: "refused" }, "Return request: Not accepted", "طلب الإرجاع: لم يُقبل"],
  ] as const)("with a return %o: says where it is, and the button opens it", (returns, en, ar) => {
    for (const status of ["delivered", "refunded"] as const)
      for (const [lang, line, button, ask] of [["en", en, "See your return", "Request a return"], ["ar", ar, "حالة الإرجاع", ">طلب إرجاع<"]] as const) {
        const html = text({ status, returns }, lang);
        expect(html.replace(/<[^>]*>/g, "")).toContain(line);
        expect(html).toContain(`>${button}</a>`);
        expect(html).toContain('href="/rose?account=returns#o=1009"');
        expect(html).not.toContain(ask);
      }
  });
  it("one can be asked for: the button asks; otherwise no button, and none once it is no longer delivered", () => {
    expect(text({ returns: "ask" }, "en")).toContain(">Request a return</a>");
    expect(text({ returns: "ask" }, "ar")).toContain(">طلب إرجاع</a>");
    for (const x of [{}, { returns: "ask", status: "cancelled" }] as const) expect(text(x, "en")).not.toContain("account=returns");
  });
  it("how to pay: its box is inside the card, with space under it", () => {
    const html = renderToStaticMarkup(<HowToPay o={order({ pay: "cliq", status: "pending", awaitingPayment: true })} lang="en" />);
    /* a margin under the last thing in a card falls outside the card: padding around the box instead */
    expect(html.replace(/<link[^>]*>/g, "")).toMatch(/^<div class="px-5 pb-4"><div class="(?![^"]*\bm[bxy]?-)[^"]*"/);
  });
});

describe("deleting the account", () => {
  it.each([[true, 3], [false, 0]])("busy %s: %i of its three buttons are off", (busy, off) => {
    const html = renderToStaticMarkup(<ConfirmRemove lang="en" busy={busy} onYes={() => {}} onNo={() => {}} />);
    expect(html.match(/<button/g)).toHaveLength(3);
    expect(html.match(/disabled=""/g) ?? []).toHaveLength(off);
  });
});

describe("a rating's answer", () => {
  const sent = { stars: 4, text: "Good ", show: false };
  const saved = { stars: 4, text: "Good", show: false };
  it("nothing changed meanwhile: what was saved shows", () => {
    expect(ratingAfter(sent, { ...sent }, saved, true)).toEqual({ form: saved, changed: false });
    expect(ratingAfter(sent, { ...sent }, null, true)).toEqual({ form: { stars: 0, text: "", show: false }, changed: false });
  });
  it("stars, words or the switch changed meanwhile: they stay, after a send and after a delete", () => {
    for (const now of [{ ...sent, stars: 5 }, { ...sent, text: "Good, fast" }, { ...sent, show: true }])
      for (const s of [saved, null]) expect(ratingAfter(sent, now, s, true)).toEqual({ form: now, changed: true });
  });
  it("no longer delivered: the saved stars and words show, his choice to show it stays", () => {
    expect(ratingAfter(sent, { stars: 1, text: "x", show: true }, saved, false)).toEqual({ form: { ...saved, show: true }, changed: true });
    expect(ratingAfter(sent, { ...sent, text: "x" }, saved, false)).toEqual({ form: saved, changed: false });
    expect(ratingAfter(sent, { ...sent, show: true }, null, false)).toEqual({ form: { stars: 0, text: "", show: false }, changed: false });
  });
});

describe("a link to a part of the home page, on page not found", () => {
  const at = { lost: true, open: false, searching: false, here: false };
  it("opens the home page first; the footer, on the page itself, only scrolls", () => {
    expect(lostGoesHome(at)).toBe(true);
    expect(lostGoesHome({ ...at, here: true })).toBe(false);
    expect(lostGoesHome({ ...at, here: true, searching: true })).toBe(true);
    expect(lostGoesHome({ ...at, lost: false })).toBe(false);
    expect(lostGoesHome({ ...at, open: true })).toBe(false);
  });
});

describe("another shopper signs in from another tab", () => {
  const a = { signedIn: true, name: "Aya", account: "tag-a" };
  const b = { signedIn: true, name: "Badr", account: "tag-b" };
  it("the pages turn to the one signed in now, and say so; the same one again changes nothing", () => {
    const one = meAfter(NOBODY, a);
    expect(one).toMatchObject({ status: "in", account: "tag-a", switched: false, turn: 0 });
    expect(meAfter(one, { ...a, name: "Aya S" })).toMatchObject({ switched: false, turn: 0 });
    const two = meAfter(one, b);
    expect(two).toMatchObject({ name: "Badr", account: "tag-b", switched: true, turn: 1 });
    expect(meAfter(two, b)).toMatchObject({ switched: true, turn: 1 });
  });
  it("after signing out here nothing needs saying, but what was open for the first is still closed", () => {
    const out = meAfter(meAfter(NOBODY, a), { signedIn: false });
    expect(out).toMatchObject({ status: "out", name: "", account: "", switched: false, turn: 0 });
    expect(meAfter(out, a)).toMatchObject({ switched: false, turn: 0 });
    expect(meAfter(out, b)).toMatchObject({ switched: false, turn: 1 });
  });
  it("signed out from elsewhere counts as ended, once; signing out here does not", () => {
    const one = meAfter(NOBODY, a);
    const over = meAfter(one, { signedIn: false });
    expect([over.ends, meAfter(over, null).ends, meAfter(over, a).ends]).toEqual([1, 1, 1]);
    expect(meAfter(one, null, true).ends).toBe(0);
    expect(meAfter(NOBODY, null).ends).toBe(0);
  });
});
