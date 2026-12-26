import type { NextRequest } from "next/server";
import { sanitizeDesign } from "@/components/safeDesign";
import { cleanBi, LISTING_LIMITS, listingProblem, themeIdOk } from "@/components/themeListing";
import { answer, readJson } from "@/server/auth";
import { readListings } from "@/server/catalog";
import { db } from "@/server/db";
import { audit, staffRoute } from "@/server/staff";
import { plainParams } from "@/server/crypto";
import { stillThere } from "@/server/onceKey";
import { adoptPlatformMedia } from "@/server/media";

export const dynamic = "force-dynamic";

/* A design with its pictures (as picture data) can be large, like the starter template: up to 6 MB */
const MAX = 6_000_000;

/** Every theme of the theme store's list (drafts too), each with its design, and for every theme (the free designs too)
    how many stores use it now, how many bought it and what that brought in */
export const GET = staffRoute("marketplace", async () => {
  const pool = await db();
  const [themes, use, sales] = await Promise.all([
    readListings("", [], true),
    pool.query(`SELECT theme_id AS id, count(*)::int AS n FROM shops GROUP BY theme_id`),
    pool.query(`SELECT theme_id AS id, count(*)::int AS n, COALESCE(sum(price), 0)::float AS total FROM theme_purchases GROUP BY theme_id`),
  ]);
  const nums: Record<string, { stores: number; bought: number; revenue: number }> = {};
  const one = (id: string) => (nums[id] ??= { stores: 0, bought: 0, revenue: 0 });
  for (const r of use.rows) one(r.id).stores = r.n;
  for (const r of sales.rows) Object.assign(one(r.id), { bought: r.n, revenue: r.total });
  return answer({ themes, nums });
});

/** The order of the theme store, all of it at once (Diwan's «ترتيب الثيمات» window): { order: every theme's id in its new place,
    was: the ids as the window opened with them }. Places are written again as 10, 20, 30...; only a theme whose place number
    changed is touched. Answers "ok", "invalid", or 409 "changed" when the order or the list is no longer `was` (another staff
    member moved, added or deleted a theme meanwhile), and nothing is saved then. */
export const PUT = staffRoute("marketplace", async (req: NextRequest, me) => {
  const body = await readJson(req, 100_000);
  const ids = (v: unknown): string[] | null => (Array.isArray(v) && v.length > 0 && v.length <= 1000 && v.every((x) => typeof x === "string" && x.length <= 40) && new Set(v).size === v.length ? v : null);
  const order = ids(body?.order);
  const was = ids(body?.was);
  if (!order || !was || [...order].sort().join() !== [...was].sort().join()) return answer({ result: "invalid" }, 400);
  const c = await (await db()).connect();
  try {
    await c.query("BEGIN");
    /* locked one by one in the same order by everyone, so two saves at once wait for each other and never deadlock */
    await c.query(`SELECT 1 FROM catalog_themes ORDER BY id FOR UPDATE`);
    const now = await readListings("", [], false, c);
    const list = now.map((r) => r.id).join();
    /* sent again after its answer was lost: it is saved already */
    const result = list === order.join() ? "ok" : list === was.join() ? "save" : "changed";
    if (result === "save") {
      const { rowCount } = await c.query(
        `UPDATE catalog_themes t SET sort = o.place * 10, updated_by = $2, updated_at = now()
           FROM unnest($1::text[]) WITH ORDINALITY AS o (id, place) WHERE t.id = o.id AND t.sort <> o.place * 10`,
        [order, me.id],
      );
      await audit(req, me.id, "theme.order", undefined, null, { count: rowCount ?? 0 }, c);
    }
    await c.query("COMMIT");
    return result === "changed" ? answer({ result }, 409) : answer({ result: "ok" });
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
});

/** A new theme, made from a copy of a design: { id, name: {en, ar}, design }. It starts hidden (only staff see it), free, at the end of
    the list. Answers "ok", "invalid" (a name over its limit: with the field and the limit), "taken" (the code name is used). */
export const POST = staffRoute("marketplace", async (req: NextRequest, me) => {
  const body = await readJson(req, MAX);
  const id = body?.id;
  const over = listingProblem({ name: body?.name });
  if (over) return answer({ result: "invalid", ...over }, 400);
  const name = cleanBi(body?.name, LISTING_LIMITS.name);
  const design = body?.design && typeof body.design === "object" && !Array.isArray(body.design) ? sanitizeDesign(body.design) : null;
  if (!themeIdOk(id) || !name || !design || !Array.isArray(design.sections)) return answer({ result: "invalid" }, 400);
  const { rowCount } = await (await db()).query(
    `INSERT INTO catalog_themes (id, source, status, name, price, sort, design, created_by, updated_by)
     VALUES ($1, 'design', 'hidden', $2, 0, (SELECT COALESCE(max(sort), 0) + 10 FROM catalog_themes), $3, $4, $4)
     ON CONFLICT (id) DO NOTHING`,
    plainParams([id, JSON.stringify(name), JSON.stringify(design), me.id]),
  );
  if (!rowCount) return answer({ result: "taken" }, 409);
  /* the pictures of the copied design belong to the platform from now on (server/media.ts adoptPlatformMedia) */
  await adoptPlatformMedia(await db(), JSON.stringify(design));
  await audit(req, me.id, "theme.create", { type: "theme", id }, null, { name: name.en || name.ar });
  return answer({ result: "ok", id });
}, stillThere("catalog_themes"));
