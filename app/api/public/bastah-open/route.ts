import type { NextRequest } from "next/server";
import { tooMany } from "@/server/auth";
import { recordMerchantOpen } from "@/server/merchantCampaigns";

export const dynamic = "force-dynamic";

/* The 1×1 picture at the end of Bastah's campaign emails to merchants (server/merchantCampaigns.ts, "opens"):
     GET /api/public/bastah-open?t=<campaign>-<account>-<signature>
   (and its old address /api/public/dukkan-open, kept for emails sent before the Bastah name, 16 Dec 2026)
   Loading it counts that merchant's email of that campaign as opened, once, when the platform setting
   merchant_campaign_opens is on (Diwan > Platform settings > «عدّ فتح الإيميلات»). It always answers the same see-through
   picture, whatever happened, so the answer never tells whether a link was real; it is never cached, so a second open
   in another mail app still reaches here (and changes nothing). */
const GIF = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");

export async function GET(req: NextRequest) {
  try {
    /* a mail app loads it once per open; many hits from one address in a few minutes are not opens */
    if (!tooMany(req, "bastah-open", 120, 10)) await recordMerchantOpen(req.nextUrl.searchParams.get("t"));
  } catch (e) {
    console.error("[bastah open]", (e as Error)?.message ?? e);
  }
  return new Response(new Uint8Array(GIF), {
    headers: { "Content-Type": "image/gif", "Content-Length": String(GIF.length), "Cache-Control": "no-store, max-age=0", "X-Robots-Tag": "noindex" },
  });
}
