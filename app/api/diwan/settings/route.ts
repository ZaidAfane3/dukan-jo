import type { QueryResultRow } from "pg";
import { revalidatePath } from "next/cache";
import { enPath, SITE_PAGES } from "@/components/site/sitePages";
import type { NextRequest } from "next/server";
import { cityMoves, cleanSetting, followSpeedCities, formerAfter, LIMITS, SETTING_DEFAULTS, SETTING_KEYS, speedsWithoutCity, type FastLevel, type SettingKey } from "@/components/diwan/platformSettings";
import { cleanLine } from "@/components/safe";
import { answer, readJson } from "@/server/auth";
import { db } from "@/server/db";
import { audit, staffRoute } from "@/server/staff";
import { forgetConfirmation, hasRealPassword, staffConfirmed } from "@/server/staffConfirm";
import { inTransaction } from "@/server/tickets";
import { notify } from "@/server/notify";
import type { Bi, CommissionSettings, BastahShip, PaymentMethods } from "@/components/diwan/platformSettings";
import { orderPays } from "@/components/safeOrder";
import { storePaysFrom } from "@/server/storeOrders";
import { plainParams } from "@/server/crypto";
import { gatePays, keepCliq, keepOrderTerms, termsChanged, onlyCliq, publishedPayState } from "@/server/commission";
import { readSettings } from "@/server/settings";
import { CLIQ_LEVEL, levelOf } from "@/components/commission";

export const dynamic = "force-dynamic";

/** Every platform setting Diwan edits: its saved value (or the starting one), when and by whom it was last changed. "legal":
    whether the signed-in staff member could unlock the legal pages (an owner with a password; see ./unlock). */
export const GET = staffRoute("settings", async (_req, me) => {
  const { rows } = await (await db()).query(
    `SELECT p.key, p.value, p.updated_at, s.name AS by FROM platform_settings p LEFT JOIN staff s ON s.id = p.updated_by WHERE p.key = ANY($1)`,
    [SETTING_KEYS],
  );
  const tpl = await (await db()).query(
    `SELECT p.updated_at, s.name AS by FROM platform_settings p LEFT JOIN staff s ON s.id = p.updated_by WHERE p.key = 'starter_template'`,
  );
  const settings = Object.fromEntries(
    SETTING_KEYS.map((k) => {
      const r = rows.find((x) => x.key === k);
      /* a value saved by an older version that no longer passes the rules shows the starting one */
      const v = r ? cleanSetting(k, r.value) : null;
      return [k, { value: v ?? SETTING_DEFAULTS[k], saved: !!r, updatedAt: r?.updated_at ?? null, by: r?.by ?? null }];
    }),
  );
  const legal = { owner: me.role === "owner", hasPassword: await hasRealPassword(me.id) };
  return answer({ settings, template: tpl.rows[0] ? { updatedAt: tpl.rows[0].updated_at, by: tpl.rows[0].by } : null, legal });
});

/** Saves one setting: { key, value, reason? }, or only some fields of it: { key, part, reason? }. Checked against its rules; the log keeps what it was and what it became.
    The ways to pay: switching all three off is refused (400 "all-off"); a change that would leave published stores with
    no way to pay is answered 409 "confirm" with how many (`stores`) until it is sent again with `confirm: true`, and those
    stores' merchants are told in their bell once it is saved.
    The card thresholds: a higher Silver takes CliQ away from stores below it. A published store whose only way to pay is
    CliQ keeps it (server/commission.ts keepCliqIfOnlyWay, cliq_kept), so its checkout still works; the save is answered
    409 "confirm" with how many such stores (`stores`, `why: "cliq"`) until it is sent again with `confirm: true`.
    Bastah Ship's cities: the Cities card sends `renamed` ([{ from, to }], English names) with a city renamed in place;
    a city deleted and written again with the same Arabic name is a rename too (platformSettings cityMoves). A renamed
    city (either language) keeps its old names in the setting (`former`, platformSettings shipCityOf), the stores picking
    up from it get its new name (shops.pickup_city), so none of them is told it is no longer served, and the faster speeds
    running in it keep it under its new name, whichever card saved (a Speeds draft still naming the old city included:
    platformSettings followSpeedCities); any save that would leave a switched-on speed with no
    city (a city taken off, a stale Speeds draft, a speed switched on with none) is refused (400 "speed-cities", `speeds`:
    which).
    The legal pages new stores start with are locked: only an owner who typed his password again in the last 10 minutes
    (POST ./unlock) can save them (403 "owner-only" / "locked"), and the save locks them again. */
