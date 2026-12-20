/* The anti-spam limit on store campaigns (owner, 19 Dec 2026): a customer gets at most one of the same store's
   campaigns every gapDays days, and a store starts at most perDay campaigns a day; both are Diwan's (platform setting
   campaign_limits, 3 and 3 to start). Against server/campaigns.ts with a stand-in database: the count before sending
   and "Send now" leave out whoever one of the store's campaigns reached within the gap, and count them. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { blind } from "./crypto";
import { cleanSetting, SETTING_DEFAULTS } from "@/components/diwan/platformSettings";

const STORE = "7";
const A = "a@x.co";
const B = "b@x.co";
const hashOf = (email: string) => blind(`campaign-email:${STORE}:${email}`);
const DAY = 86_400_000;

/* the stand-in database: store 7 has two buyers, A and B; `reached` is who got which of its campaigns when;
   `limits` is Diwan's saved campaign_limits (null: never saved) */
let reached: { hash: string; at: number; status: string }[] = [];
let limits: unknown = null;
let usedToday = 0;
let inserted: string[] = [];
let started: unknown[] | null = null;

const query = async (sql: string, values: unknown[] = []) => {
  /* one setting (readSetting) or several at once (readSettings: "Send now" reads its two through its own connection) */
  if (sql.includes("FROM platform_settings")) {
    const asked = ([] as unknown[]).concat(values[0]);
    return { rows: asked.includes("campaign_limits") && limits ? [{ key: "campaign_limits", value: limits }] : [] };
  }
  if (sql.includes("FROM store_orders")) return { rows: [A, B].map((e) => ({ contact: e, status: "delivered", created_at: new Date().toISOString() })) };
  if (sql.includes("FROM store_campaign_recipients r JOIN store_campaigns c")) {
    const days = Number(values[1]);
    const since = Date.now() - days * DAY;
    return { rows: reached.filter((r) => r.at > since && ["waiting", "sending", "sent"].includes(r.status)).map((r) => ({ contact_hash: r.hash })) };
  }
  if (sql.includes("FROM store_campaigns WHERE id = $1 AND account_id = $2 FOR UPDATE")) {
    return { rows: [{ id: "50", channel: "email", status: "draft", subject: "Hello", heading: "", body: "News", button_label: "", button_url: "", audience: {}, recipients: 0, sent: 0, failed: 0, skipped: 0, too_soon: 0, created_at: new Date(), updated_at: new Date() }] };
  }
  if (sql.includes("FROM shops s LEFT JOIN store_data")) return { rows: [{ slug: "shop", name: "Shop", status: "live", setup: null }] };
  if (sql.includes("count(*)::int AS n FROM store_campaigns")) return { rows: [{ n: usedToday }] };
  if (sql.includes("INSERT INTO store_campaign_recipients")) {
    inserted.push(...(values[1] as string[]));
    return { rows: [], rowCount: (values[1] as string[]).length };
  }
  if (sql.includes("UPDATE store_campaigns SET status = 'sending'")) {
    started = values;
    return { rows: [{ id: "50", channel: "email", status: "sending", subject: "Hello", body: "News", audience: {}, recipients: values[2], too_soon: values[5], created_at: new Date(), updated_at: new Date(), started_at: new Date() }] };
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
  reached = [];
  limits = null;
  usedToday = 0;
  inserted = [];
  started = null;
});

describe("the setting", () => {
  it("starts at 3 campaigns a day and 3 days between two to the same customer", () => {
    expect(SETTING_DEFAULTS.campaign_limits).toEqual({ perDay: 3, gapDays: 3 });
  });
  it("takes whole numbers in range only (gap 0 turns it off)", () => {
    expect(cleanSetting("campaign_limits", { perDay: 5, gapDays: 0 })).toEqual({ perDay: 5, gapDays: 0 });
    expect(cleanSetting("campaign_limits", { perDay: 0, gapDays: 3 })).toBeNull();
    expect(cleanSetting("campaign_limits", { perDay: 3, gapDays: 2.5 })).toBeNull();
    expect(cleanSetting("campaign_limits", { perDay: 3, gapDays: 999 })).toBeNull();
    expect(cleanSetting("campaign_limits", {})).toEqual({ perDay: 3, gapDays: 3 });
  });
});

