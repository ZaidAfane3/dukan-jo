/* How often a store may send campaigns (owner, 22 Dec 2026): one campaign, then the next only after gapDays days, Diwan's
   number (platform setting campaign_limits, 3 to start). Against server/campaigns.ts with a stand-in database. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { blind } from "./crypto";
import { cleanSetting, SETTING_DEFAULTS } from "@/components/diwan/platformSettings";

const STORE = "7";
const A = "a@x.co";
const B = "b@x.co";
const hashOf = (email: string) => blind(`campaign-email:${STORE}:${email}`);
const DAY = 86_400_000;

/* the stand-in database: store 7 has two buyers, A and B; `lastAt` is when its last campaign that counts started;
   `limits` is Diwan's saved campaign_limits (null: never saved) */
let lastAt: number | null = null;
let limits: unknown = null;
let inserted: string[] = [];
let started: unknown[] | null = null;

const query = async (sql: string, values: unknown[] = []) => {
  /* one setting (readSetting) or several at once (readSettings: "Send now" reads its two through its own connection) */
  if (sql.includes("FROM platform_settings")) {
    const asked = ([] as unknown[]).concat(values[0]);
    return { rows: asked.includes("campaign_limits") && limits ? [{ key: "campaign_limits", value: limits }] : [] };
  }
  if (sql.includes("FROM store_orders")) return { rows: [A, B].map((e) => ({ contact: e, status: "delivered", created_at: new Date().toISOString() })) };
  if (sql.includes("FROM store_campaigns WHERE id = $1 AND account_id = $2 FOR UPDATE")) {
    return { rows: [{ id: "50", channel: "email", status: "draft", subject: "Hello", heading: "", body: "News", button_label: "", button_url: "", audience: {}, recipients: 0, sent: 0, failed: 0, skipped: 0, created_at: new Date(), updated_at: new Date() }] };
  }
  /* its plan has campaigns (a store with no plan has Basic's features: none) */
  if (sql.includes("SELECT plan, plan_since")) return { rows: [{ plan: "pro" }] };
  if (sql.includes("FROM shops s LEFT JOIN store_data")) return { rows: [{ slug: "shop", name: "Shop", status: "live", setup: null }] };
  if (sql.includes("AS next_at")) return { rows: [{ next_at: lastAt === null ? null : new Date(lastAt + Number(values[1]) * DAY) }] };
  if (sql.includes("INSERT INTO store_campaign_recipients")) {
    inserted.push(...(values[1] as string[]));
    return { rows: [], rowCount: (values[1] as string[]).length };
  }
  if (sql.includes("UPDATE store_campaigns SET status = 'sending'")) {
    started = values;
    return { rows: [{ id: "50", channel: "email", status: "sending", subject: "Hello", body: "News", audience: {}, recipients: values[2], created_at: new Date(), updated_at: new Date(), started_at: new Date() }] };
  }
  return { rows: [] };
};

vi.mock("@/server/db", () => ({
  db: async () => ({ query, connect: async () => ({ query, release: () => {} }) }),
}));
/* the shoppers' "no promotional messages" list: nobody on it here */
vi.mock("@/server/shoppers", async (orig) => ({
  ...(await orig<typeof import("@/server/shoppers")>()),
  shopperReady: async () => {},
  promoOffAmong: async () => new Set<string>(),
}));
/* email "set up", but nothing ever leaves */
vi.mock("@/server/email", async (orig) => ({
  ...(await orig<typeof import("@/server/email")>()),
  emailOn: () => true,
  sendEmail: async () => ({ ok: true }),
  sendEmailBatch: async () => ({ ok: true }),
}));

const { countAudience, startCampaign } = await import("./campaigns");
const EVERYONE = { who: "all" as const, days: 0, minOrders: 1 };

beforeEach(() => {
  lastAt = null;
  limits = null;
  inserted = [];
  started = null;
});

describe("Diwan's setting", () => {
  it("starts at one campaign every 3 days; what is not a whole number of days, 1 or more, is refused", () => {
    expect(SETTING_DEFAULTS.campaign_limits).toEqual({ gapDays: 3 });
    expect(cleanSetting("campaign_limits", { gapDays: 7 })).toEqual({ gapDays: 7 });
    /* one saved with the older campaigns a day keeps its days alone */
    expect(cleanSetting("campaign_limits", { perDay: 3, gapDays: 5 })).toEqual({ gapDays: 5 });
    expect(cleanSetting("campaign_limits", {})).toEqual({ gapDays: 3 });
    for (const gapDays of [0, 2.5, -1, 999]) expect(cleanSetting("campaign_limits", { gapDays })).toBeNull();
  });
});

describe("the count before sending", () => {
  it("is everyone the filters match, whenever the last campaign went", async () => {
    lastAt = Date.now() - DAY;
    expect(await countAudience(STORE, "email", EVERYONE)).toEqual({ count: 2 });
  });
});

describe("what is sent is what was confirmed", () => {
  const was = { channel: "email", subject: "Hello", heading: "", body: "News", buttonLabel: "", buttonUrl: "", audience: EVERYONE };
  it("starts the draft with the words and audience the merchant confirmed", async () => {
    expect((await startCampaign(STORE, "50", was)).status).toBe(200);
  });
  it("another tab saved other words or filters since: nothing starts, and the draft comes back as it is now", async () => {
    for (const change of [{ subject: "Hi" }, { heading: "New" }, { body: "Old news" }, { buttonUrl: "https://x" }, { audience: { ...EVERYONE, who: "buyers" } }]) {
      expect(await startCampaign(STORE, "50", { ...was, ...change })).toMatchObject({ status: 409, body: { result: "changed", campaign: { id: "50", subject: "Hello", body: "News" } } });
    }
    expect((await startCampaign(STORE, "50", null)).status).toBe(409);
    expect(inserted).toEqual([]);
    expect(started).toBeNull();
  });
});

describe("Send now", () => {
  it("the first campaign goes to everyone", async () => {
    expect((await startCampaign(STORE, "50")).status).toBe(200);
    expect(inserted.sort()).toEqual([hashOf(A), hashOf(B)].sort());
    expect(started?.[2]).toBe(2);
  });

  it("within the days after the last one: refused, with when the next may go, nothing queued", async () => {
    lastAt = Date.now() - 2 * DAY;
    expect(await startCampaign(STORE, "50")).toEqual({ status: 429, body: { result: "too-soon", gapDays: 3, nextAt: new Date(lastAt + 3 * DAY).toISOString() } });
    expect(inserted).toEqual([]);
    expect(started).toBeNull();
  });

  it("after them it goes again", async () => {
    lastAt = Date.now() - 3.01 * DAY;
    expect((await startCampaign(STORE, "50")).status).toBe(200);
  });

  it("the days are Diwan's", async () => {
    lastAt = Date.now() - 2 * DAY;
    limits = { gapDays: 1 };
    expect((await startCampaign(STORE, "50")).status).toBe(200);
    lastAt = Date.now() - 5 * DAY;
    limits = { gapDays: 7 };
    expect((await startCampaign(STORE, "50")).status).toBe(429);
  });
});
