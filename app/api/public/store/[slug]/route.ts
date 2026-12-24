import { NextResponse, type NextRequest } from "next/server";
import { tooMany } from "@/server/auth";
import { storeClock } from "@/components/publicStore";
import { publicStore } from "@/server/publicStore";

export const dynamic = "force-dynamic";

/* A store as its visitors see it, for anyone and without a session: GET /api/public/store/<link name>. Only what the
   storefront shows comes back (server/publicStore.ts decides what that is), never orders, customers, coupons or
   anything about the account. A store link that belongs to no shop answers 404 "none".

   Shared caches may keep an answer for 30 seconds and serve it a little longer while they fetch a fresh one, so a
   change the merchant saves (or a store Bastah suspends) reaches visitors within about a minute. */

const headers = { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60", "X-Content-Type-Options": "nosniff" };

export async function GET(req: NextRequest, ctx: { params: Promise<{ slug: string }> }) {
  const p = await ctx.params;
  try {
    /* per visitor: shared caches answer most visits, so only someone fetching it over and over gets here this often */
    if (tooMany(req, "public-store", 300, 10)) return NextResponse.json({ result: "slow-down" }, { status: 429, headers: { "Cache-Control": "no-store" } });
    const store = await publicStore(p.slug);
    if (!store) return NextResponse.json({ result: "none" }, { status: 404, headers });
    /* a store Bastah suspended answers 200 "unavailable": an open store page reads it to show the notice */
    /* `clock`: right only as it is answered, so only for a page asking for a fresh copy (`fresh`, its own address each
       time: no cache in between answers it) */
    return NextResponse.json({ result: "ok", store, ...(req.nextUrl.searchParams.has("fresh") ? { clock: storeClock() } : {}) }, { headers });
  } catch (e) {
    console.error("[public store]", p.slug, e);
    return NextResponse.json({ result: "error" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