export const PUT = staffRoute("settings", async (req: NextRequest, me) => {
  const body = await readJson(req, 50_000);
  const key = body?.key as SettingKey;
  if (!SETTING_KEYS.includes(key)) return answer({ result: "invalid" }, 400);
  if (key === "store_legal_templates") {
    if (me.role !== "owner") return answer({ result: "owner-only" }, 403);
    if (!(await staffConfirmed(req, me))) return answer({ result: "locked" }, 403);
  }
  /* { part } instead of { value }: only these fields of an object setting change, merged into what is saved now (read
     and written under a row lock), so two cards of one setting saved close together never undo each other */
  const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
  const part = isObj(body?.part) ? body.part : null;
  if (body?.part !== undefined && (!part || !isObj(SETTING_DEFAULTS[key]))) return answer({ result: "invalid" }, 400);
  /* Bastah Ship's short line is refused when it is too long, never saved cut short (merchants read it whole): counted as
     cleanLine keeps it, spaces run together and none at the ends */
  if (key === "dukkan_ship") {
    const policy = isObj(part?.policy) ? part.policy : isObj(body?.value) && isObj(body.value.policy) ? body.value.policy : null;
    const long = (v: unknown) => typeof v === "string" && v.replace(/\s+/g, " ").trim().length > LIMITS.shipPolicy;
    if (policy && (long(policy.en) || long(policy.ar))) return answer({ result: "too-long" }, 400);
  }
  /* the Cities card's renames (old English name → new), made safe as the cities are (cleanLine) */
  const renamed = new Map<string, string>();
  if (key === "dukkan_ship" && part && Array.isArray(body?.renamed))
    for (const r of (body.renamed as unknown[]).slice(0, LIMITS.shipCities)) {
      if (!isObj(r) || typeof r.from !== "string" || typeof r.to !== "string") continue;
      const to = cleanLine(r.to, LIMITS.city);
      if (r.from && to) renamed.set(r.from, to);
    }
  const BAD = new Error("invalid");
  /* the ways to pay: all three off, or published stores left with none and not confirmed (refusal says which) */
  const REFUSED = new Error("refused");
  let refusal: { result: "all-off" } | { result: "confirm"; stores: number; why?: "cliq" } | { result: "speed-cities"; speeds: FastLevel[] } | null = null;
  let payOff: string[] = [];
  /* Bastah Ship: what each city of the list saved before became (cityMoves) */
  let moves: { from: Bi; to: Bi | null }[] = [];
  const out = await inTransaction(async (c) => {
    /* the row exists before it is locked, so a first save of a setting is locked too */
    await c.query(
      `INSERT INTO platform_settings (key, value, updated_by, updated_at) VALUES ($1, $2, NULL, now()) ON CONFLICT (key) DO NOTHING`,
      [key, JSON.stringify(SETTING_DEFAULTS[key])],
    );
    const { rows } = await c.query(`SELECT value, updated_by FROM platform_settings WHERE key = $1 FOR UPDATE`, [key]);
    const saved = rows[0]?.value ?? null;
    const now = cleanSetting(key, saved) ?? SETTING_DEFAULTS[key];
    const sent = part ? { ...(now as Record<string, unknown>), ...part } : body?.value;
    let value = cleanSetting(key, sent);
    /* thrown, so the transaction is rolled back and nothing (not even the starting row above) is kept */
    if (value === null) throw BAD;
    if (key === "dukkan_ship") {
      /* what each city became (kept, renamed in either language, or taken off), and the old names of the renamed ones:
         worked out here from what was saved, never taken from the browser */
      const was = now as BastahShip;
      moves = cityMoves(was.cities, (value as BastahShip).cities, renamed);
      /* the faster speeds follow their cities the same way, whichever card saved (a Speeds draft opened before a rename
         still names the old city): cleaned again with their cities moved (followSpeedCities) */
      const followed = cleanSetting(key, followSpeedCities(sent, was, moves));
      if (followed === null) throw BAD;
      const { former: _sent, ...rest } = followed as BastahShip;
      const former = formerAfter(was, rest.cities, moves);
      value = { ...rest, ...(former.length ? { former } : {}) };
      /* no switched-on speed may be left running nowhere, whichever card saved */
      const speeds = speedsWithoutCity(value as BastahShip);
      if (speeds.length) {
        refusal = { result: "speed-cities", speeds };
        throw REFUSED;
      }
    }
    if (key === "payment_methods") {
      const after = value as PaymentMethods;
      if (!after.cod.on && !after.cliq.on && !after.card.on) {
        refusal = { result: "all-off" };
        throw REFUSED;
      }
      payOff = await storesLeftWithoutPay(c, now as PaymentMethods, after);
      if (payOff.length && body?.confirm !== true) {
        refusal = { result: "confirm", stores: payOff.length };
        throw REFUSED;
      }
    }
    /* a new default commission rate, hours to pay or grace days: orders placed before keep the ones they had */
    if (key === "commission") {
      const was = now as CommissionSettings;
      const to = value as CommissionSettings;
      if (termsChanged(was, to)) await keepOrderTerms(c, was);
      /* a higher Silver: the published stores it takes below Silver whose only way to pay is CliQ keep CliQ */
      if (to.silver > was.silver) {
        /* through this transaction's connection, never a second one while it is held (r3 PR #47) */
        const { payment_methods } = await readSettings(["payment_methods"] as const, c);
        const bastahOn = storePaysFrom(payment_methods as unknown as Record<string, { on: boolean }>);
        const keep = (await publishedPayState(c))
          .filter((st) => !st.kept && levelOf(st.delivered, was) >= CLIQ_LEVEL && levelOf(st.delivered, to) < CLIQ_LEVEL && onlyCliq(orderPays(bastahOn, st.chosen)))
          .map((st) => st.id);
        if (keep.length && body?.confirm !== true) {
          refusal = { result: "confirm", stores: keep.length, why: "cliq" };
          throw REFUSED;
        }
        await keepCliq(c, keep);
      }
    }
    await c.query(`UPDATE platform_settings SET value = $2, updated_by = $3, updated_at = now() WHERE key = $1`, plainParams([key, JSON.stringify(value), me.id]));
    /* the stores picking up from a renamed city: its new name, in the language they saved it in (Diwan's counts) */
    if (key === "dukkan_ship") await carryRenamedCities(c, moves);
    /* the log keeps the value that was in effect before the save (the starting one on a first save, flagged "first"), so
       every change can be told from what to what, e.g. Bastah Ship's price history */
    return { before: now, first: rows[0]?.updated_by == null, value };
  }).catch((e) => {
    if (e === BAD || e === REFUSED) return null;
    throw e;
  });
  if (refusal) return answer(refusal, (refusal as { result: string }).result === "confirm" ? 409 : 400);
  if (!out) return answer({ result: "invalid" }, 400);
  const value = out.value;
  await audit(req, me.id, "settings.change", { type: "setting", id: key }, cleanLine(body?.reason ?? "", 300) || null, {
    before: out.before,
    after: value,
    ...(out.first ? { first: true } : {}),
  });
  /* the website's pages (/ and /en, and every page in components/site/sitePages.ts with its /en twin) are kept for up to
     an hour and draw support's contact from the start: rebuilt now */
  if (key === "support_contact") {
    try {
      for (const p of ["/", ...SITE_PAGES.map((x) => x.path)]) {
        revalidatePath(p);
        revalidatePath(enPath(p));
      }
    } catch (e) {
      console.error("[settings] home page refresh", e);
    }
  }
  if (key === "store_legal_templates") await forgetConfirmation(req);
  if (key === "dukkan_ship") await tellCityGone(out.before as BastahShip, moves);
  if (key === "payment_methods") await tellPayOff(payOff);
  return answer({ result: "ok", value });
});

