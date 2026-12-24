/* Users without permission trying restricted actions, against the real route handlers with a stand-in database: a
   merchant's routes signed out or from another site, Diwan's routes without a staff session or before its 2-step code,
   and a store's public contact form (other site, too big, broken body, unknown store, bad fields, too many). */
import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { SITE_HOST } from "@/components/siteAddress";

/* the stand-in database: a store called "real-store" exists (account 1); a staff session "half" has not passed its
   2-step code; nothing else exists */
const asked: string[] = [];
vi.mock("@/server/db", () => ({
  db: async () => ({
    query: async (sql: string, values: unknown[] = []) => {
      asked.push(sql);
      if (sql.includes("FROM shops WHERE lower(slug)")) return { rows: values[0] === "real-store" ? [{ account_id: "1" }] : [] };
      if (sql.includes("FROM staff_sessions")) return { rows: [{ id: 5, email: "s@b.co", name: "S", role: "owner", verified: false, stale: false }] };
      return { rows: [] };
    },
  }),
}));

const orders = await import("@/app/api/orders/route");
const order = await import("@/app/api/orders/[id]/route");
const diwanSettings = await import("@/app/api/diwan/settings/route");
const contact = await import("@/app/api/public/store/[slug]/contact/route");

const SITE = `https://${SITE_HOST}`;
function request(path: string, o: { method?: string; origin?: string; cookie?: string; body?: string; ip?: string; length?: string } = {}) {
  const headers = new Headers({ host: SITE_HOST, "cf-connecting-ip": o.ip ?? "30.0.0.1" });
  if (o.origin) headers.set("origin", o.origin);
  if (o.cookie) headers.set("cookie", o.cookie);
  if (o.body !== undefined) headers.set("content-type", "application/json");
  if (o.length) headers.set("content-length", o.length);
  return new NextRequest(`${SITE}${path}`, { method: o.method ?? "GET", headers, body: o.body });
}
const result = async (r: Response) => ({ status: r.status, body: (await r.json()) as Record<string, unknown> });
const params = <T extends Record<string, string>>(p: T) => ({ params: Promise.resolve(p) });

describe("a merchant's routes", () => {
  it("signed out: 401, nothing read", async () => {
    expect(await result(await orders.GET(request("/api/orders")))).toEqual({ status: 401, body: { result: "none" } });
  });

  it("a made-up or too long session cookie: still signed out", async () => {
    expect((await orders.GET(request("/api/orders", { cookie: "bastah-session=made-up" }))).status).toBe(401);
    expect((await orders.GET(request("/api/orders", { cookie: `bastah-session=${"x".repeat(5000)}` }))).status).toBe(401);
  });

  it("a change from another site (CSRF) is refused before the session is even read", async () => {
    const n = asked.length;
    const r = await order.PATCH(request("/api/orders/5", { method: "PATCH", origin: "https://evil.com", body: "{}" }), params({ id: "5" }));
    expect(await result(r)).toEqual({ status: 403, body: { result: "forbidden" } });
    expect(asked.length).toBe(n);
  });

  it("a change with no Origin header at all is refused too", async () => {
    const r = await order.PATCH(request("/api/orders/5", { method: "PATCH", body: "{}" }), params({ id: "5" }));
    expect(r.status).toBe(403);
  });
});

describe("Diwan's routes", () => {
  it("no staff session: 401", async () => {
    expect(await result(await diwanSettings.GET(request("/api/diwan/settings"), params({})))).toEqual({ status: 401, body: { result: "signed-out" } });
  });
  it("signed in but the 2-step code not given yet: 401", async () => {
    const n = asked.length;
    expect((await diwanSettings.GET(request("/api/diwan/settings", { cookie: "bastah-diwan=half" }), params({}))).status).toBe(401);
    /* the session was really looked up (and found half signed in) */
    expect(asked.slice(n).some((s) => s.includes("FROM staff_sessions"))).toBe(true);
  });
  it("a settings change from another site: 403", async () => {
    expect((await diwanSettings.PUT(request("/api/diwan/settings", { method: "PUT", origin: "https://evil.com", body: "{}" }), params({}))).status).toBe(403);
  });
});

describe("a store's public contact form", () => {
  const send = (o: { origin?: string; body?: string; ip?: string; length?: string; slug?: string }) =>
    contact.POST(request(`/api/public/store/${o.slug ?? "real-store"}/contact`, { method: "POST", origin: "origin" in o ? o.origin : SITE, body: o.body ?? "{}", ip: o.ip, length: o.length }), params({ slug: o.slug ?? "real-store" }));

  it("from another site, or with no Origin: 403", async () => {
    expect((await send({ origin: "https://evil.com", ip: "31.0.0.1" })).status).toBe(403);
    expect((await send({ origin: undefined, ip: "31.0.0.2" })).status).toBe(403);
  });

  it("a body that is too big: 413, and one that is not JSON is refused", async () => {
    expect((await send({ body: JSON.stringify({ message: "x".repeat(10_000) }), ip: "31.0.0.3" })).status).toBe(413);
    expect((await send({ body: "1", ip: "31.0.0.3", length: "999999" })).status).toBe(413);
    const broken = await send({ body: "{not json", ip: "31.0.0.4" });
    expect(broken.status).toBeGreaterThanOrEqual(400);
    expect(broken.status).toBeLessThan(500);
  });

  it("a store nobody has: 404", async () => {
    expect(await result(await send({ slug: "no-such-store", ip: "31.0.0.5" }))).toEqual({ status: 404, body: { result: "none" } });
  });

  it("empty, wrong-typed or malicious fields: 400 with the fields, nothing stored", async () => {
    const r = await result(await send({ body: JSON.stringify({ name: "   ", email: "<script>@x", phone: "call me", message: "​" }), ip: "31.0.0.6" }));
    expect(r).toEqual({ status: 400, body: { result: "invalid", fields: ["name", "email", "phone", "message"] } });
    const t = await result(await send({ body: JSON.stringify({ name: 5, email: ["a@b.co"], message: {} }), ip: "31.0.0.7" }));
    /* a non-text email is refused by the form check (server/forms.ts) as a bad "email" before the old "way" check runs;
       the store page never sends one, and it reads both words as the email box */
    expect(t).toEqual({ status: 400, body: { result: "invalid", fields: ["name", "email", "message"] } });
    expect(asked.some((s) => s.includes("INSERT"))).toBe(false);
  });

  it("the 6th message from one visitor in 15 minutes: 429", async () => {
    for (let i = 0; i < 5; i++) await send({ ip: "31.0.0.8" });
    expect(await result(await send({ ip: "31.0.0.8" }))).toEqual({ status: 429, body: { result: "slow-down" } });
  });
});

describe("a page the middleware keeps closed", () => {
  const at = async (path: string, cookie?: string) => (await import("@/middleware")).middleware(request(path, { cookie }));

  it("the dashboard: open with a session's cookie or a guest's mark, else he is sent to sign in", async () => {
    const sentTo = async (cookie?: string) => (await at("/dashboard", cookie))?.headers.get("location") ?? "";
    for (const c of ["bastah-session=tok", "bastah-guest=1"]) expect(await sentTo(c), c).toBe("");
    for (const c of [undefined, "bastah-session=", "bastah-guest=", "dukkan-session=tok"]) expect(await sentTo(c), c).toMatch(/signup/);
  });

  it("a staff page of the original theme: not found without a staff cookie", async () => {
    const status = async (cookie?: string) => (await at("/store?original=1", cookie))?.status ?? 200;
    expect(await status("bastah-diwan=tok")).not.toBe(404);
    expect(await status()).toBe(404);
  });
});