describe("the count before sending", () => {
  it("nobody reached lately: everyone counts", async () => {
    expect(await countAudience(STORE, "email", EVERYONE)).toEqual({ count: 2, tooSoon: 0, gapDays: 3 });
  });

  it("inside the gap: left out and counted as such", async () => {
    reached = [{ hash: hashOf(A), at: Date.now() - 1 * DAY, status: "sent" }];
    expect(await countAudience(STORE, "email", EVERYONE)).toEqual({ count: 1, tooSoon: 1, gapDays: 3 });
  });

  it("a campaign still sending to him counts too; one that failed or was skipped doesn't", async () => {
    reached = [{ hash: hashOf(A), at: Date.now() - 60_000, status: "waiting" }, { hash: hashOf(B), at: Date.now() - 60_000, status: "failed" }];
    expect(await countAudience(STORE, "email", EVERYONE)).toMatchObject({ count: 1, tooSoon: 1 });
  });

  it("after the gap: he gets it again", async () => {
    reached = [{ hash: hashOf(A), at: Date.now() - 4 * DAY, status: "sent" }];
    expect(await countAudience(STORE, "email", EVERYONE)).toEqual({ count: 2, tooSoon: 0, gapDays: 3 });
  });

  it("Diwan's change is respected: a longer gap, or none", async () => {
    reached = [{ hash: hashOf(A), at: Date.now() - 4 * DAY, status: "sent" }];
    limits = { perDay: 3, gapDays: 7 };
    expect(await countAudience(STORE, "email", EVERYONE)).toEqual({ count: 1, tooSoon: 1, gapDays: 7 });
    reached = [{ hash: hashOf(A), at: Date.now() - 1 * DAY, status: "sent" }];
    limits = { perDay: 3, gapDays: 0 };
    expect(await countAudience(STORE, "email", EVERYONE)).toEqual({ count: 2, tooSoon: 0, gapDays: 0 });
  });
});

describe("Send now", () => {
  it("leaves out whoever is inside the gap, and keeps how many on the campaign", async () => {
    reached = [{ hash: hashOf(A), at: Date.now() - 2 * DAY, status: "sent" }];
    const r = await startCampaign(STORE, "50");
    expect(r.status).toBe(200);
    expect(inserted).toEqual([hashOf(B)]);
    /* recipients 1, too_soon 1 */
    expect(started?.[2]).toBe(1);
    expect(started?.[5]).toBe(1);
  });

  it("everyone inside the gap: refused with too-soon and the gap, nothing queued", async () => {
    reached = [A, B].map((e) => ({ hash: hashOf(e), at: Date.now() - DAY, status: "sent" }));
    const r = await startCampaign(STORE, "50");
    expect(r).toEqual({ status: 409, body: { result: "too-soon", gapDays: 3, tooSoon: 2 } });
    expect(inserted).toEqual([]);
  });

  it("after the gap everyone is queued again", async () => {
    reached = [A, B].map((e) => ({ hash: hashOf(e), at: Date.now() - 3.5 * DAY, status: "sent" }));
    expect((await startCampaign(STORE, "50")).status).toBe(200);
    expect(inserted.sort()).toEqual([hashOf(A), hashOf(B)].sort());
    expect(started?.[5]).toBe(0);
  });

  it("the campaigns a day come from Diwan's setting", async () => {
    usedToday = 3;
    expect(await startCampaign(STORE, "50")).toEqual({ status: 429, body: { result: "daily-limit", max: 3 } });
    limits = { perDay: 5, gapDays: 3 };
    expect((await startCampaign(STORE, "50")).status).toBe(200);
    limits = { perDay: 2, gapDays: 3 };
    usedToday = 2;
    expect(await startCampaign(STORE, "50")).toEqual({ status: 429, body: { result: "daily-limit", max: 2 } });
  });
});
