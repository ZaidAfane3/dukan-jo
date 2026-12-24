/* What a stranger types as his name at checkout goes to an address nobody checked: no email carries a link in it, and one
   inbox gets only so many "we received your order" emails a day from all stores together */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { firstName, invoiceEmail, orderNoticeFrame, orderPlacedEmail, returnEmail, returnRequestedEmail, type ReceiptOrder } from "./emailWords";

type Sent = { to: string; subject: string; heading: string; text: string };
const sent: Sent[] = [];
/* the next order: whose it is and its number */
let who = { name: "Sara Ali", email: "sara@example.test" };
let failing = false;
vi.mock("./email", () => ({
  emailOn: () => true,
  sendEmail: async (e: Sent) => {
    if (failing) throw new Error("Resend refused the email (422)");
    sent.push(e);
  },
}));
/* the claims waiting in line (server/orderMail.ts) */
const line: { order_id: unknown; what: unknown }[] = [];
vi.mock("./db", () => ({
  db: async () => ({
    query: async (sql: string, [order_id, what]: unknown[] = []) => {
      if (sql.startsWith("INSERT INTO store_order_notices_sent")) return { rows: (sql.includes("5 minutes") || line.push({ order_id, what }), [{}]) };
      return { rows: sql.includes("SKIP LOCKED") ? line.splice(0, 1) : [] };
    },
  }),
}));
vi.mock("./settings", () => ({ readSetting: async () => ({ received: true, confirmed: true, shipping: true, delivered: true, refund: true, perDay: 200 }) }));
vi.mock("./campaigns", () => ({ shopOf: async () => ({ slug: "shop", store: "Shop", status: "active", logo: "" }) }));
vi.mock("./returns", () => ({ returnLinkFor: async () => null }));
vi.mock("./nextOrderCodes", () => ({ nextCodeComes: async () => false }));
vi.mock("./orderEmailData", () => ({ orderForEmail: async () => ({ ...order(who.name), email: who.email, lang: "en" }) }));

const { orderReceivedSoon, orderNoticeSoon } = await import("./orderNotices");

const order = (name: string): ReceiptOrder => ({ number: 7, store: "Shop", name, at: new Date("2026-12-20T10:00:00Z"), items: [{ name: "Oud", qty: 1, price: 10 }], subtotal: 10, discount: 0, delivery: 0, total: 10, pay: "cash", fulfil: "delivery" });
const LINKS = ["evil.example/gift", "https://evil.example", "evil.co", "EVIL.EXAMPLE.", "evil．example", "evil。example", "me@evil", "0791234567", "٠٧٩١٢٣٤٥٦٧", "079-12-34", "1.1.1.1", "د.evil.co", "شبكة.موقع", "شبكة.موقع/هدية", "هدية/شبكة.موقع", "م/evil.co", "م/٠٧٩١٢٣٤", "۰۷۹/۱۲۳", "//موقع", "a/b", "a:b", "a\\b"];
const NAMES = ["Sara", "سارة", "Dr.", "د.", "M.A.", "د.محمد", "أ.د.سارة", "د.مُحمد", "آ.ليلى", "م/أحمد", "أ/سارة", "د/محمد", "أ.د/سارة", "ام/احمد", "السيد/مُحمد", "Jean-Luc", "O'Neil", "Sara2020", "J."];

describe("the first name in an email", () => {
  it.each(LINKS)("%s is left out", (w) => expect(firstName(`${w} Ali`)).toBe(""));
  it.each(NAMES)("%s stays", (w) => expect(firstName(` ${w} Ali`)).toBe(w));
  it("at most 40 letters; none without a name", () => {
    expect(firstName("x".repeat(80))).toBe(`${"x".repeat(39)}…`);
    expect([firstName(undefined), firstName("  ")]).toEqual(["", ""]);
  });
  it("no email of an order says it", () => {
    for (const lang of ["en", "ar"] as const) {
      const o = order("evil.example/gift now");
      const all = [
        orderNoticeFrame(lang, "received", o), invoiceEmail(lang, o), returnEmail(lang, { kind: "accepted", order: o, lines: [{ i: 0, q: 1 }], reason: "", amount: null, pay: null }),
        orderPlacedEmail(lang, { number: 7, total: 10, count: 1, order: o }), returnRequestedEmail(lang, { number: 7, name: "evil.example/gift", count: 1 }),
      ];
      expect(JSON.stringify(all)).not.toContain("evil");
      expect(JSON.stringify(orderNoticeFrame(lang, "received", order("Sara Ali")))).toContain("Sara");
    }
  });
});

describe("«وصلنا طلبك»", () => {
  let shops = 0;
  beforeEach(() => void ((sent.length = 0), (failing = false)));
  const settled = () => new Promise((r) => setTimeout(r, 30));

  it("says the neutral word in place of a link, the name otherwise", async () => {
    who = { name: "evil.example/gift", email: "one@example.test" };
    orderReceivedSoon(`a${++shops}`, 1);
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0].text).toContain("Hi there,");
    expect(JSON.stringify(sent)).not.toContain("evil");
    who = { name: "Sara Ali", email: "one@example.test" };
    orderReceivedSoon(`a${++shops}`, 1);
    await vi.waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[1].text).toContain("Hi Sara,");
  });

  it("10 a day for one inbox from all stores together; other inboxes and the later emails go on", async () => {
    const warned = vi.spyOn(console, "warn").mockImplementation(() => {});
    const failed = vi.spyOn(console, "error").mockImplementation(() => {});
    /* one that did not go takes nothing */
    who = { name: "Sara", email: "victim@gmail.com" };
    failing = true;
    orderReceivedSoon(`b${++shops}`, 1);
    await vi.waitFor(() => expect(failed).toHaveBeenCalled());
    await settled();
    failing = false;
    for (let i = 0; i < 14; i++) {
      who = { name: "Sara", email: i % 2 ? `vic.tim+${i}@gmail.com` : "victim@gmail.com" };
      orderReceivedSoon(`b${++shops}`, 1);
      await settled();
    }
    expect(sent).toHaveLength(10);
    expect(warned).toHaveBeenCalledTimes(4);
    expect(JSON.stringify(warned.mock.calls)).not.toContain("tim");
    orderNoticeSoon(`b${shops}`, 1, "processing");
    await settled();
    who = { name: "Omar", email: "omar@example.test" };
    orderReceivedSoon(`b${shops}`, 2);
    await settled();
    expect(sent).toHaveLength(12);
    vi.restoreAllMocks();
  });
});
