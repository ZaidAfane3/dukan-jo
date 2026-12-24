/* The ceiling per account over a merchant's routes (server/auth.ts accountBusy), against the real route handlers with a
   stand-in database: every signed-in read counts on it whatever wrapper it has, one account's calls never hold back
   another's, reads and changes are counted apart, and neither the session question nor loading the store is stopped by it. */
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
      if (sql.includes("store_rev")) return { rows: [{ key: null, value: null, rev: 0 }] };
      return { rows: [], rowCount: 0 };
    },
  }),
}));

const { accountBusy, MERCHANT_CALLS } = await import("@/server/auth");
const documents = await import("@/app/api/documents/route");
const file = await import("@/app/api/documents/[id]/file/route");
const wallet = await import("@/app/api/wallet/route");
const account = await import("@/app/api/account/route");
const accountEmail = await import("@/app/api/account/email/route");
const twoStep = await import("@/app/api/auth/totp/setup/route");
const prefs = await import("@/app/api/notification-prefs/route");
const access = await import("@/app/api/themes/access/route");
const catalog = await import("@/app/api/themes/catalog/route");
const badges = await import("@/app/api/badges/route");
const me = await import("@/app/api/auth/me/route");
const store = await import("@/app/api/store/kinds/route");

type Get = (req: NextRequest, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;
const get = (route: { GET: unknown }) =>
  (route.GET as Get)(new NextRequest(`https://${SITE_HOST}/api/x?of=goal`, { headers: { host: SITE_HOST, cookie: "bastah-session=good", "cf-connecting-ip": "40.0.0.1" } }), { params: Promise.resolve({ id: "a".repeat(64) }) });
/* a change that finds nothing to do: his courier's name, with no file waiting */
const change = () =>
  documents.PUT(new NextRequest(`https://${SITE_HOST}/api/documents`, { method: "PUT", body: JSON.stringify({ partner: "Sami", partnerKind: 0 }), headers: { host: SITE_HOST, origin: `https://${SITE_HOST}`, "sec-fetch-site": "same-origin", "content-type": "application/json", cookie: "bastah-session=good", "cf-connecting-ip": "40.0.0.1" } }));
const use = (account: number, n: number, method = "GET") => {
  for (let i = 0; i < n; i++) accountBusy(String(account), { method });
};
const { reads, changes } = MERCHANT_CALLS;

const READS = { documents, file, wallet, account, accountEmail, twoStep, prefs, access, catalog, badges };

it.each(Object.entries(READS))("%s: over the ceiling answers 429 slow-down and reads nothing more", async (_name, route) => {
  id++;
  use(id, reads);
  const n = asked.length;
  const r = await get(route);
  expect(r.status).toBe(429);
  expect(await r.json()).toEqual({ result: "slow-down" });
  expect(asked.slice(n).every((s) => /sessions/.test(s))).toBe(true);
});

it("the last call under the ceiling still answers, and another account is not held back", async () => {
  id++;
  use(id, reads - 1);
  expect((await get(documents)).status).toBe(200);
  expect((await get(documents)).status).toBe(429);
  id++;
  expect((await get(documents)).status).toBe(200);
});

it("over the ceiling he is still signed in, and his store still loads until its own count is used", async () => {
  id++;
  use(id, reads + 100);
  expect((await get(me)).status).toBe(200);
  for (let i = 0; i < 600; i++) expect((await get(store)).status).toBe(200);
  expect((await get(store)).status).toBe(429);
  expect((await get(me)).status).toBe(200);
});

it("two people opening pages all the time are never stopped, and still save", async () => {
  id++;
  /* a page every 5 seconds each for 10 minutes, 10 reads a page */
  for (let i = 0; i < 2 * 120 * 10; i++) if ((await get(documents)).status !== 200) throw new Error(`stopped at read ${i + 1}`);
  expect((await change()).status).toBe(200);
}, 60_000);

it("a flood of changes is stopped at its own ceiling, and he can still read", async () => {
  id++;
  use(id, changes - 1, "PUT");
  expect((await change()).status).toBe(200);
  expect((await change()).status).toBe(429);
  expect((await get(documents)).status).toBe(200);
});
