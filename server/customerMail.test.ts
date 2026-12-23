/* Writing to a store's customer through Bastah (server/customerMail.ts): «راسل العميل» on an order (POST
   /api/orders/<id>/email) and a reply to a contact-form message (POST /api/notifications/<id>/reply), against the real
   route handlers with a stand-in database, session and email sender. Each merchant reaches only his own order or
   message: another store's id answers "none" and nothing is sent. The customer's full address goes only to the email
   sender, never to the merchant's browser (GET /api/notifications). */
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SITE_HOST } from "@/components/siteAddress";
import { open } from "./crypto";

/* who is signed in: account "1" owns order 77 and contact-form message 9; account "2" has a store of its own and
   neither; null: signed out */
let me: { id: string; email: string; name: string; suspended?: boolean } | null = null;
/* the store's daily places taken and given back (server/auth.ts reserveTry, counted for the test) */
let taken = 0;
let givenBack = 0;
vi.mock("@/server/auth", async (orig) => {
  const real = await orig<typeof import("@/server/auth")>();
  return {
    ...real,
    currentAccount: async () => me,
    reserveTry: (key: string, max: number, minutes: number) => {
      const b = real.reserveTry(key, max, minutes);
      if (b && key.startsWith("customer-mail-shop:")) taken++;
      return b && (() => (key.startsWith("customer-mail-shop:") && givenBack++, b()));
    },
  };
});

const answers = new Map<unknown, unknown>();
const sent: Record<string, unknown>[] = [];
/* a contact message's replies claimed and given back (UPDATE notifications) */
let claimed = 0;
let unclaimed = 0;
const keys: (string | undefined)[] = [];
/* what Resend does: throws "(409)" for a key it already has (its answer lost on the way back), never answers (maybe
   sent), its own error after taking it (500: maybe sent), or refuses it (422: nothing sent) */
let resend: "ok" | "409" | "timeout" | "500" | "422" = "ok";
vi.mock("@/server/email", async (orig) => ({
  ...(await orig<typeof import("@/server/email")>()),
  emailOn: () => true,
  sendEmail: async (e: Record<string, unknown>, o: { key?: string } = {}) => {
    keys.push(o.key);
    if (resend === "409" || resend === "422") throw new Error(`Resend refused the email (${resend})`);
    if (resend === "500") throw new Error("Resend refused the email (500)");
    sent.push(e);
    if (resend === "timeout") throw new Error("The operation was aborted due to timeout");
  },
}));
vi.mock("@/server/settings", () => ({ readSetting: async () => ({ perDay: 50 }) }));

vi.mock("@/server/db", () => ({
  db: async () => ({
    query: async (sql: string, values: unknown[] = []) => {
      /* the answers kept under their keys (server/onceKey.ts) */
      if (sql.startsWith("SELECT status, body FROM request_answers")) return { rows: answers.has(values[0]) ? [answers.get(values[0])] : [] };
      if (sql.startsWith("INSERT INTO request_answers")) return answers.set(values[0], { status: values[1], body: open(String(values[2])) }), { rows: [] };
      if (sql.includes("FROM shops s")) return { rows: [{ slug: `store-${values[0]}`, name: `Store ${values[0]}`, status: "open", setup: null }] };
      if (sql.includes("FROM store_orders WHERE id = $1 AND account_id = $2"))
        return { rows: values[0] === "77" && values[1] === "1" ? [{ number: 1042, created_at: new Date(), items: [], subtotal: 10, discount: 0, delivery_fee: 0, total: 10, customer_name: "Sara", customer_email: "sara.k@gmail.com", lang: "en" }] : [] };
      if (sql.includes("SELECT params FROM notifications"))
        return { rows: values[0] === "9" && values[1] === "1" ? [{ params: { name: "Rami", subject: "ra***@x.jo", note: "Hi", email: "rami@x.jo", lang: "ar" } }] : [] };
      if (sql.startsWith("UPDATE notifications")) {
        if (sql.includes("GREATEST")) unclaimed++;
        else if (values[1] === "1") claimed++;
        return { rows: values[1] === "1" ? [{ replied: claimed }] : [] };
      }
      if (sql.includes("FROM notifications n WHERE n.id = $1 AND n.account_id = $2"))
        return { rows: values[0] === "9" && values[1] === "1" ? [{ id: 9, kind: "contactMessage", params: { name: "Rami", subject: "rami@x.jo", note: "Hi", email: "rami@x.jo", lang: "ar" }, ts: new Date(), read: true }] : [] };
      if (sql.includes("FROM notifications n"))
        return { rows: values[0] === "1" ? [{ id: 9, kind: "contactMessage", params: { name: "Rami", subject: "rami@x.jo", note: "Hi", email: "rami@x.jo", lang: "ar" }, ts: new Date(), read: false }] : [] };
      return { rows: [] };
    },
  }),
}));

