import type { NextRequest } from "next/server";
import { sanitizeDesign } from "@/components/safeDesign";
import { answer, readJson } from "@/server/auth";
import { db } from "@/server/db";
import { audit, staffRoute } from "@/server/staff";
import { plainParams } from "@/server/crypto";
import { adoptPlatformMedia } from "@/server/media";
import { sameValue } from "@/server/sameSetting";
import { inTransaction } from "@/server/tickets";

export const dynamic = "force-dynamic";

/* The starter template: the design every new store begins with (edited at /design?template=1). It is kept on the server as
   platform_settings 'starter_template', checked by the same rules as every store design (safeDesign.ts). Pictures in it are
   picture data, so a template can be large: up to 6 MB. */
const MAX = 6_000_000;

/** For the designer: the template as saved now (null: the original design) and its `version` ("" then), sent back with a save */
export const GET = staffRoute("settings", async () => {
  const { rows } = await (await db()).query(`SELECT value, md5(value::text) AS version FROM platform_settings WHERE key = 'starter_template'`);
  return answer({ result: "ok", design: rows[0] ? sanitizeDesign(rows[0].value) : null, version: rows[0]?.version ?? "" });
});

/** Saves the starter template: { config, was }. `was`: the version the designer opened. When another was saved since,
    nothing is saved: 409 "changed" with that one (`design`, `version`). */
export const PUT = staffRoute("settings", async (req: NextRequest, me) => {
  const body = await readJson(req, MAX);
  if (!body || typeof body.config !== "object" || body.config === null || Array.isArray(body.config)) return answer({ result: "invalid" }, 400);
  const config = sanitizeDesign(body.config);
  if (!Array.isArray(config.sections)) return answer({ result: "invalid" }, 400);
  const text = JSON.stringify(config);
  const done = await inTransaction(async (c) => {
    /* waits for another first save going on now, so it is seen below (a row not made yet can't be locked) */
    await c.query(`SELECT pg_advisory_xact_lock(hashtext('starter_template'))`);
    const now = (await c.query(`SELECT value, md5(value::text) AS version FROM platform_settings WHERE key = 'starter_template' FOR UPDATE`)).rows[0];
    if (body.was !== (now?.version ?? ""))
      /* the same save sent again (its first answer was lost) is already kept */
      return now && sameValue(now.value, config) ? { again: true, version: now.version as string } : { newer: { design: now ? sanitizeDesign(now.value) : null, version: (now?.version as string) ?? "" } };
    const { rows } = await c.query(
      `INSERT INTO platform_settings (key, value, updated_by, updated_at) VALUES ('starter_template', $1, $2, now())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()
       RETURNING md5(value::text) AS version`,
      plainParams([text, me.id]),
    );
    return { version: rows[0].version as string };
  });
  if (done.newer) return answer({ result: "changed", ...done.newer }, 409);
  if (done.again) return answer({ result: "ok", version: done.version });
  /* its pictures were sent under whichever merchant account this browser is signed in as: they are the platform's now */
  await adoptPlatformMedia(await db(), text);
  await audit(req, me.id, "settings.template", { type: "setting", id: "starter_template" }, null, { bytes: text.length, sections: config.sections.length });
  return answer({ result: "ok", version: done.version });
});

/** Goes back to the original design written in the code: new stores start from it again. { was } as in a save. */
export const DELETE = staffRoute("settings", async (req: NextRequest, me) => {
  const body = await readJson(req, 1_000);
  const pool = await db();
  const { rowCount } = await pool.query(`DELETE FROM platform_settings WHERE key = 'starter_template' AND md5(value::text) = $1`, [typeof body?.was === "string" ? body.was : ""]);
  if (!rowCount) {
    const { rows } = await pool.query(`SELECT value, md5(value::text) AS version FROM platform_settings WHERE key = 'starter_template'`);
    if (rows[0]) return answer({ result: "changed", design: sanitizeDesign(rows[0].value), version: rows[0].version }, 409);
  }
  if (rowCount) await audit(req, me.id, "settings.template_cleared", { type: "setting", id: "starter_template" });
  return answer({ result: "ok" });
});
