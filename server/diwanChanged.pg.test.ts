/* Two staff with the same thing open in Diwan (a store report, an announcement, a draft campaign to merchants, a
   marketplace item or developer), on a real Postgres: the second save is refused, not laid over the first. It writes rows,
   so it runs only with LOCAL_PG=1 and a DATABASE_URL of a database on this computer whose name ends in _test:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_changed_test npx vitest run server/diwanChanged.pg.test.ts */
import { NextRequest, NextResponse } from "next/server";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { EVERY_MERCHANT } from "@/components/merchantCampaignRules";

vi.mock("./email", async (real) => ({
  ...(await real<typeof import("./email")>()),
  emailOn: () => false,
  sendEmail: async () => undefined,
  sendEmailSoon: () => undefined,
  sendEmailBatch: async () => 200,
}));

const url = process.env.DATABASE_URL ?? "";
const ok = (() => {
  try {
    const u = new URL(url);
    return process.env.LOCAL_PG === "1" && ["127.0.0.1", "localhost"].includes(u.hostname) && u.pathname.endsWith("_test");
  } catch {
    return false;
  }
})();

const HOST = "localhost:3999";
type Handler = (req: NextRequest, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;

describe.skipIf(!ok)("two staff with the same thing open in Diwan", () => {
  let pool: import("pg").Pool;
  let n = Date.now() % 1_000_000_000;
  let cookie = "";
  let ipN = 0;
  const call = async (h: unknown, method: string, id: string | null, body: unknown) => {
    const r = await (h as Handler)(
      new NextRequest(`http://${HOST}/api/diwan/x`, {
        method,
        headers: { host: HOST, origin: `http://${HOST}`, cookie, "content-type": "application/json", "x-forwarded-for": `10.3.0.${++ipN % 250}` },
        body: JSON.stringify(body),
      }),
      { params: Promise.resolve(id === null ? {} : { id }) as Promise<Record<string, string>> },
    );
    return { status: r.status, body: await r.json() };
  };
  const audits = async (type: string, id: string) =>
    (await pool.query(`SELECT count(*)::int AS n FROM audit_log WHERE target_type = $1 AND target_id = $2`, [type, id])).rows[0].n;

  beforeAll(async () => {
    pool = await (await import("./db")).db();
    const s = await pool.query(`INSERT INTO staff (email, name, role, password_hash) VALUES ($1, 'Staff', 'owner', 'none') RETURNING id`, [`c${++n}@example.test`]);
    const res = NextResponse.json({});
    await (await import("./staff")).startStaffSession(res, new NextRequest(`http://${HOST}/`), String(s.rows[0].id), "none", true);
    cookie = res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ");
  }, 60_000);

  it("a store report: another member's notes and status are never wiped", async () => {
    const { PATCH } = await import("@/app/api/diwan/complaints/[id]/route");
    const k = ++n;
    const acc = (await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [`r${k}@example.test`, `+9627${k}`])).rows[0].id;
    const id = String((await pool.query(`INSERT INTO store_reports (account_id, reporter_kind, reason, body) VALUES ($1, 'customer', 'scam', 'x') RETURNING id`, [acc])).rows[0].id);
    const row = async () => (await pool.query(`SELECT status, notes FROM store_reports WHERE id = $1`, [id])).rows[0];
    const was = { status: "new", notes: "" };
    const b = { status: "closed", notes: "Called the owner" };
    expect((await call(PATCH, "PATCH", id, { ...b, was })).status).toBe(200);
    expect(await call(PATCH, "PATCH", id, { status: "checking", notes: "", was })).toEqual({ status: 409, body: { result: "changed", now: b } });
    expect(await row()).toEqual(b);
    /* the same save again after a lost answer: ok, one line in the log */
    expect((await call(PATCH, "PATCH", id, { ...b, was })).status).toBe(200);
    expect(await audits("store_report", id)).toBe(1);
    /* on top of the newer one, and from an old page without `was`, it is saved */
    expect((await call(PATCH, "PATCH", id, { status: "checking", notes: "Again", was: b })).status).toBe(200);
    expect((await call(PATCH, "PATCH", id, { status: "new", notes: "Old page" })).status).toBe(200);
    expect(await row()).toEqual({ status: "new", notes: "Old page" });
    /* long Arabic notes on both sides still fit */
    const long = { status: "new", notes: "م".repeat(2000) };
    expect((await call(PATCH, "PATCH", id, { ...long, was: { status: "new", notes: "Old page" } })).status).toBe(200);
    expect((await call(PATCH, "PATCH", id, { status: "closed", notes: "ن".repeat(2000), was: long })).status).toBe(200);
    /* two at once: one is kept */
    const last = await row();
    const both = await Promise.all(["One", "Two"].map((notes) => call(PATCH, "PATCH", id, { status: "closed", notes, was: last })));
    expect(both.map((x) => x.status).sort()).toEqual([200, 409]);
    expect((await call(PATCH, "PATCH", "999999999", { ...b, was })).status).toBe(404);
  });

  it("an announcement: edited, published or ended meanwhile", async () => {
    const { POST } = await import("@/app/api/diwan/announcements/route");
    const { PUT, PATCH } = await import("@/app/api/diwan/announcements/[id]/route");
    type R = Record<string, unknown> & { status: string };
    /* what the page sends as `was` (app/diwan/(console)/announcements/page.tsx wordsOf) */
    const words = (r: R) => ({
      draft: r.status === "draft", titleEn: r.titleEn, titleAr: r.titleAr, bodyEn: r.bodyEn, bodyAr: r.bodyAr, audience: r.audience, banner: r.banner,
      startsAt: r.startsAt, endsAt: r.endsAt,
    });
    const form = { titleEn: "Hello", titleAr: "مرحبًا", bodyEn: "Text", bodyAr: "نص", audience: { all: true }, banner: true, startsAt: "2026-12-01T10:00:00.000Z", endsAt: null };
    const made = await call(POST, "POST", null, { ...form, draft: true });
    const id = made.body.id as string;
    const was = words(made.body.row);
    const first = await call(PUT, "PUT", id, { ...form, titleEn: "Hello B", draft: true, was });
    expect(first.status).toBe(200);
    const lost = await call(PUT, "PUT", id, { ...form, titleEn: "Hello A", draft: true, was });
    expect(lost).toMatchObject({ status: 409, body: { result: "changed", row: { titleEn: "Hello B" } } });
    /* publishing; the same press again after a lost answer is ok and does not move its start */
    const w2 = words(first.body.row);
    const pub = await call(PUT, "PUT", id, { ...form, titleEn: "Hello B", draft: false, was: w2 });
    expect(pub).toMatchObject({ status: 200, body: { row: { status: "live" } } });
    const lines = await audits("announcement", id);
    const again = await call(PUT, "PUT", id, { ...form, titleEn: "Hello B", draft: false, was: w2 });
    expect(again).toMatchObject({ status: 200, body: { row: { startsAt: pub.body.row.startsAt } } });
    expect(await audits("announcement", id)).toBe(lines);
    /* saved as a draft from a page that still shows the draft: refused */
    expect((await call(PUT, "PUT", id, { ...form, titleEn: "Mine", draft: true, was: w2 })).status).toBe(409);
    /* ended by another: an edit of the live one does not bring it back */
    expect((await call(PATCH, "PATCH", id, { end: true })).status).toBe(200);
    expect(await call(PUT, "PUT", id, { ...form, titleEn: "Typo", draft: false, was: words(pub.body.row) })).toMatchObject({ status: 409, body: { row: { status: "ended" } } });
    /* an old page without `was` works as before */
    expect(await call(PUT, "PUT", id, { ...form, titleEn: "Old page", draft: false })).toMatchObject({ status: 200, body: { row: { titleEn: "Old page", status: "live" } } });
    expect((await call(PUT, "PUT", id, { ...form, draft: true })).body).toEqual({ result: "bad", field: "draft" });
  });

  it("an announcement starts when it is published, not when its form was opened", async () => {
    const { POST } = await import("@/app/api/diwan/announcements/route");
    const { PUT } = await import("@/app/api/diwan/announcements/[id]/route");
    const H = 3_600_000;
    const iso = (ms: number) => new Date(Date.now() + ms).toISOString();
    const form = { titleEn: "Hi", titleAr: "أهلًا", bodyEn: "Text", bodyAr: "نص", audience: { all: true }, banner: true, endsAt: null };
    const startOf = async (id: string) => new Date((await pool.query(`SELECT starts_at FROM announcements WHERE id = $1`, [id])).rows[0].starts_at).getTime();
    const near = (ms: number) => expect(Math.abs(ms - Date.now())).toBeLessThan(30_000);
    const old = await call(POST, "POST", null, { ...form, startsAt: iso(-5 * H) });
    expect(old).toMatchObject({ status: 200, body: { row: { status: "live" } } });
    near(await startOf(old.body.id));
    /* a later start stays; a draft keeps what was typed */
    const later = iso(5 * H);
    expect(await startOf((await call(POST, "POST", null, { ...form, startsAt: later })).body.id)).toBe(Date.parse(later));
    const past = iso(-5 * H);
    expect(await startOf((await call(POST, "POST", null, { ...form, startsAt: past, draft: true })).body.id)).toBe(Date.parse(past));
    /* an end already passed is refused, though it is after the form's start */
    expect(await call(POST, "POST", null, { ...form, startsAt: iso(-5 * H), endsAt: iso(-H) })).toMatchObject({ status: 400, body: { field: "endsAt" } });
    /* an edit of a published one keeps its start (its box holds minutes only), and never moves it back */
    const at = await startOf(old.body.id);
    const minute = new Date(Math.floor(at / 60_000) * 60_000).toISOString();
    expect((await call(PUT, "PUT", old.body.id, { ...form, titleEn: "Typo", startsAt: minute })).status).toBe(200);
    expect(await startOf(old.body.id)).toBe(at);
    expect((await call(PUT, "PUT", old.body.id, { ...form, startsAt: iso(-9 * H) })).status).toBe(200);
    expect(await startOf(old.body.id)).toBe(at);
  });

  it("a draft campaign to merchants: saving, and sending what was confirmed", async () => {
    const { POST } = await import("@/app/api/diwan/merchant-campaigns/route");
    const { PUT } = await import("@/app/api/diwan/merchant-campaigns/[id]/route");
    const send = (await import("@/app/api/diwan/merchant-campaigns/[id]/send/route")).POST;
    const form = {
      subjectEn: "Hi", subjectAr: "أهلًا", headingEn: "", headingAr: "", bodyEn: "Text", bodyAr: "نص", buttonLabelEn: "", buttonLabelAr: "", buttonUrl: "",
      audience: { ...EVERY_MERCHANT },
    };
    const made = await call(POST, "POST", null, form);
    expect(made.status).toBe(200);
    const id = made.body.campaign.id as string;
    const b = { ...form, subjectEn: "From B" };
    expect((await call(PUT, "PUT", id, { ...b, was: form })).status).toBe(200);
    expect(await call(PUT, "PUT", id, { ...form, subjectEn: "From A", was: form })).toMatchObject({ status: 409, body: { result: "changed", campaign: { subjectEn: "From B" } } });
    expect((await call(PUT, "PUT", id, { ...b, was: form })).status).toBe(200);
    expect(await call(send, "POST", id, { was: form })).toMatchObject({ status: 409, body: { result: "changed", campaign: { subjectEn: "From B" } } });
    /* the confirmed words, and an old page: past the check (email is off here, so nothing goes) */
    expect((await call(send, "POST", id, { was: b })).body).toEqual({ result: "no-sender" });
    expect((await call(send, "POST", id, {})).body).toEqual({ result: "no-sender" });
    expect((await call(PUT, "PUT", id, { ...form, subjectEn: "Old page" })).status).toBe(200);
    await pool.query(`UPDATE merchant_campaigns SET status = 'sent' WHERE id = $1`, [id]);
    expect((await call(PUT, "PUT", id, { ...form, was: form })).body).toEqual({ result: "not-draft" });
    expect((await call(PUT, "PUT", "999999999", form)).status).toBe(404);
  });

  it("the marketplace: an item, its step, and a developer", async () => {
    const item = (await import("@/app/api/diwan/marketplace/items/[id]/route")).PATCH;
    const developer = (await import("@/app/api/diwan/marketplace/developers/[id]/route")).PATCH;
    const { emailKey } = await import("./crypto");
    const k = ++n;
    const dev = { name: "Dev", email: `dev${k}@example.test`, company: "", status: "waiting", sharePct: 70 };
    const devId = String((await pool.query(`INSERT INTO developers (name, email, email_hash) VALUES ('Dev', $1, $2) RETURNING id`, [dev.email, emailKey(dev.email)])).rows[0].id);
    const b = { ...dev, sharePct: 62.5 };
    expect((await call(developer, "PATCH", devId, { ...b, was: dev })).status).toBe(200);
    expect(await call(developer, "PATCH", devId, { ...dev, status: "approved", was: dev })).toEqual({ status: 409, body: { result: "changed", now: b } });
    expect((await call(developer, "PATCH", devId, { ...b, was: dev })).status).toBe(200);
    expect((await call(developer, "PATCH", devId, dev)).status).toBe(200);
    const other = `x${dev.email}`;
    await pool.query(`INSERT INTO developers (name, email, email_hash) VALUES ('Other', $1, $2)`, [other, emailKey(other)]);
    expect((await call(developer, "PATCH", devId, { ...dev, email: other, was: dev })).body).toEqual({ result: "taken" });

    const words = { name: "Item", description: "", price: 0, version: "1.0", developerId: devId };
    const id = String((await pool.query(`INSERT INTO marketplace_items (developer_id, kind, key, name) VALUES ($1, 'theme', $2, 'Item') RETURNING id`, [devId, `item-${k}`])).rows[0].id);
    const c = { ...words, price: 12.5 };
    expect((await call(item, "PATCH", id, { ...c, was: words })).status).toBe(200);
    expect(await call(item, "PATCH", id, { ...words, name: "Mine", was: words })).toEqual({ status: 409, body: { result: "changed", now: c } });
    expect((await call(item, "PATCH", id, { ...c, was: words })).status).toBe(200);
    expect((await call(item, "PATCH", id, { ...words, name: "Old page" })).status).toBe(200);
    /* approved meanwhile: "Reject" pressed on a page that shows it still being checked does nothing */
    await pool.query(`UPDATE marketplace_items SET status = 'approved' WHERE id = $1`, [id]);
    expect(await call(item, "PATCH", id, { status: "rejected", note: "", from: "checking" })).toEqual({ status: 409, body: { result: "step" } });
    expect((await call(item, "PATCH", id, { status: "rejected", note: "", from: "approved" })).status).toBe(200);
  });
});
