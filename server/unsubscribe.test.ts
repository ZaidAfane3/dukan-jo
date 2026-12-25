/* One-click unsubscribe (owner, 19 Dec 2026), against the real route handlers and pages with a stand-in database:
   a store's campaign emails (app/api/public/unsubscribe, app/unsubscribe) and Bastah's to merchants
   (app/api/public/dukkan-unsubscribe, app/unsubscribe/bastah). The mail app's RFC 8058 POST unsubscribes at once; a GET
   (the link opened, or a mail scanner) changes nothing; the page's own POST unsubscribes; "Undo" only touches the
   link's own address; the same request twice changes nothing more; tries are limited. */
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SITE_HOST } from "@/components/siteAddress";

/* the stand-in database: account 7 exists (a store "Shop", and a merchant), nothing else.
   store_unsubscribes rows by contact_hash; the merchant's marketing_off_at as a yes/no */
const asked: string[] = [];
/* the database not answering (a server hiccup) */
let down = false;
const rows = new Map<string, { paused: boolean; reason: string | null }>();
/* the reasons the merchant sees: counted from the rows there are now (server/campaigns.ts listCampaigns) */
const reasons = () => [...rows.values()].flatMap((r) => (r.reason ? [r.reason] : []));
const merchant = { off: false, paused: false, reason: null as string | null };
const writes = () => asked.filter((q) => /^\s*(WITH|INSERT|UPDATE|DELETE)/i.test(q));

vi.mock("@/server/db", () => ({
  db: async () => ({
    query: async (sql: string, values: unknown[] = []) => {
      asked.push(sql);
      if (down) throw new Error("database down");
      const id = String(values[0] ?? "");
      if (sql.includes("SELECT 1 FROM accounts WHERE id")) return { rows: id === "7" ? [{ "?column?": 1 }] : [] };
      if (sql.includes("FROM shops s LEFT JOIN store_data")) return { rows: id === "7" ? [{ slug: "shop", name: "Shop", status: "", setup: null }] : [] };
      if (sql.includes("INSERT INTO store_unsubscribes")) {
        const h = String(values[1]);
        const was = rows.get(h);
        rows.set(h, { paused: false, reason: was?.reason ?? null });
        return { rows: [], rowCount: 1 };
      }
      if (sql.includes("DELETE FROM store_unsubscribes")) {
        rows.delete(String(values[1]));
        return { rows: [], rowCount: 1 };
      }
      if (sql.includes("UPDATE store_unsubscribes SET reason = $3")) {
        const r = rows.get(String(values[1]));
        if (!r || r.paused || r.reason) return { rows: [], rowCount: 0 };
        r.reason = String(values[2]);
        return { rows: [], rowCount: 1 };
      }
      if (sql.includes("UPDATE accounts SET marketing_off_at = COALESCE")) {
        if (id !== "7") return { rows: [], rowCount: 0 };
        merchant.off = true;
        merchant.paused = false;
        return { rows: [], rowCount: 1 };
      }
      if (sql.includes("UPDATE accounts SET marketing_off_at = NULL")) {
        if (id !== "7") return { rows: [], rowCount: 0 };
        merchant.off = false;
        merchant.paused = false;
        return { rows: [], rowCount: 1 };
      }
      if (sql.includes("DELETE FROM merchant_marketing_reasons")) {
        /* "USING accounts": only a fresh stop's (he was on, not paused); else the Undo's, always */
        if (!sql.includes("USING accounts") || (!merchant.off && !merchant.paused)) merchant.reason = null;
        return { rows: [], rowCount: 1 };
      }
      if (sql.includes("INSERT INTO merchant_marketing_reasons")) {
        if (merchant.off) merchant.reason = String(values[1]);
        return { rows: [], rowCount: merchant.off ? 1 : 0 };
      }
      if (sql.includes("FROM accounts WHERE id")) return { rows: id === "7" ? [{ off: merchant.off, until: null }] : [] };
      if (sql.includes("FROM platform_settings")) return { rows: [] };
      return { rows: [] };
    },
  }),
}));

