import { NextResponse, type NextRequest } from "next/server";
import { SLUG_RULE } from "@/components/safe";
import { sanitizePages } from "@/components/safeDesign";
import { pageAtParam } from "@/components/pageAddress";
import { db } from "@/server/db";
import { readSettings } from "@/server/settings";
import { storeOnlyLang } from "@/components/storeEnglish";
import { pageOpensIn } from "@/components/storefront/pageLanguage";
import { joinSaved } from "@/server/store/read";
import { langOr } from "@/components/langs";

export const dynamic = "force-dynamic";

/* Only for middleware.ts: whether a store link can be visited, without reading the store itself (the page reads it once,
   right after). One row of the shops table, by its link index:
     200 { result: "ok" }    a shop has this link (open, paused or not open yet: the page says which)
     404 { result: "none" }  no shop has it, or Bastah suspended it (a visitor is told "unavailable", with a 404)
   With ?page=<the address's ?page=> for an open store, also what that page address opens (pages test #6, #10), from the
   store's saved pages (only the ones customers can open: published, never a theme's sample page, as publicStore, and
   with a title in the language the store is drawn in: ?lang=, the visitor's as app/[slug] reads it, or the store's one
   language: storefront/pageLanguage.ts pageOpensIn, the browser's own rule):
     { result: "ok", page: "moved", to }  a page's old address: `to` is what its link says now (a 301 there)
     { result: "ok", page: "none" }       no page customers can open (deleted, hidden, never made, or with no title in
                                          that language): a 404
     { result: "ok" }                     a page they can open, or nothing to go by (a store that never saved its pages)
   It says nothing GET /api/public/store/<link> does not already say. */
const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };

export async function GET(req: NextRequest, ctx: { params: Promise<{ slug: string }> }) {
  const name = String((await ctx.params).slug ?? "").toLowerCase();
  if (!SLUG_RULE.test(name)) return NextResponse.json({ result: "none" }, { status: 404, headers });
  const asked = req.nextUrl.searchParams.get("page")?.slice(0, 200) ?? "";
  const visitorLang = langOr(req.nextUrl.searchParams.get("lang"));
  try {
    const { rows } = await (await db()).query(
      asked
        ? `SELECT s.status, s.published, s.paused, d.value AS pages, g.value AS design FROM shops s ${joinSaved("d", "s.account_id", "seen-pages")} AND s.status <> 'suspended' ${joinSaved("g", "s.account_id", "seen-storefront")} AND s.status <> 'suspended' WHERE lower(s.slug) = $1 LIMIT 1`
        : `SELECT status FROM shops WHERE lower(slug) = $1 LIMIT 1`,
      [name],
    );
    const found = rows[0] && rows[0].status !== "suspended";
    if (!found) return NextResponse.json({ result: "none" }, { status: 404, headers });
    const row = rows[0] as { published?: boolean; paused?: boolean; pages?: string | null; design?: string | null };
    /* an open store with its own pages saved: the pages customers can open (publicStore's own filter) */
    if (asked && row.published && !row.paused && typeof row.pages === "string") {
      const list = parsed(row.pages);
      const pages = (sanitizePages(list) ?? []).filter(
        (p): p is { id: number; published: boolean; address?: string; was?: string[]; title?: { ar?: string; en?: string }; auto?: unknown } =>
          !!p && typeof p === "object" && (p as { published?: unknown }).published === true && !((p as { id: number }).id >= 9100 && (p as { id: number }).id < 9300),
      );
      const at = pageAtParam(asked, pages);
      /* the language the store is drawn in: its one language (server/publicStore.ts onlyLang), else the visitor's */
      const lang = storeOnlyLang(parsed(row.design), (await readSettings(["store_english"] as const)).store_english.on) ?? visitorLang;
      if (at.kind === "none" || !pageOpensIn(pages.find((p) => p.id === at.id) ?? {}, lang)) return NextResponse.json({ result: "ok", page: "none" }, { headers });
      if (at.kind === "moved") return NextResponse.json({ result: "ok", page: "moved", to: at.to }, { headers });
    }
    return NextResponse.json({ result: "ok" }, { headers });
  } catch (e) {
    console.error("[store exists]", name, e);
    return NextResponse.json({ result: "error" }, { status: 503, headers });
  }
}

/** A saved value read as JSON; null when there is none or it is not JSON */
function parsed(v: string | null | undefined): unknown {
  if (typeof v !== "string") return null;
  try {
    return JSON.parse(v);
  } catch {
    return null;
  }
}
