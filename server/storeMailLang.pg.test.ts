/* A store in one language writes to its customers in it, whatever language was kept with the order, the basket, the
   sign-up or the message; a store in both keeps each customer's own. On a real Postgres, nothing is ever sent:
   LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_mail_test npx vitest run server/storeMailLang.pg.test.ts */
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

type Mail = { to: string; subject: string; lang?: string };
const sent = vi.hoisted(() => [] as Mail[]);
vi.mock("./email", async (real) => ({
  ...(await real<typeof import("./email")>()),
  emailOn: () => true,
  sendEmail: async (m: Mail) => void sent.push(m),
  sendEmailSoon: (m: Mail) => void sent.push(m),
  sendEmailBatch: async (list: Mail[]) => (sent.push(...list), 200),
}));
vi.mock("./resendPace", () => ({ PACE_MS: 0, resendTurn: async () => {} }));

const ok = (() => {
  try {
    const u = new URL(process.env.DATABASE_URL ?? "");
    return process.env.LOCAL_PG === "1" && ["127.0.0.1", "localhost"].includes(u.hostname) && u.pathname.endsWith("_test");
  } catch {
    return false;
  }
})();
const ARABIC = /[؀-ۿ]/;

describe.skipIf(!ok)("the language of a store's emails to its customers", () => {
  let pool: import("pg").Pool;
  let n = Date.now() % 1_000_000_000;

  /* a published store with a product named in both languages, in this language */
  const store = async (language: "ar" | "en" | "both") => {
    const k = ++n;
    const slug = `mail-${k}`;
    const id = String((await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [`m${k}@shop.test`, `+9627${k}`])).rows[0].id);
    await pool.query(`INSERT INTO shops (account_id, name, slug, setup_done, published, plan) VALUES ($1, $2, $2, 9, true, 'pro') ON CONFLICT (account_id) DO UPDATE SET name = $2, slug = $2, published = true, plan = 'pro'`, [id, slug]);
    const setup = { name: slug, slug, pickup: true, pickupAddress: { city: "Amman", address: "Street 1" }, shipping: { mode: "seen", city: "Amman", address: "Street 1" }, pays: ["cash"] };
    const products = [{ id: 1, name: "حقيبة", nameEn: "Bag", price: 10, quantity: 99, kind: "standard" }, { id: 2, name: "كوب", nameEn: "Cup", price: 5, quantity: 0, kind: "standard" }];
    for (const [key, value] of [["seen-setup", setup], ["seen-products", products], ["seen-storefront", { header: { storeLanguage: language } }]] as const)
      await pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, $2, $3)`, [id, key, JSON.stringify(value)]);
    return { id, slug };
  };
  const become = (id: string, language: string) => pool.query(`UPDATE store_data SET value = $2 WHERE account_id = $1 AND key = 'seen-storefront'`, [id, JSON.stringify({ header: { storeLanguage: language } })]);
  const mailTo = async (to: string) => {
    await vi.waitFor(() => expect(sent.some((m) => m.to === to)).toBe(true), { timeout: 5_000 });
    return sent.filter((m) => m.to === to);
  };
  const inArabic = (m: Mail) => expect([m.lang, ARABIC.test(m.subject)]).toEqual(["ar", true]);
  const inEnglish = (m: Mail) => expect([m.lang, ARABIC.test(m.subject)]).toEqual(["en", false]);

  beforeAll(async () => {
    pool = (await (await import("./db")).db()) as import("pg").Pool;
    await import("./storeSignups");
  }, 60_000);
  afterAll(async () => {
    await new Promise((r) => setTimeout(r, 200));
    await pool?.end();
  });

  it("back in stock and the newsletter: the store's one language, now", async () => {
    const su = await import("./storeSignups");
    for (const [language, asked, want] of [["ar", "en", "ar"], ["en", "ar", "en"], ["both", "en", "en"], ["both", "ar", "ar"]] as const) {
      const s = await store(language);
      const to = `back-${s.slug}@people.test`;
      expect((await su.backInStockSignup(s.slug, { email: to, lang: asked, product: 2 })).body).toEqual({ result: "ok" });
      expect((await su.newsletterSignup(s.slug, { email: to, lang: asked })).body).toEqual({ result: "ok" });
      const kept = await pool.query(`SELECT lang FROM store_signups WHERE account_id = $1`, [s.id]);
      expect(kept.rows.map((r) => r.lang)).toEqual([want, want]);
      /* one kept before this, in the other language */
      await pool.query(`UPDATE store_signups SET lang = $2 WHERE account_id = $1`, [s.id, asked]);
      await pool.query(`UPDATE store_data SET value = replace(value, '"quantity":0', '"quantity":9') WHERE account_id = $1 AND key = 'seen-products'`, [s.id]);
      expect((await su.notifyBackInStock(s.id, { product: 2 })).status).toBe(200);
      const [m] = await mailTo(to);
      (want === "ar" ? inArabic : inEnglish)(m);
      expect(JSON.stringify(m)).toContain(want === "ar" ? "كوب" : "Cup");
    }
  }, 60_000);

  it("an order placed in English in a store that is Arabic only since: every email about it, and the message to him", async () => {
    const so = await import("./storeOrders");
    const s = await store("both");
    const to = `order-${s.slug}@people.test`;
    const r = await so.placeStoreOrder(s.slug, { lines: [{ id: 1, qty: 1 }], customer: { name: "Sara Test", phone: "0791112223", pay: "cash", email: to, city: "Amman", address: "Street 1", fulfil: "delivery" }, lang: "en" });
    expect(r.body).toMatchObject({ result: "ok" });
    inEnglish((await mailTo(to))[0]);
    const o = String((await pool.query(`SELECT id FROM store_orders WHERE account_id = $1`, [s.id])).rows[0].id);
    const { orderForEmail } = await import("./orderEmailData");
    expect((await orderForEmail(pool, s.id, { id: o }, "S", "customer"))?.items[0].name).toBe("Bag");
    await become(s.id, "ar");
    expect(await orderForEmail(pool, s.id, { id: o }, "S", "customer")).toMatchObject({ lang: "ar", items: [{ name: "حقيبة" }] });
    sent.length = 0;
    await so.setStoreOrderStatus(s.id, o, "processing", "pending");
    for (const m of await mailTo(to)) inArabic(m);
    sent.length = 0;
    await (await import("./customerMail")).emailOrderCustomer(s.id, o, { subject: "سؤال", message: "رسالة" });
    expect((await mailTo(to))[0].lang).toBe("ar");
  }, 60_000);

  it("the reply to a contact form message, and the code to follow a return", async () => {
    const s = await store("ar");
    const to = `ask-${s.slug}@people.test`;
    const { rows } = await pool.query(`INSERT INTO notifications (account_id, kind, params) VALUES ($1, 'contactMessage', $2) RETURNING id`, [s.id, JSON.stringify({ name: "Sara", note: "Hi", email: to, lang: "en" })]);
    expect((await (await import("./customerMail")).replyToContact(s.id, String(rows[0].id), { message: "أهلا" })).status).toBe(200);
    inArabic((await mailTo(to))[0]);

    const buyer = `code-${s.slug}@people.test`;
    const so = await import("./storeOrders");
    await so.placeStoreOrder(s.slug, { lines: [{ id: 1, qty: 1 }], customer: { name: "Sara Test", phone: "0791112224", pay: "cash", email: buyer, city: "Amman", address: "Street 1", fulfil: "delivery" }, lang: "en" });
    await mailTo(buyer);
    const o = (await pool.query(`UPDATE store_orders SET lang = 'en' WHERE account_id = $1 RETURNING id, number`, [s.id])).rows[0];
    await new Promise((r) => setTimeout(r, 300));
    sent.length = 0;
    const { POST } = await import("@/app/api/public/store/[slug]/return/code/route");
    const host = "localhost:3999";
    const req = new NextRequest(`http://${host}/api/public/store/${s.slug}/return/code`, { method: "POST", headers: { host, origin: `http://${host}`, "content-type": "application/json", "x-forwarded-for": "10.9.0.1" }, body: JSON.stringify({ number: Number(o.number), lang: "en" }) });
    expect(await (await POST(req, { params: Promise.resolve({ slug: s.slug }) })).json()).toMatchObject({ result: "sent" });
    inArabic((await mailTo(buyer))[0]);
  }, 60_000);

  it("a basket's reminder", async () => {
    const { seal, emailKey } = await import("./crypto");
    for (const [language, kept] of [["ar", "en"], ["en", "ar"], ["both", "en"]] as const) {
      const s = await store(language);
      const to = `cart-${s.slug}@people.test`;
      await pool.query(`INSERT INTO store_cart_auto (account_id, enabled, first_hours, on_since) VALUES ($1, true, 1, now() - interval '9 days') ON CONFLICT (account_id) DO UPDATE SET enabled = true`, [s.id]);
      await pool.query(`INSERT INTO store_carts (account_id, key_hash, email, email_hash, lang, items, subtotal, updated_at) VALUES ($1, $2, $3, $4, $5, '[{"id":1,"name":"حقيبة","nameEn":"Bag","qty":1,"price":10}]', 10, now() - interval '3 hours')`, [s.id, `k${s.id}`, seal(to), emailKey(to), kept]);
      await (await import("./storeCarts")).sweepCartReminders();
      (language === "ar" ? inArabic : inEnglish)((await mailTo(to))[0]);
    }
  }, 60_000);

  it("its closed page, before it opens and while it is paused, and the invoice a customer opens", async () => {
    const { publicStore } = await import("./publicStore");
    const { invoiceForLink, invoiceToken } = await import("./invoiceEmails");
    const so = await import("./storeOrders");
    for (const [language, only, invoice] of [["ar", "ar", "ar"], ["en", "en", "en"], ["both", undefined, "ar"]] as const) {
      const s = await store(language);
      const lang = async () => { const x = await publicStore(s.slug); return [x?.status, (x as { onlyLang?: string }).onlyLang]; };
      const to = `inv-${s.slug}@people.test`;
      expect((await so.placeStoreOrder(s.slug, { lines: [{ id: 1, qty: 1 }], customer: { name: "Sara Test", phone: "0791112225", pay: "cash", email: to, city: "Amman", address: "Street 1", fulfil: "delivery" }, lang: "en" })).status).toBe(200);
      const order = String((await pool.query(`SELECT id FROM store_orders WHERE account_id = $1`, [s.id])).rows[0].id);
      const drawnIn = async () => { const v = await invoiceForLink(invoiceToken(s.id, order)); return "settings" in v ? v.settings.invoiceLang : v.why; };
      expect(await drawnIn()).toBe(invoice);
      /* other settings saved, no language chosen: still the store's; one he chose stays */
      await pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, 'seen-invoice', $2)`, [s.id, JSON.stringify({ invoiceLang: "", thanks: true })]);
      expect(await drawnIn()).toBe(invoice);
      await pool.query(`UPDATE store_data SET value = $2 WHERE account_id = $1 AND key = 'seen-invoice'`, [s.id, JSON.stringify({ invoiceLang: "ar" })]);
      expect(await drawnIn()).toBe("ar");

      await pool.query(`UPDATE shops SET paused = true WHERE account_id = $1`, [s.id]);
      expect(await lang()).toEqual(["paused", only]);
      /* never live: its language is in the draft */
      await pool.query(`UPDATE shops SET paused = false, published = false WHERE account_id = $1`, [s.id]);
      await pool.query(`UPDATE store_data SET key = 'seen-design-draft', value = $2 WHERE account_id = $1 AND key = 'seen-storefront'`, [s.id, JSON.stringify({ language })]);
      expect(await lang()).toEqual(["soon", only]);
    }
  }, 60_000);

  it("a reminder lists only what the store still sells, at today's price, and none goes when nothing is left", async () => {
    const { seal, emailKey } = await import("./crypto");
    const { sweepCartReminders } = await import("./storeCarts");
    const cart = async (items: object[]) => {
      const s = await store("en");
      const to = `sold-${s.slug}@people.test`;
      await pool.query(`INSERT INTO store_cart_auto (account_id, enabled, first_hours, on_since) VALUES ($1, true, 1, now() - interval '9 days') ON CONFLICT (account_id) DO UPDATE SET enabled = true`, [s.id]);
      await pool.query(`INSERT INTO store_carts (account_id, key_hash, email, email_hash, lang, items, subtotal, updated_at) VALUES ($1, $2, $3, $4, 'en', $5, 99, now() - interval '3 hours')`, [s.id, `s${s.id}`, seal(to), emailKey(to), JSON.stringify(items)]);
      return { s, to };
    };
    const reminders = async (id: string) => (await pool.query(`SELECT reminders, reminded_at FROM store_carts WHERE account_id = $1`, [id])).rows[0];
    /* the bag (10 today) and a cup that sold out; a cart of the cup and a deleted product */
    const some = await cart([{ id: 1, name: "حقيبة", nameEn: "Bag", qty: 1, price: 7 }, { id: 2, name: "كوب", nameEn: "Cup", qty: 1, price: 5 }]);
    const none = await cart([{ id: 2, name: "كوب", nameEn: "Cup", qty: 1, price: 5 }, { id: 9, name: "Gone", qty: 1, price: 3 }]);
    await sweepCartReminders();
    const { items, total } = ((await mailTo(some.to))[0] as unknown as { receipt: { items: { name: string; price?: string }[]; total: { value: string } } }).receipt;
    expect(items.map((x) => x.name.replace(/[\u2068\u2069]/g, ""))).toEqual(["Bag"]);
    expect([items[0].price, total.value]).toEqual([expect.stringMatching(/\b10\b/), expect.stringMatching(/\b10\b/)]);
    expect(await reminders(some.s.id)).toMatchObject({ reminders: 1 });
    expect(sent.some((m) => m.to === none.to)).toBe(false);
    /* not counted: it still goes if the cup is back in time */
    expect(await reminders(none.s.id)).toEqual({ reminders: 0, reminded_at: null });
  }, 60_000);
});