const store = await import("@/app/api/public/unsubscribe/route");
const bastah = await import("@/app/api/public/dukkan-unsubscribe/route");
const storePage = await import("@/app/unsubscribe/page");
const bastahPage = await import("@/app/unsubscribe/bastah/page");
const { unsubHeaders, unsubToken } = await import("@/server/campaigns");
const { marketingUnsubHeaders } = await import("@/server/merchantCampaigns");

const SITE = `https://${SITE_HOST}`;
let ipN = 1;
/* every test from its own visitor address, so the limits of one never touch another */
let ip = "";
beforeEach(() => {
  ip = `40.0.${Math.floor(ipN / 250)}.${ipN++ % 250}`;
  asked.length = 0;
  down = false;
  rows.clear();
  Object.assign(merchant, { off: false, paused: false, reason: null });
});

type Init = { method?: string; origin?: string; type?: string; body?: string };
function request(url: string, o: Init = {}) {
  const headers = new Headers({ host: SITE_HOST, "cf-connecting-ip": ip });
  if (o.origin) headers.set("origin", o.origin);
  if (o.type) headers.set("content-type", o.type);
  return new NextRequest(url.startsWith("http") ? url : `${SITE}${url}`, { method: o.method ?? "GET", headers, body: o.body });
}
/* origin null: no Origin header at all */
const json = (path: string, body: unknown, origin: string | null = SITE) =>
  request(path, { method: "POST", origin: origin ?? undefined, type: "application/json", body: JSON.stringify(body) });
const ONE_CLICK = { method: "POST", type: "application/x-www-form-urlencoded", body: "List-Unsubscribe=One-Click" };
const result = async (r: Response) => ({ status: r.status, body: (await r.json()) as Record<string, unknown> });

/* a store reader's link, and another reader's of the same store */
const HASH_A = "a".repeat(64);
const HASH_B = "b".repeat(64);
const tokenA = unsubToken("7", HASH_A);
const tokenB = unsubToken("7", HASH_B);
const headerUrl = (h: Record<string, string>) => h["List-Unsubscribe"].slice(1, -1);

