import { NextResponse, type NextRequest } from "next/server";
import { guarded, secureCookies } from "@/server/auth";
import { db } from "@/server/db";
import { forgetPosts, IgError, saveLink, tokenAccount } from "@/server/instagram";
import { cleanCode, codeToToken, siteBase, STATE_COOKIE, STATE_PATH, stateMatches } from "@/server/instagramLogin";
import { RETURN_COOKIE, RETURN_MINUTES, RETURN_PATH } from "@/components/instagramConnect";
import { igCall } from "../guard";

export const dynamic = "force-dynamic";

/* GET (Meta sends him back here after "Connect with Instagram": app/api/instagram/connect; owner, 16 Dec 2026). Registered
   with Meta as exactly <site>/api/instagram/callback. Checks the state against the cookie the connect route gave this
   browser for this account (against cross-site requests), swaps the code for his token on the server
   (server/instagramLogin.ts), finds his Instagram account and keeps the token sealed exactly as PUT /api/instagram does.
   Always ends at /products with ?instagram=:
     connected  — kept; the import pop-up opens on his posts
     cancelled  — he closed Meta's sign-in or said no (error=access_denied)
     state      — the state is missing or not this browser's (an old or forged link): start again
     token      — Meta gave no token, or his account is not an Instagram business or creator account shared with Bastah
     limit / slow-down — too many tries; down — Meta could not be reached; not-ready — the server's Meta settings are missing
     off / signed-out / other-account / suspended — as guard.ts. */

const back = (req: NextRequest, why: string) => {
  const u = new URL("/products", siteBase(req));
  u.searchParams.set("instagram", why);
  const res = NextResponse.redirect(u, 303);
  res.headers.set("Cache-Control", "no-store");
  /* the state is used once, whatever happened */
  res.cookies.set(STATE_COOKIE, "", { httpOnly: true, sameSite: "lax", secure: secureCookies(req), path: STATE_PATH, maxAge: 0 });
  /* the page shows ?instagram= only when this cookie says the same (components/instagramConnect.ts) */
  res.cookies.set(RETURN_COOKIE, why, { sameSite: "lax", secure: secureCookies(req), path: RETURN_PATH, maxAge: RETURN_MINUTES * 60 });
  return res;
};

export const GET = guarded(async (req: NextRequest) => {
  const g = await igCall(req, { name: "ig-connect", max: 10, minutes: 15 });
  if (!("a" in g)) {
    const { result } = (await g.json().catch(() => ({}))) as { result?: string };
    return back(req, typeof result === "string" ? result : "error");
  }
  if (g.a.suspended) return back(req, "suspended");
  const q = req.nextUrl.searchParams;
  if (!stateMatches(req.cookies.get(STATE_COOKIE)?.value, q.get("state"), g.a.id)) return back(req, "state");
  if (q.get("error")) return back(req, q.get("error") === "access_denied" ? "cancelled" : "token");
  const code = cleanCode(q.get("code"));
  if (!code) return back(req, "token");
  const token = await codeToToken(req, code);
  if (token === "token" || token === "limit" || token === "down") return back(req, token);
  try {
    const acct = await tokenAccount(token);
    await saveLink(await db(), g.a.id, token, acct);
    forgetPosts(g.a.id);
    return back(req, "connected");
  } catch (e) {
    if (e instanceof IgError) return back(req, e.problem);
    throw e;
  }
});
