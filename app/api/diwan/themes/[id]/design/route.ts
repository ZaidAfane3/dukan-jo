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

/* The design of a theme made in Diwan, edited in the store designer at /design?catalog=<id>. Checked by the same rules as
   every store design (safeDesign.ts). Up to 6 MB, like the starter template (its pictures are picture data). A code
   theme's look is in the code, so it has none here. */
const MAX = 6_000_000;

export const GET = staffRoute("marketplace", async (_req: NextRequest, _me, { params }) => {
  const { rows } = await (await db()).query(`SELECT source, design, name, COALESCE(md5(design::text), '') AS version FROM catalog_themes WHERE id = $1`, [params.id]);
  const r = rows[0];
  if (!r) return answer({ result: "missing" }, 404);
  if (r.source !== "design") return answer({ result: "code" }, 409);
  return answer({ result: "ok", design: r.design ? sanitizeDesign(r.design) : null, version: r.version, name: r.name });
});

/** Saves the design: { config, was }. `was`: the version the designer opened. When another was saved since, nothing is
    saved: 409 "changed" with that one (`design`, `version`). */
export const PUT = staffRoute("marketplace", async (req: NextRequest, me, { params }) => {
  const body = await readJson(req, MAX);
  if (!body || typeof body.config !== "object" || body.config === null || Array.isArray(body.config)) return answer({ result: "invalid" }, 400);
  const config = sanitizeDesign(body.config);
  if (!Array.isArray(config.sections)) return answer({ result: "invalid" }, 400);
  const text = JSON.stringify(config);
  const done = await inTransaction(async (c) => {
    const now = (await c.query(`SELECT design, COALESCE(md5(design::text), '') AS version FROM catalog_themes WHERE id = $1 AND source = 'design' FOR UPDATE`, [params.id])).rows[0];
    if (!now) return null;
    if (body.was !== now.version)
      /* the same save sent again (its first answer was lost) is already kept */
      return now.design && sameValue(now.design, config) ? { again: true, version: now.version as string } : { newer: { design: now.design ? sanitizeDesign(now.design) : null, version: now.version as string } };
    const { rows } = await c.query(
      `UPDATE catalog_themes SET design = $2::jsonb, updated_by = $3, updated_at = now() WHERE id = $1 RETURNING md5(design::text) AS version, name`,
      plainParams([params.id, text, me.id]),
    );
    return { version: rows[0].version as string, name: rows[0].name };
  });
  if (!done) return answer({ result: "missing" }, 404);
  if (done.newer) return answer({ result: "changed", ...done.newer }, 409);
  if (done.again) return answer({ result: "ok", version: done.version });
  /* its pictures were sent under whichever merchant account this browser is signed in as: they are the platform's now */
  await adoptPlatformMedia(await db(), text);
  await audit(req, me.id, "theme.design", { type: "theme", id: params.id }, null, { name: done.name, bytes: text.length, sections: config.sections.length });
  return answer({ result: "ok", version: done.version });
});
