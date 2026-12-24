import { answer, readJsonOr, unreadable } from "@/server/auth";
import { listCampaigns, saveDraft } from "@/server/campaigns";
import { stillThere } from "@/server/onceKey";
import { merchantRoute } from "@/server/tickets";

export const dynamic = "force-dynamic";

/* The signed-in merchant's marketing campaigns (server/campaigns.ts, Marketing > Campaigns). Only his own store's: the
   account comes from his session, never from the request.
     GET  /api/campaigns                 the newest page and his numbers: { campaigns, next, stats, today, emailOn,
                                         mobileOn, slug }
     GET  /api/campaigns?before=<next>   the page after that one ("Show more")
     POST /api/campaigns                 a new draft: { channel, subject, heading, body, buttonLabel, buttonUrl,
                                         audience } -> { campaign }
   Answers 400 "invalid" (with problems), 409 "too-many-drafts" / "other-account" (the page was signed in as another
   account), 413 "too-big". */
const MAX_BODY = 64_000;

export const GET = merchantRoute(async (req, me) => answer({ result: "ok", ...(await listCampaigns(me.id, (req.nextUrl.searchParams.get("before") ?? "").slice(0, 20) || null)) }));

export const POST = merchantRoute(async (req, me) => {
  const read = await readJsonOr(req, MAX_BODY);
  if (!("body" in read)) return unreadable(read.why);
  const r = await saveDraft(me.id, null, read.body);
  return answer(r.body, r.status);
}, stillThere("store_campaigns", (k) => k.campaign?.id));
