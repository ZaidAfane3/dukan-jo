import type { NextRequest } from "next/server";
import { answer, readJsonOr, sameOrigin, tooMany, tooManyFor } from "@/server/auth";
import { readUnsubToken, unsubReasonGiven, unsubscribe } from "@/server/campaigns";
import { isOneClick } from "@/server/oneClick";
import { langOr } from "@/components/langs";

export const dynamic = "force-dynamic";

/* Unsubscribing from a store's campaigns, without a session (server/campaigns.ts). One click (owner, 19 Dec 2026):
   - GET  /api/public/unsubscribe?t=<link>&l=ar|en   the List-Unsubscribe address opened in a browser: only leads to the
                                                     /unsubscribe page (303), changing nothing (a link checker that opens
                                                     it unsubscribes nobody); the page then does it
   - POST /api/public/unsubscribe?t=<link>  body "List-Unsubscribe=One-Click" (form)   a mail app's own "Unsubscribe"
                                                     (RFC 8058, server/oneClick.ts): unsubscribes at once. From the mail
                                                     service's servers, so no Origin check: the signed link is the proof.
                                                     200 "ok", 404 "none", 400 "invalid", 429 "slow-down".
   - POST /api/public/unsubscribe { t, action, reason? } (JSON)   from the /unsubscribe page only (Origin checked):
                                                     action "unsubscribe" (also when missing; the page sends it as it
                                                     loads), "undo" (that same link's address only) or "reason" (one of
                                                     too-many, not-relevant, never-signed-up, other: counted once per
                                                     unsubscribe, never kept with the address).
   The same request twice changes nothing more. Answers 200 "ok" with { state: "none" | "unsubscribed" } (never the
   address), 400 "invalid", 404 "none" (not a real link), 403 "forbidden", 429 "slow-down". */
const MAX_BODY = 1_000;

export function GET(req: NextRequest) {
  const t = (req.nextUrl.searchParams.get("t") ?? "").slice(0, 200);
  const l = langOr(req.nextUrl.searchParams.get("l"));
  /* a relative address: the page on whatever address this request came to */
  return new Response(null, { status: 303, headers: { Location: `/unsubscribe?t=${encodeURIComponent(t)}&l=${l}`, "Cache-Control": "no-store" } });
}

export async function POST(req: NextRequest) {
  try {
    const type = (req.headers.get("content-type") ?? "").toLowerCase();
    if (!type.includes("application/json")) return await oneClick(req);
    if (!sameOrigin(req)) return answer({ result: "forbidden" }, 403);
    if (tooMany(req, "unsubscribe", 30, 10)) return answer({ result: "slow-down" }, 429);
    const read = await readJsonOr(req, MAX_BODY);
    if (!("body" in read)) return answer({ result: "invalid" }, 400);
    const b = read.body;
    const action = b.action === undefined ? "unsubscribe" : b.action;
    if (action === "reason") {
      const r = await unsubReasonGiven(b.t, b.reason);
      return r === "ok" ? answer({ result: "ok" }) : answer({ result: r }, r === "none" ? 404 : 400);
    }
    if (action !== "unsubscribe" && action !== "undo") return answer({ result: "invalid" }, 400);
    const out = await unsubscribe(b.t, action);
    if (out.result !== "ok") return answer({ result: out.result }, 404);
    return answer({ result: "ok", ...out.state });
  } catch (e) {
    console.error("[unsubscribe]", (e as Error)?.message ?? e);
    return answer({ result: "error" }, 503);
  }
}

/* a mail app's one-click POST: many readers of one mail service come from the same few addresses, so the limit per
   address is wide; each link has its own tighter one */
async function oneClick(req: NextRequest) {
  if (tooMany(req, "unsubscribe-one-click", 600, 10)) return answer({ result: "slow-down" }, 429);
  const t = (req.nextUrl.searchParams.get("t") ?? "").slice(0, 200);
  if (!(await isOneClick(req))) return answer({ result: "invalid" }, 400);
  /* a made-up link makes no key of its own */
  if (!readUnsubToken(t)) return answer({ result: "none" }, 404);
  if (tooManyFor(`unsubscribe-one-click:${t}`, 10, 10)) return answer({ result: "slow-down" }, 429);
  const out = await unsubscribe(t, "unsubscribe");
  return out.result === "ok" ? answer({ result: "ok" }) : answer({ result: out.result }, 404);
}