describe("a store's campaign emails: headers", () => {
  it("carry List-Unsubscribe to the one-click address and List-Unsubscribe-Post", () => {
    const h = unsubHeaders(tokenA, "en");
    expect(h["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
    expect(h["List-Unsubscribe"]).toBe(`<https://${SITE_HOST}/api/public/unsubscribe?t=${tokenA}&l=en>`);
  });
});

describe("a store's campaign emails: one click (RFC 8058)", () => {
  it("the mail app's POST, with no Origin, unsubscribes at once", async () => {
    const r = await store.POST(request(headerUrl(unsubHeaders(tokenA, "ar")), ONE_CLICK));
    expect(await result(r)).toEqual({ status: 200, body: { result: "ok" } });
    expect(rows.get(HASH_A)).toEqual({ paused: false, reason: null });
    expect(rows.has(HASH_B)).toBe(false);
  });

  it("a multipart body is taken too", async () => {
    const boundary = "XyZ";
    const body = `--${boundary}\r\nContent-Disposition: form-data; name="List-Unsubscribe"\r\n\r\nOne-Click\r\n--${boundary}--\r\n`;
    const r = await store.POST(request(`/api/public/unsubscribe?t=${tokenA}`, { method: "POST", type: `multipart/form-data; boundary=${boundary}`, body }));
    expect(r.status).toBe(200);
    expect(rows.has(HASH_A)).toBe(true);
  });

  it("twice is the same as once", async () => {
    await store.POST(request(`/api/public/unsubscribe?t=${tokenA}`, ONE_CLICK));
    const r = await store.POST(request(`/api/public/unsubscribe?t=${tokenA}`, ONE_CLICK));
    expect(r.status).toBe(200);
    expect([...rows.keys()]).toEqual([HASH_A]);
  });

  it("a form POST without List-Unsubscribe=One-Click changes nothing", async () => {
    for (const body of ["", "List-Unsubscribe=Yes", "x=1"]) {
      const r = await store.POST(request(`/api/public/unsubscribe?t=${tokenA}`, { ...ONE_CLICK, body }));
      expect(r.status).toBe(400);
    }
    expect(writes()).toEqual([]);
  });

  it("a made-up or altered link: 404, the database never asked", async () => {
    for (const t of ["", "7-abc-def", tokenA.slice(0, -1) + (tokenA.endsWith("0") ? "1" : "0"), unsubToken("7", HASH_A).replace(/^7/, "8")]) {
      const r = await store.POST(request(`/api/public/unsubscribe?t=${encodeURIComponent(t)}`, ONE_CLICK));
      expect(r.status).toBe(404);
    }
    expect(asked).toEqual([]);
  });

  it("one link is limited to 10 one-click POSTs in 10 minutes", async () => {
    const t = unsubToken("7", "c".repeat(64));
    for (let i = 0; i < 10; i++) expect((await store.POST(request(`/api/public/unsubscribe?t=${t}`, ONE_CLICK))).status).toBe(200);
    expect(await result(await store.POST(request(`/api/public/unsubscribe?t=${t}`, ONE_CLICK)))).toEqual({ status: 429, body: { result: "slow-down" } });
  });
});

describe("a store's campaign emails: GET changes nothing", () => {
  it("the List-Unsubscribe address opened in a browser only leads to the page", async () => {
    const r = store.GET(request(`/api/public/unsubscribe?t=${tokenA}&l=en`));
    expect(r.status).toBe(303);
    expect(r.headers.get("location")).toBe(`/unsubscribe?t=${tokenA}&l=en`);
    expect(asked).toEqual([]);
  });

  it("the page itself (what a mail scanner opens) reads the store and writes nothing", async () => {
    const el = (await storePage.default({ searchParams: Promise.resolve({ t: tokenA, l: "ar" }) })) as { props: Record<string, unknown> };
    expect(el.props).toMatchObject({ token: tokenA, store: "Shop", lang: "ar" });
    expect(asked.length).toBeGreaterThan(0);
    expect(writes()).toEqual([]);
    expect(rows.size).toBe(0);
  });

  it("a page for a made-up link gets no token", async () => {
    const el = (await storePage.default({ searchParams: Promise.resolve({ t: "nope", l: "en" }) })) as { props: Record<string, unknown> };
    expect(el.props.token).toBe("");
  });
});

describe("a server hiccup is not a bad link", () => {
  const props = async (page: { default: (p: { searchParams: Promise<Record<string, string>> }) => Promise<unknown> }, t: string) =>
    ((await page.default({ searchParams: Promise.resolve({ t, l: "en" }) })) as { props: Record<string, unknown> }).props;
  const quiet = () => vi.spyOn(console, "error").mockImplementation(() => {});

  it("a store's page keeps the link with no store name; its request answers 503, then works", async () => {
    const said = quiet();
    down = true;
    expect(await props(storePage, tokenA)).toMatchObject({ token: tokenA, store: "", logo: "" });
    expect((await store.POST(json("/api/public/unsubscribe", { t: tokenA }))).status).toBe(503);
    /* a made-up link is still a bad one */
    expect((await props(storePage, "nope")).token).toBe("");
    down = false;
    expect((await store.POST(json("/api/public/unsubscribe", { t: tokenA }))).status).toBe(200);
    expect(rows.has(HASH_A)).toBe(true);
    said.mockRestore();
  });

  it("Bastah's page keeps the link too, with the usual message", async () => {
    const said = quiet();
    const t = new URL(headerUrl(marketingUnsubHeaders("7", "en"))).searchParams.get("t") ?? "";
    down = true;
    const p = await props(bastahPage, t);
    expect(p.token).toBe(t);
    expect((p.text as { en: string; ar: string }).en).not.toBe("");
    expect((await props(bastahPage, "nope")).token).toBe("");
    said.mockRestore();
  });
});

describe("a store's campaign emails: the page's own POSTs", () => {
  it("need Bastah's own Origin", async () => {
    expect((await store.POST(json("/api/public/unsubscribe", { t: tokenA, action: "unsubscribe" }, null))).status).toBe(403);
    expect((await store.POST(json("/api/public/unsubscribe", { t: tokenA, action: "unsubscribe" }, "https://evil.example"))).status).toBe(403);
    expect(writes()).toEqual([]);
  });

  it("unsubscribe as the page loads, with no address typed", async () => {
    expect(await result(await store.POST(json("/api/public/unsubscribe", { t: tokenA })))).toEqual({ status: 200, body: { result: "ok", state: "unsubscribed" } });
    expect(rows.has(HASH_A)).toBe(true);
  });

  it("Undo subscribes that link's own address again, never another's", async () => {
    await store.POST(json("/api/public/unsubscribe", { t: tokenA, action: "unsubscribe" }));
    await store.POST(json("/api/public/unsubscribe", { t: tokenB, action: "unsubscribe" }));
    expect(await result(await store.POST(json("/api/public/unsubscribe", { t: tokenA, action: "undo", email: "b@x.co" })))).toEqual({ status: 200, body: { result: "ok", state: "none" } });
    expect(rows.has(HASH_A)).toBe(false);
    expect(rows.has(HASH_B)).toBe(true);
    /* twice: still fine, nothing more */
    expect((await store.POST(json("/api/public/unsubscribe", { t: tokenA, action: "undo" }))).status).toBe(200);
    expect(rows.has(HASH_B)).toBe(true);
  });

  it("a pause is no longer a choice; unknown actions are refused", async () => {
    for (const action of ["pause", "delete", 5]) expect((await store.POST(json("/api/public/unsubscribe", { t: tokenA, action }))).status).toBe(400);
    expect(writes()).toEqual([]);
  });

  it("a made-up link: 404", async () => {
    expect((await store.POST(json("/api/public/unsubscribe", { t: "nope", action: "undo" }))).status).toBe(404);
  });

  it("the reason is counted once per unsubscribe, and only while unsubscribed", async () => {
    expect((await store.POST(json("/api/public/unsubscribe", { t: tokenA, action: "reason", reason: "too-many" }))).status).toBe(200);
    expect(reasons()).toEqual([]);
    await store.POST(json("/api/public/unsubscribe", { t: tokenA }));
    await store.POST(json("/api/public/unsubscribe", { t: tokenA, action: "reason", reason: "too-many" }));
    await store.POST(json("/api/public/unsubscribe", { t: tokenA, action: "reason", reason: "other" }));
    expect(reasons()).toEqual(["too-many"]);
    expect((await store.POST(json("/api/public/unsubscribe", { t: tokenA, action: "reason", reason: "spam" }))).status).toBe(400);
  });

  it("Undo takes the reason away, and unsubscribing again can't count it twice", async () => {
    await store.POST(json("/api/public/unsubscribe", { t: tokenA }));
    await store.POST(json("/api/public/unsubscribe", { t: tokenA, action: "reason", reason: "too-many" }));
    expect(reasons()).toEqual(["too-many"]);
    await store.POST(json("/api/public/unsubscribe", { t: tokenA, action: "undo" }));
    expect(reasons()).toEqual([]);
    await store.POST(json("/api/public/unsubscribe", { t: tokenA }));
    await store.POST(json("/api/public/unsubscribe", { t: tokenA, action: "reason", reason: "other" }));
    expect(reasons()).toEqual(["other"]);
    /* nothing is written to the old per-store counters any more */
    expect(asked.some((q) => q.includes("store_unsub_reasons"))).toBe(false);
  });

  it("one visitor is limited to 30 page requests in 10 minutes", async () => {
    for (let i = 0; i < 30; i++) expect((await store.POST(json("/api/public/unsubscribe", { t: tokenA }))).status).toBe(200);
    expect((await store.POST(json("/api/public/unsubscribe", { t: tokenA }))).status).toBe(429);
  });
});

describe("Bastah's campaign emails to merchants", () => {
  const h = marketingUnsubHeaders("7", "en");
  const oneClickUrl = headerUrl(h);
  const token = new URL(oneClickUrl).searchParams.get("t") ?? "";

  it("carry List-Unsubscribe to the one-click address and List-Unsubscribe-Post", () => {
    expect(h["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
    expect(oneClickUrl).toBe(`https://${SITE_HOST}/api/public/dukkan-unsubscribe?t=${token}`);
  });

  it("the mail app's POST, with no Origin, stops them at once; twice is the same", async () => {
    expect(await result(await bastah.POST(request(oneClickUrl, ONE_CLICK)))).toEqual({ status: 200, body: { result: "ok" } });
    expect(merchant.off).toBe(true);
    expect((await bastah.POST(request(oneClickUrl, ONE_CLICK))).status).toBe(200);
    expect(merchant.off).toBe(true);
  });

  it("a form POST without One-Click, or a made-up link, changes nothing", async () => {
    expect((await bastah.POST(request(oneClickUrl, { ...ONE_CLICK, body: "a=b" }))).status).toBe(400);
    expect((await bastah.POST(request("/api/public/dukkan-unsubscribe?t=7-en-0000", ONE_CLICK))).status).toBe(404);
    expect(writes()).toEqual([]);
  });

  it("GET only leads to the page, and the page writes nothing", async () => {
    const r = bastah.GET(request(`/api/public/dukkan-unsubscribe?t=${token}`));
    expect(r.status).toBe(303);
    expect(r.headers.get("location")).toBe(`/unsubscribe/bastah?t=${token}`);
    const el = (await bastahPage.default({ searchParams: Promise.resolve({ t: token }) })) as { props: Record<string, unknown> };
    expect(el.props).toMatchObject({ token, linkLang: "en" });
    expect(writes()).toEqual([]);
    expect(merchant.off).toBe(false);
  });

  it("the page's POSTs: Origin needed; off, then Undo; the reason only while off", async () => {
    expect((await bastah.POST(json("/api/public/dukkan-unsubscribe", { t: token, action: "off" }, null))).status).toBe(403);
    expect(merchant.off).toBe(false);
    expect((await bastah.POST(json("/api/public/dukkan-unsubscribe", { t: token, action: "off" }))).status).toBe(200);
    expect(merchant.off).toBe(true);
    expect((await bastah.POST(json("/api/public/dukkan-unsubscribe", { t: token, action: "reason", reason: "too_many" }))).status).toBe(200);
    expect(merchant.reason).toBe("too_many");
    expect((await bastah.POST(json("/api/public/dukkan-unsubscribe", { t: token, action: "on" }))).status).toBe(200);
    expect(merchant.off).toBe(false);
    expect((await bastah.POST(json("/api/public/dukkan-unsubscribe", { t: token, action: "pause" }))).status).toBe(400);
    expect((await bastah.POST(json("/api/public/dukkan-unsubscribe", { t: token, action: "reason", reason: "nope" }))).status).toBe(400);
  });

  it("Undo clears the reason: a later stop given no reason is not counted under the old one", async () => {
    await bastah.POST(json("/api/public/dukkan-unsubscribe", { t: token, action: "off" }));
    await bastah.POST(json("/api/public/dukkan-unsubscribe", { t: token, action: "reason", reason: "too_many" }));
    expect(merchant.reason).toBe("too_many");
    await bastah.POST(json("/api/public/dukkan-unsubscribe", { t: token, action: "on" }));
    expect(merchant.reason).toBeNull();
    await bastah.POST(json("/api/public/dukkan-unsubscribe", { t: token, action: "off" }));
    expect(merchant.off).toBe(true);
    expect(merchant.reason).toBeNull();
  });

  it("stopping again while stopped keeps the reason given", async () => {
    await bastah.POST(json("/api/public/dukkan-unsubscribe", { t: token, action: "off" }));
    await bastah.POST(json("/api/public/dukkan-unsubscribe", { t: token, action: "reason", reason: "not_relevant" }));
    expect((await bastah.POST(request(oneClickUrl, ONE_CLICK))).status).toBe(200);
    expect(merchant.reason).toBe("not_relevant");
  });
});
