/* Writing to a store's customer through Bastah (server/customerMail.ts): «راسل العميل» on an order (POST
   /api/orders/<id>/email) and a reply to a contact-form message (POST /api/notifications/<id>/reply), against the real
   route handlers with a stand-in database, session and email sender. Each merchant reaches only his own order or
   message: another store's id answers "none" and nothing is sent. The customer's full address goes only to the email
   sender, never to the merchant's browser (GET /api/notifications). */
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SITE_HOST } from "@/components/siteAddress";

/* who is signed in: account "1" owns order 77 and contact-form message 9; account "2" has a store of its own and
   neither; null: signed out */
let me: { id: string; email: string; name: string; suspended?: boolean } | null = null;
vi.mock("@/server/auth", async (orig) => ({ ...(await orig<typeof import("@/server/auth")>()), currentAccount: async () => me }));

const sent: Record<string, unknown>[] = [];
vi.mock("@/server/email", async (orig) => ({
  ...(await orig<typeof import("@/server/email")>()),
  emailOn: () => true,
  sendEmail: async (e: Record<string, unknown>) => void sent.push(e),
}));
vi.mock("@/server/settings", () => ({ readSetting: async () => ({ perDay: 50 }) }));

vi.mock("@/server/db", () => ({
  db: async () => ({
    query: async (sql: string, values: unknown[] = []) => {
      if (sql.includes("FROM shops s")) return { rows: [{ slug: `store-${values[0]}`, name: `Store ${values[0]}`, status: "open", setup: null }] };
      if (sql.includes("FROM store_orders WHERE id = $1 AND account_id = $2"))
        return { rows: values[0] === "77" && values[1] === "1" ? [{ number: 1042, created_at: new Date(), items: [], subtotal: 10, discount: 0, delivery_fee: 0, total: 10, customer_name: "Sara", customer_email: "sara.k@gmail.com", lang: "en" }] : [] };
      if (sql.includes("SELECT params FROM notifications"))
        return { rows: values[0] === "9" && values[1] === "1" ? [{ params: { name: "Rami", subject: "ra***@x.jo", note: "Hi", email: "rami@x.jo", lang: "ar" } }] : [] };
      if (sql.startsWith("UPDATE notifications")) return { rows: values[1] === "1" ? [{ replied: 1 }] : [] };
      if (sql.includes("FROM notifications n"))
        return { rows: values[0] === "1" ? [{ id: 9, kind: "contactMessage", params: { name: "Rami", subject: "rami@x.jo", note: "Hi", email: "rami@x.jo", lang: "ar" }, ts: new Date(), read: false }] : [] };
      return { rows: [] };
    },
  }),
}));

const orderMail = await import("@/app/api/orders/[id]/email/route");
const reply = await import("@/app/api/notifications/[id]/reply/route");
const bell = await import("@/app/api/notifications/route");

const SITE = `https://${SITE_HOST}`;
const post = (path: string, body: unknown) =>
  new NextRequest(`${SITE}${path}`, { method: "POST", headers: { host: SITE_HOST, origin: SITE, "content-type": "application/json", "cf-connecting-ip": "40.0.0.1" }, body: JSON.stringify(body) });
const params = (id: string) => ({ params: Promise.resolve({ id }) });
const result = async (r: Response) => ({ status: r.status, body: (await r.json()) as Record<string, unknown> });

beforeEach(() => {
  sent.length = 0;
  me = null;
});

describe("«راسل العميل»: POST /api/orders/<id>/email", () => {
  const send = (id: string, body: unknown = { subject: "Your order", message: "It ships today." }) => orderMail.POST(post(`/api/orders/${id}/email`, body), params(id));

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
