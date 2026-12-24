/* A store's campaign email says how to reach the store, and a receipt never widens a phone's screen. */
import { beforeEach, expect, it, vi } from "vitest";
import { htmlOf, type Email } from "./emailLayout";
import { returnEmail } from "./emailWords";

const sent: Email[] = [];
vi.mock("./email", () => ({ emailOn: () => true, sendEmail: async (e: Email) => void sent.push(e), sendEmailBatch: async () => 200 }));
vi.mock("./db", () => ({ db: async () => ({ query: async () => ({ rows: [{ slug: "shop", name: "Shop", status: "active", setup: null }] }) }) }));
beforeEach(() => void (sent.length = 0));

it("a campaign has the store's contact link, as the store's other emails", async () => {
  const { sendTest } = await import("./campaigns");
  const r = await sendTest({ id: "1", email: "owner@example.test" }, { channel: "email", subject: "Sale", heading: "Sale", body: "Starts today" });
  expect(r.status).toBe(200);
  expect(sent[0].contact).toMatch(/\/shop$/);
  expect(htmlOf(sent[0])).toContain("Contact the store");
});

it("the receipt's own width never comes from its pictures (blocked ones made a phone's page 522 px wide)", () => {
  const order = { number: 1, store: "Shop", customer: "Sara", items: [{ id: 1, name: "Tee", qty: 1, price: 5 }], total: 5 } as unknown as Parameters<typeof returnEmail>[1]["order"];
  const w = returnEmail("en", { kind: "refunded", order, lines: [{ i: 0, q: 1 }], reason: "", amount: 5, pay: "cliq" } as Parameters<typeof returnEmail>[1]);
  const html = htmlOf({ lang: "en", subject: w.subject, heading: w.heading, text: w.text, receipt: w.receipt } as Email);
  expect(html).toMatch(/<table[^>]*max-width:460px;table-layout:fixed/);
});