/* A city renamed in this save (moves: cityMoves): the stores whose pickup city is its old name, English or Arabic, get
   the new one in the same language. Only Diwan reads shops.pickup_city; a merchant's own pages find the city by its old
   name too (platformSettings shipCityOf), and his next setup save writes his saved name back, which shipCityOf finds. */
async function carryRenamedCities(c: { query: (sql: string, values?: unknown[]) => Promise<unknown> }, moves: { from: Bi; to: Bi | null }[]) {
  for (const { from, to } of moves) {
    if (!to) continue;
    for (const [old, now] of [[from.en, to.en], [from.ar, to.ar]])
      if (old !== now) await c.query(`UPDATE shops SET pickup_city = $2 WHERE ship_mode = 'seen' AND pickup_city = $1`, plainParams([old, now]));
  }
}

/* Cities taken off Bastah Ship's list (a renamed one is not: moves, cityMoves): the merchants whose saved pickup city is
   one of them (saved in English or Arabic, or a name it had before a rename) get a message in their bell saying to choose
   another pickup city (their Home and Delivery options say so too). Sent after the save, once per store; a failure is
   logged and does not undo the save. */
async function tellCityGone(before: BastahShip, moves: { from: Bi; to: Bi | null }[]) {
  const gone = moves.flatMap((m) => (m.to ? [] : [m.from]));
  if (!gone.length) return;
  try {
    const pool = await db();
    const names = gone.flatMap((c) => [c.en, c.ar, ...(before.former ?? []).filter((f) => f.en === c.en).map((f) => f.name)]);
    const { rows } = await pool.query(`SELECT account_id, pickup_city FROM shops WHERE ship_mode = 'seen' AND pickup_city = ANY($1::text[])`, [names]);
    for (const r of rows as { account_id: string; pickup_city: string }[]) await notify(r.account_id, "shipCityGone", { city: r.pickup_city });
  } catch (e) {
    console.error("[settings] ship city notices", e);
  }
}

