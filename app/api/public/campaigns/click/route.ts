import type { NextRequest } from "next/server";
import { SITE_HOST } from "@/components/siteAddress";
import { noteCampaignView } from "@/server/campaigns";

export const dynamic = "force-dynamic";

/* A store's campaign button whose clicks are counted (server/campaigns.ts, "Opened and clicked"):
   GET /api/public/campaigns/click?t=<signed link> counts that reader once as having pressed it (and opened it), then
   sends them on (302) to the campaign's own button link. It only ever sends to a page on Bastah's site (the button link
   was checked to be a page of the merchant's store when it was saved, and is checked again here); a link that isn't real
   goes to Bastah's home page. */
const home = `https://${SITE_HOST}/`;
const onSite = (u: string | null): string | null => {
  if (!u) return null;
  try {
    const url = new URL(u);
    return url.protocol === "https:" && url.host === SITE_HOST ? url.toString() : null;
  } catch {
    return null;
  }
};

export async function GET(req: NextRequest) {
  let to = home;
  try {
    const r = await noteCampaignView((req.nextUrl.searchParams.get("t") ?? "").slice(0, 200), true);
    to = onSite(r.url) ?? home;
  } catch (e) {
    console.error("[campaigns] counting a click", (e as Error)?.message ?? e);
  }
  return new Response(null, { status: 302, headers: { Location: to, "Cache-Control": "no-store" } });
}
