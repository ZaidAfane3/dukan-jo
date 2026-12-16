import { NextResponse, type NextRequest } from "next/server";
import { guarded, secureCookies } from "@/server/auth";
import { dialogUrl, newState, siteBase, STATE_COOKIE, STATE_MINUTES, STATE_PATH, stateCookieValue } from "@/server/instagramLogin";
import { RETURN_COOKIE, RETURN_MINUTES, RETURN_PATH } from "@/components/instagramConnect";
import { igCall } from "../guard";

export const dynamic = "force-dynamic";

/* GET (a link the page opens, components/InstagramImport.tsx "Connect with Instagram"; owner, 16 Dec 2026): sends the
   signed-in merchant to Meta's sign-in for Bastah's configuration (server/instagramLogin.ts: profile and posts only),
   with a new random state kept in a short-lived httpOnly cookie bound to his account; Meta sends him back to
   app/api/instagram/callback. Every check of guard.ts first (signed in, Diwan's switch, limits), and not while his
   account is suspended. Anything refused, or the server's Meta settings missing: back to /products with
   ?instagram=<why>, which the import pop-up shows (see the callback for the words). */

const back = (req: NextRequest, why: string) => {
  const u = new URL("/products", siteBase(req));
  u.searchParams.set("instagram", why);
  const res = NextResponse.redirect(u, 303);
  res.headers.set("Cache-Control", "no-store");
  /* the page shows ?instagram= only when this cookie says the same (components/instagramConnect.ts) */
  res.cookies.set(RETURN_COOKIE, why, { sameSite: "lax", secure: secureCookies(req), path: RETURN_PATH, maxAge: RETURN_MINUTES * 60 });
  return res;
};

export const GET = guarded(async (req: NextRequest) => {
  const g = await igCall(req, { name: "ig-oauth", max: 10, minutes: 15 });
  if (!("a" in g)) {
    const { result } = (await g.json().catch(() => ({}))) as { result?: string };
    return back(req, typeof result === "string" ? result : "error");
  }
  if (g.a.suspended) return back(req, "suspended");
  const state = newState();
  const to = dialogUrl(req, state);
  if (!to) return back(req, "not-ready");
  const res = NextResponse.redirect(to, 303);
  res.headers.set("Cache-Control", "no-store");
  res.cookies.set(STATE_COOKIE, stateCookieValue(state, g.a.id), { httpOnly: true, sameSite: "lax", secure: secureCookies(req), path: STATE_PATH, maxAge: STATE_MINUTES * 60 });
  return res;
});
