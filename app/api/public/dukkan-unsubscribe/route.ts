import type { NextRequest } from "next/server";
import { answer, readJsonOr, sameOrigin, tooMany, tooManyFor } from "@/server/auth";
import { marketingUnsubReason, marketingUnsubscribe, unsubLinkLang } from "@/server/merchantCampaigns";
import { isOneClick } from "@/server/oneClick";

export const dynamic = "force-dynamic";

/* Stopping or turning on again Bastah's marketing emails to a merchant, without a session (server/merchantCampaigns.ts).
   One click (owner, 19 Dec 2026):
     GET  /api/public/dukkan-unsubscribe?t=<link>            the List-Unsubscribe address opened in a browser: only leads
                                                             to the /unsubscribe/bastah page (303), changing nothing
     POST /api/public/dukkan-unsubscribe?t=<link>  body "List-Unsubscribe=One-Click" (form)   a mail app's own
                                                             "Unsubscribe" (RFC 8058, server/oneClick.ts): stops them at
                                                             once. From the mail service's servers, so no Origin check:
                                                             the signed link is the proof.
     POST /api/public/dukkan-unsubscribe { t, action: "off" | "on" | "reason", reason? } (JSON)   from the
                                                             /unsubscribe/bastah page only (Origin checked): stop them (the
                                                             page sends it as it loads), turn them on again ("Undo"), or
                                                             the optional reason after stopping them.
   The same request twice changes nothing more. Answers 200 "ok", 400 "invalid", 404 "none" (not a real link),
   403 "forbidden", 429 "slow-down". */
const MAX_BODY = 1_000;

export function GET(req: NextRequest) {
  const t = (req.nextUrl.searchParams.get("t") ?? "").slice(0, 100);
  return new Response(null, { status: 303, headers: { Location: `/unsubscribe/bastah?t=${encodeURIComponent(t)}`, "Cache-Control": "no-store" } });
}

export async function POST(req: NextRequest) {
  try {
    const type = (req.headers.get("content-type") ?? "").toLowerCase();
    if (!type.includes("application/json")) return await oneClick(req);
    if (tooMany(req, "dukkan-unsubscribe", 30, 10)) return answer({ result: "slow-down" }, 429);
    if (!sameOrigin(req)) return answer({ result: "forbidden" }, 403);
    const read = await readJsonOr(req, MAX_BODY);
    if (!("body" in read)) return answer({ result: "invalid" }, 400);
    const { t, action, reason } = read.body;
    if (action === "reason") {
      const r = await marketingUnsubReason(t, reason);
      return r === "ok" ? answer({ result: "ok" }) : answer({ result: r }, r === "none" ? 404 : 400);
    }
    if (action !== "off" && action !== "on") return answer({ result: "invalid" }, 400);
    const r = await marketingUnsubscribe(t, action);
    return r === "ok" ? answer({ result: "ok" }) : answer({ result: r }, 404);
  } catch (e) {
    console.error("[dukkan unsubscribe]", (e as Error)?.message ?? e);
    return answer({ result: "error" }, 503);
  }
}

/* a mail app's one-click POST: many merchants of one mail service come from the same few addresses, so the limit per
   address is wide; each link has its own tighter one */
async function oneClick(req: NextRequest) {
  if (tooMany(req, "dukkan-unsubscribe-one-click", 600, 10)) return answer({ result: "slow-down" }, 429);
  const t = (req.nextUrl.searchParams.get("t") ?? "").slice(0, 100);
  if (!(await isOneClick(req))) return answer({ result: "invalid" }, 400);
  /* a made-up link makes no key of its own */
  if (!unsubLinkLang(t)) return answer({ result: "none" }, 404);
  if (tooManyFor(`dukkan-unsubscribe-one-click:${t}`, 10, 10)) return answer({ result: "slow-down" }, 429);
  const r = await marketingUnsubscribe(t, "off");
  return r === "ok" ? answer({ result: "ok" }) : answer({ result: r }, 404);
}