const { forgetTries } = await import("@/server/auth");
const orderMail = await import("@/app/api/orders/[id]/email/route");
const reply = await import("@/app/api/notifications/[id]/reply/route");
const bell = await import("@/app/api/notifications/route");
const one = await import("@/app/api/notifications/[id]/route");

const SITE = `https://${SITE_HOST}`;
/* `key`: the key the page sends with it (components/sendChange.ts) */
const post = (path: string, { key, ...body }: { key?: string } & Record<string, unknown>) =>
  new NextRequest(`${SITE}${path}`, { method: "POST", headers: { host: SITE_HOST, origin: SITE, "content-type": "application/json", "cf-connecting-ip": "40.0.0.1", ...(key ? { "x-request-key": key } : {}) }, body: JSON.stringify(body) });
const params = (id: string) => ({ params: Promise.resolve({ id }) });
const result = async (r: Response) => ({ status: r.status, body: (await r.json()) as Record<string, unknown> });

beforeEach(() => {
  sent.length = 0;
  keys.length = 0;
  resend = "ok";
  me = null;
  taken = givenBack = claimed = unclaimed = 0;
  /* the few-a-minute limit per account, so each test starts with it fresh */
  forgetTries("customer-mail:1");
});

describe("«راسل العميل»: POST /api/orders/<id>/email", () => {
  const send = (id: string, body: Record<string, unknown> = { subject: "Your order", message: "It ships today." }) => orderMail.POST(post(`/api/orders/${id}/email`, body), params(id));

  it("signed out: 401, nothing sent", async () => {
    expect((await send("77")).status).toBe(401);
    expect(sent).toHaveLength(0);
  });

  it("another store's order: 404 as one that does not exist, nothing sent", async () => {
    me = { id: "2", email: "two@b.co", name: "Two" };
    expect(await result(await send("77"))).toEqual({ status: 404, body: { result: "none" } });
    expect(sent).toHaveLength(0);
  });

  it("his own order: sent by Bastah to the customer's full address, under the store's name, with no Reply-To", async () => {
    me = { id: "1", email: "one@b.co", name: "One" };
    expect(await result(await send("77"))).toEqual({ status: 200, body: { result: "ok" } });
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ to: "sara.k@gmail.com", subject: "Your order", text: "It ships today.", sender: "Store 1", lang: "en" });
    expect(sent[0]).not.toHaveProperty("replyTo");
  });

  it("no subject or message: 400 with the fields", async () => {
    me = { id: "1", email: "one@b.co", name: "One" };
    expect(await result(await send("77", { subject: "  ", message: "" }))).toEqual({ status: 400, body: { result: "invalid", fields: ["subject", "message"] } });
  });

  it("a suspended store sends nothing: 423", async () => {
    me = { id: "1", email: "one@b.co", name: "One", suspended: true };
    expect((await send("77")).status).toBe(423);
    expect(sent).toHaveLength(0);
  });
});

describe("a reply to a contact-form message: POST /api/notifications/<id>/reply", () => {
  const send = (id: string) => reply.POST(post(`/api/notifications/${id}/reply`, { message: "Yes, we deliver to Irbid." }), params(id));

  it("another store's message: 404 as one that does not exist, nothing sent", async () => {
    me = { id: "2", email: "two@b.co", name: "Two" };
    expect(await result(await send("9"))).toEqual({ status: 404, body: { result: "none" } });
    expect(sent).toHaveLength(0);
  });

  it("his own message: sent to the visitor's own address, in the visitor's language, with no Reply-To", async () => {
    me = { id: "1", email: "one@b.co", name: "One" };
    expect(await result(await send("9"))).toEqual({ status: 200, body: { result: "ok", replied: 1 } });
    expect(sent[0]).toMatchObject({ to: "rami@x.jo", text: "Yes, we deliver to Irbid.", sender: "Store 1", lang: "ar" });
    expect(sent[0]).not.toHaveProperty("replyTo");
  });
});

describe("the bell never gives the merchant a visitor's full address", () => {
  it("GET /api/notifications: the email masked, the kept address and language left out, canReply instead", async () => {
    me = { id: "1", email: "one@b.co", name: "One" };
    const r = await bell.GET(new NextRequest(`${SITE}/api/notifications`, { headers: { host: SITE_HOST } }));
    const text = JSON.stringify(await r.json());
    expect(text).not.toContain("rami@x.jo");
    expect(text).toContain("ra***@x.jo");
    expect(text).toContain('"canReply":true');
  });
});

