/* The ceiling per account over a merchant's routes (server/auth.ts accountBusy), against the real route handlers with a
   stand-in database: every signed-in read counts on it whatever wrapper it has, one account's calls never hold back
   another's, and neither the session question nor loading the store is stopped by it. */
import { NextRequest } from "next/server";
import { expect, it, vi } from "vitest";
import { SITE_HOST } from "@/components/siteAddress";

/* each test signs in as an account of its own */
let id = 0;
const asked: string[] = [];
vi.mock("@/server/db", () => ({
  db: async () => ({
    query: async (sql: string) => {
      asked.push(sql);
      if (sql.includes("FROM sessions s JOIN accounts")) return { rows: [{ id, email: `a${id}@b.co`, name: "S", phone: "", totp_on: false, pending_totp: false, stale: false, suspended: false }] };
      if (sql.includes("MAX(id)")) return { rows: [{ rev: 0 }] };
      return { rows: [], rowCount: 0 };
    },
  }),
}));

const { accountBusy } = await import("@/server/auth");
const documents = await import("@/app/api/documents/route");
const file = await import("@/app/api/documents/[id]/file/route");
const wallet = await import("@/app/api/wallet/route");
const account = await import("@/app/api/account/route");
const accountEmail = await import("@/app/api/account/email/route");
const twoStep = await import("@/app/api/auth/totp/setup/route");
const prefs = await import("@/app/api/notification-prefs/route");
const deletions = await import("@/app/api/order-deletions/route");
const access = await import("@/app/api/themes/access/route");
const catalog = await import("@/app/api/themes/catalog/route");
const badges = await import("@/app/api/badges/route");
const me = await import("@/app/api/auth/me/route");
const store = await import("@/app/api/store/route");

type Get = (req: NextRequest, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;
const get = (route: { GET: unknown }) =>
  (route.GET as Get)(new NextRequest(`https://${SITE_HOST}/api/x`, { headers: { host: SITE_HOST, cookie: "bastah-session=good", "cf-connecting-ip": "40.0.0.1" } }), { params: Promise.resolve({ id: "a".repeat(64) }) });
const use = (account: number, n: number) => {
  for (let i = 0; i < n; i++) accountBusy(String(account));
};

const READS = { documents, file, wallet, account, accountEmail, twoStep, prefs, deletions, access, catalog, badges };

it.each(Object.entries(READS))("%s: over the ceiling answers 429 slow-down and reads nothing more", async (_name, route) => {
  id++;
  use(id, 600);
  const n = asked.length;
  const r = await get(route);
  expect(r.status).toBe(429);
  expect(await r.json()).toEqual({ result: "slow-down" });
  expect(asked.slice(n).every((s) => /sessions/.test(s))).toBe(true);
});

it("the last call under the ceiling still answers, and another account is not held back", async () => {
  id++;
  use(id, 599);
  expect((await get(documents)).status).toBe(200);
  expect((await get(documents)).status).toBe(429);
  id++;
  expect((await get(documents)).status).toBe(200);
});

it("over the ceiling he is still signed in, and his store still loads until its own count is used", async () => {
  id++;
  use(id, 700);
  expect((await get(me)).status).toBe(200);
  for (let i = 0; i < 600; i++) expect((await get(store)).status).toBe(200);
  expect((await get(store)).status).toBe(429);
  expect((await get(me)).status).toBe(200);
});
