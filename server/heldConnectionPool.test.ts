/* A checkout (server/storeOrders.ts placeStoreOrder) and a campaign's "Send now" (server/campaigns.ts startCampaign) each
   hold one pool connection for their transaction. Every read inside must go through it: one that asks the pool for a
   second (the store_english setting in storeLangOf, campaign_limits and campaign_tracking in startCampaign) waits for
   good once every connection is held the same way, so ten checkouts or starts at once stalled the whole server (r3 PR
   #47, the same as closing months in r2: server/closedMonthsPool.test.ts). Here the pool has ONE connection and refuses
   a second while it is held, as pg-pool would after its wait. No database: every query is answered by a stand-in. */
import { beforeEach, describe, expect, it, vi } from "vitest";

type Rows = { rows: Record<string, unknown>[]; rowCount?: number };
const seen = { second: [] as string[] };
const ACCOUNT = "990021";

/* the stand-in database: one open store (in English only, so the store's language is read), one draft email campaign
   and one customer who bought by email; nothing else */
const answer = async (sql: string): Promise<Rows> => {
  const s = sql.replace(/\s+/g, " ");
  if (/FROM platform_settings/.test(s) && /store_english/.test(s)) return { rows: [{ value: { on: true } }] };
  /* its plan has campaigns (a store with no plan has Basic's features: none) */
  if (s.includes("SELECT plan, plan_since")) return { rows: [{ plan: "pro" }] };
  if (/FROM shops WHERE lower\(slug\)/.test(s)) return { rows: [{ account_id: ACCOUNT, slug: "held-shop", status: "active", paused: false, published: true }] };
  if (/FROM shops s LEFT JOIN store_data/.test(s)) return { rows: [{ slug: "held-shop", name: "Held shop", status: "active", setup: null }] };
  if (/FROM store_data WHERE account_id = \$1 AND key IN \('seen-storefront'/.test(s)) return { rows: [{ key: "seen-storefront", value: JSON.stringify({ language: "en" }) }] };
  if (/FROM store_campaigns WHERE id = \$1 AND account_id = \$2 FOR UPDATE/.test(s))
    return { rows: [{ id: "7", channel: "email", status: "draft", subject: "Winter sale", heading: "Winter sale", body: "Everything 20% off this week.", button_label: "", button_url: "", audience: { who: "all", days: 0, minOrders: 0 }, created_at: new Date(), updated_at: new Date() }] };
  if (/count\(\*\)::int AS n FROM store_campaigns/.test(s)) return { rows: [{ n: 0 }] };
  if (/FROM store_orders WHERE account_id = \$1 AND customer_email IS NOT NULL/.test(s)) return { rows: [{ contact: "buyer@example.com", status: "delivered", created_at: new Date() }] };
  if (/^UPDATE store_campaigns SET status = 'sending'/.test(s.trim())) return { rows: [{ id: "7", channel: "email", status: "sending", subject: "Winter sale", body: "", audience: {}, recipients: 1, created_at: new Date(), updated_at: new Date(), started_at: new Date() }] };
  return { rows: [], rowCount: 0 };
};

/* a pool of one connection: pool.query or connect while it is held is the wait that never ends */
let held = false;
const pool = {
  idleCount: 0,
  connect: async () => {
    if (held) {
      seen.second.push("connect()");
      throw new Error("a second connection asked while the only one is held");
    }
    held = true;
    return { query: async (sql: string) => answer(sql), release: () => void (held = false) };
  },
  query: async (sql: string) => {
    if (held) {
      seen.second.push(sql.replace(/\s+/g, " ").trim().slice(0, 90));
      throw new Error("timeout exceeded when trying to connect");
    }
    return answer(sql);
  },
};

vi.mock("./db", () => ({ db: async () => pool }));
vi.mock("./email", async (orig) => ({ ...(await orig<typeof import("./email")>()), emailOn: () => true, sendEmail: async () => ({ ok: true }), sendEmailBatch: async () => [] }));

beforeEach(() => {
  seen.second = [];
  held = false;
});

describe("a transaction reads through its own connection, never a second one (r3 PR #47)", () => {
  it("a checkout in a store in English, with a pool of one connection, never asks for a second", async () => {
    const { placeStoreOrder } = await import("./storeOrders");
    /* no customer details: refused after the store's language, its delivery and its ways to pay are read in the transaction */
    const out = await placeStoreOrder("held-shop", { lines: [{ id: 1, qty: 1 }], customer: {}, lang: "ar" });
    expect(seen.second).toEqual([]);
    expect(out.status).not.toBe(500);
    expect(held).toBe(false);
  });

  it("starting a campaign, with a pool of one connection, never asks for a second", async () => {
    const { startCampaign } = await import("./campaigns");
    const out = await startCampaign(ACCOUNT, "7");
    expect(seen.second).toEqual([]);
    expect(out.status).toBe(200);
  });
});