describe("sent once: the page's key for the message", () => {
  const KEY = "3f2a9c1e-7b4d-4e1a-9c2b-5d6e7f8a9b0c";
  const body = { subject: "Your order", message: "It ships today.", key: KEY };
  const send = (b: Record<string, unknown> = body) => orderMail.POST(post("/api/orders/77/email", b), params("77"));

  it("Send pressed again with the same key after the answer got lost: the first answer, nothing sent again", async () => {
    me = { id: "1", email: "one@b.co", name: "One" };
    expect((await send()).status).toBe(200);
    expect(await result(await send())).toEqual({ status: 200, body: { result: "ok" } });
    expect(sent).toHaveLength(1);
    /* Resend gets it under a key of this account, this order and the page's key */
    expect(keys).toEqual([`customer-mail:1:order:77:${KEY}`]);
  });

  it("Resend's wait ran out (maybe sent): \"unsure\", the place kept; Send again: the same Resend key and place, its 409 counts as sent", async () => {
    me = { id: "1", email: "one@b.co", name: "One" };
    const b = { ...body, key: "a1b2c3d4e5f6a7b8c9d0" };
    resend = "timeout";
    expect(await result(await send(b))).toEqual({ status: 503, body: { result: "unsure" } });
    expect([taken, givenBack]).toEqual([1, 0]);
    resend = "409";
    expect(await result(await send(b))).toEqual({ status: 200, body: { result: "ok" } });
    expect(keys).toEqual(["customer-mail:1:order:77:a1b2c3d4e5f6a7b8c9d0", "customer-mail:1:order:77:a1b2c3d4e5f6a7b8c9d0"]);
    expect(sent).toHaveLength(1);
    /* one place for the one message, never a second */
    expect([taken, givenBack]).toEqual([1, 0]);
  });

  it("Resend's own error (5xx) is \"unsure\" too; a refusal (4xx) is \"failed\" and gives the place back", async () => {
    me = { id: "1", email: "one@b.co", name: "One" };
    resend = "500";
    expect(await result(await send({ ...body, key: "b1b2c3d4e5f6a7b8c9d0" }))).toEqual({ status: 503, body: { result: "unsure" } });
    expect(givenBack).toBe(0);
    resend = "422";
    expect(await result(await send({ ...body, key: "c1b2c3d4e5f6a7b8c9d0" }))).toEqual({ status: 503, body: { result: "failed" } });
    expect([taken, givenBack]).toEqual([2, 1]);
  });

  it("an unsure reply keeps its count on the message (never a 4th reply); Send again uses it, a refusal then gives both back", async () => {
    me = { id: "1", email: "one@b.co", name: "One" };
    const again = (k: string) => reply.POST(post("/api/notifications/9/reply", { message: "Yes", key: k }), params("9"));
    resend = "timeout";
    expect(await result(await again("d1b2c3d4e5f6a7b8c9d0"))).toEqual({ status: 503, body: { result: "unsure" } });
    expect([claimed, unclaimed, taken, givenBack]).toEqual([1, 0, 1, 0]);
    /* Send again, same words: no new claim or place */
    resend = "500";
    expect(await result(await again("d1b2c3d4e5f6a7b8c9d0"))).toEqual({ status: 503, body: { result: "unsure" } });
    expect([claimed, taken]).toEqual([1, 1]);
    resend = "ok";
    expect(await result(await again("d1b2c3d4e5f6a7b8c9d0"))).toEqual({ status: 200, body: { result: "ok", replied: 1 } });
    expect([claimed, unclaimed, taken, givenBack]).toEqual([1, 0, 1, 0]);
    /* another reply refused outright: its claim and place go back */
    resend = "422";
    expect(await result(await again("e1b2c3d4e5f6a7b8c9d0"))).toEqual({ status: 503, body: { result: "failed" } });
    expect([claimed, unclaimed, taken, givenBack]).toEqual([2, 1, 2, 1]);
  });

  it("a reply goes under its own key; no key (an older page): sent as before, with none", async () => {
    me = { id: "1", email: "one@b.co", name: "One" };
    expect((await reply.POST(post("/api/notifications/9/reply", { message: "Yes", key: KEY }), params("9"))).status).toBe(200);
    expect(keys[0]).toBe(`customer-mail:1:reply:9:${KEY}`);
    expect((await send({ subject: "S", message: "M" })).status).toBe(200);
    expect(keys[1]).toBeUndefined();
  });
});

describe("GET /api/notifications/<id>: one contact message for its email's «Reply in Bastah» link", () => {
  const get = (id: string) => one.GET(new NextRequest(`${SITE}/api/notifications/${id}`, { headers: { host: SITE_HOST } }), params(id));

  it("his own message: as the bell shows it, the address masked and the kept one left out", async () => {
    me = { id: "1", email: "one@b.co", name: "One" };
    const r = await result(await get("9"));
    expect(r.status).toBe(200);
    expect(r.body.item).toMatchObject({ id: "9", kind: "contactMessage", read: true, params: { name: "Rami", subject: "ra***@x.jo", canReply: true } });
    expect(JSON.stringify(r.body)).not.toContain("rami@x.jo");
    expect(JSON.stringify(r.body)).not.toContain('"lang"');
  });

  it("another account's, a made-up id, or signed out: nothing", async () => {
    me = { id: "2", email: "two@b.co", name: "Two" };
    expect(await result(await get("9"))).toEqual({ status: 404, body: { result: "none" } });
    expect((await get("abc")).status).toBe(404);
    me = null;
    expect((await get("9")).status).toBe(401);
  });
});