/* The published stores that can take a way to pay now (their own choice of the ways Bastah has on: safeOrder orderPays;
   shops.store_pays null: never chosen, every way; CliQ only while it is open to the store: its Silver card or kept,
   server/commission.ts) and could take none after this change */
async function storesLeftWithoutPay(c: { query: (sql: string, values?: unknown[]) => Promise<{ rows: QueryResultRow[] }> }, before: PaymentMethods, after: PaymentMethods): Promise<string[]> {
  const was = storePaysFrom(before);
  const will = storePaysFrom(after);
  /* through the caller's transaction, never a second connection while it is held (r3 PR #47) */
  const { commission } = await readSettings(["commission"] as const, c);
  return (await publishedPayState(c))
    .filter((st) => {
      const cliq = st.kept || levelOf(st.delivered, commission) >= CLIQ_LEVEL;
      return gatePays(orderPays(was, st.chosen), cliq).length > 0 && gatePays(orderPays(will, st.chosen), cliq).length === 0;
    })
    .map((st) => st.id);
}

/* Each merchant whose store the saved change left with no way to pay gets a message in the bell (it opens his Ways to
   pay); a failure is logged and does not undo the save */
async function tellPayOff(ids: string[]) {
  try {
    for (const id of ids) await notify(id, "payOff", {});
  } catch (e) {
    console.error("[settings] way to pay notices", e);
  }
}
