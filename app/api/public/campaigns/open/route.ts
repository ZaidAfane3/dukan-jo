import type { NextRequest } from "next/server";
import { noteCampaignView } from "@/server/campaigns";

export const dynamic = "force-dynamic";

/* The invisible 1×1 picture in a store's campaign email whose opens are counted (server/campaigns.ts, "Opened and
   clicked"): GET /api/public/campaigns/open?t=<signed link>. Loading it counts that reader once as having opened the
   campaign (only a real, signed link, only while Diwan counts). It always answers the same transparent picture, so it
   tells nothing about the link, and is never kept by a cache (each load must reach the server). */
const GIF = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");

export async function GET(req: NextRequest) {
  try {
    await noteCampaignView((req.nextUrl.searchParams.get("t") ?? "").slice(0, 200), false);
  } catch (e) {
    console.error("[campaigns] counting an open", (e as Error)?.message ?? e);
  }
  return new Response(GIF, { status: 200, headers: { "Content-Type": "image/gif", "Content-Length": String(GIF.length), "Cache-Control": "no-store, max-age=0" } });
}
