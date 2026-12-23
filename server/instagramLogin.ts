import { randomBytes, timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { SITE_HOST } from "@/components/siteAddress";
import { cleanToken, passing } from "./instagram";

/* «اربط حسابك على إنستغرام» / "Connect with Instagram" (owner, 16 Dec 2026): the merchant signs in to Meta and picks his
   Instagram account there, so he never pastes a token (app/api/instagram/connect and /callback; the only way to connect,
   and only with an account: it keeps the token in his account).

   Meta apps made from late 2026 on get "API setup with Unified login" only: Facebook Login for Business with a
   configuration (config_id) made in the App Dashboard. The configuration, not this code, decides what is asked: Bastah's
   asks for `instagram_basic` ONLY (his profile and posts; never messages, comments, publishing or ads), with a
   system-user access token. The token it gives is an EAA… token read by server/instagram.ts (tokenAccount finds his
   account with /me/assigned_instagram_accounts, else his Pages' Instagram account).

   Meta's docs: developers.facebook.com/documentation/instagram-platform/instagram-api-with-unified-login/get-started,
   …/instagram-api-with-unified-login/authentication, developers.facebook.com/docs/facebook-login/facebook-login-for-business,
   developers.facebook.com/docs/facebook-login/guides/advanced/manual-flow,
   developers.facebook.com/docs/facebook-login/guides/access-tokens/get-long-lived.

   The server's settings (read here only, never sent to a page): META_APP_ID, META_APP_SECRET, META_LOGIN_CONFIG_ID, and
   optionally META_REDIRECT_BASE (the site's address Meta sends him back to, e.g. https://bastah.co; else this request's
   own: http://localhost:<port> on this computer, https://SITE_HOST on the server). Any of the first three missing: no
   Connect button, the pasted token only. */

const FB_VERSION = "v27.0";
const DIALOG = `https://www.facebook.com/${FB_VERSION}/dialog/oauth`;
const TOKEN_URL = `https://graph.facebook.com/${FB_VERSION}/oauth/access_token`;
const WAIT = 20_000;
/* the state cookie: only sent to the callback, gone after 10 minutes */
export const STATE_COOKIE = "bastah-ig-state";
export const STATE_PATH = "/api/instagram";
export const STATE_MINUTES = 10;
/* a token that ends sooner than this (a short-lived user token, about an hour or two) is swapped for a long-lived one */
const SHORT_LIVED = 7 * 24 * 3600;

type Login = { appId: string; secret: string; configId: string };

function login(): Login | null {
  const appId = process.env.META_APP_ID?.trim() ?? "";
  const secret = process.env.META_APP_SECRET?.trim() ?? "";
  const configId = process.env.META_LOGIN_CONFIG_ID?.trim() ?? "";
  if (!/^\d{5,30}$/.test(appId) || !/^[A-Za-z0-9]{16,128}$/.test(secret) || !/^\d{5,30}$/.test(configId)) return null;
  return { appId, secret, configId };
}

/** Whether the Connect button can be offered: the three settings are there and look right */
export const loginReady = (): boolean => login() !== null;

const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

/** The site's own address Meta sends him back to, without a / at the end: META_REDIRECT_BASE, else this computer's
    (http://localhost:port) on a local copy, else the dev server's own address in development, else https://SITE_HOST.
    Never the Host header on the live server, which a request can carry made up. */
export function siteBase(req: NextRequest): string {
  const set = process.env.META_REDIRECT_BASE?.trim();
  if (set) {
    try {
      const u = new URL(set);
      if (u.protocol === "https:" || u.protocol === "http:") return u.origin;
    } catch {
      /* not an address: the default below */
    }
  }
  const host = req.headers.get("host") ?? "";
  if (LOCAL_HOST.test(host)) return `http://${host}`;
  if (process.env.NODE_ENV === "development" && /^[A-Za-z0-9.-]+(:\d+)?$/.test(host)) return `${req.nextUrl.protocol}//${host}`;
  return `https://${SITE_HOST}`;
}

/** The callback address registered with Meta: exactly <origin>/api/instagram/callback */
export const callbackUrl = (req: NextRequest) => `${siteBase(req)}/api/instagram/callback`;

/** A new random state for one sign-in (against cross-site requests): kept in the state cookie with the account it is for */
export const newState = () => randomBytes(24).toString("base64url");
export const stateCookieValue = (state: string, accountId: string) => `${state}.${accountId}`;

/** Whether the state Meta sent back is the one this browser was given, for this account */
export function stateMatches(cookie: string | undefined, state: string | null, accountId: string): boolean {
  if (!cookie || !state || !/^[A-Za-z0-9_-]{20,64}$/.test(state)) return false;
  const want = Buffer.from(stateCookieValue(state, accountId));
  const got = Buffer.from(cookie);
  return want.length === got.length && timingSafeEqual(want, got);
}

/** Meta's sign-in page for this sign-in, or null when the settings are missing */
export function dialogUrl(req: NextRequest, state: string): string | null {
  const l = login();
  if (!l) return null;
  const u = new URL(DIALOG);
  u.searchParams.set("client_id", l.appId);
  u.searchParams.set("config_id", l.configId);
  u.searchParams.set("redirect_uri", callbackUrl(req));
  u.searchParams.set("response_type", "code");
  u.searchParams.set("state", state);
  return u.toString();
}

/** Why the swap of the code failed: Meta refused it (a used or old code, a wrong setting), Meta asks to wait, or Meta
    could not be reached */
export type LoginProblem = "token" | "limit" | "down";

/* A line in the server's log when a call to Meta fails: the step and Meta's own error, never the code, the secret or a
   token (anything that looks like one is cut out too). */
function logFail(step: string, what: string, hide: string[]) {
  let clean = what;
  for (const h of hide) if (h) clean = clean.split(h).join("[hidden]");
  clean = clean.replace(/\b(EAA|IGQ|IGAA)[A-Za-z0-9._|-]{10,}/g, "[token]");
  console.error(`[instagram login] ${step} failed: ${clean.slice(0, 400)}`);
}

async function tokenCall(u: URL, step: string, hide: string[]): Promise<{ token: string; expiresIn: number } | LoginProblem> {
  let r: Response;
  try {
    r = await fetch(u, { redirect: "error", cache: "no-store", signal: AbortSignal.timeout(WAIT) });
  } catch (x) {
    logFail(step, `not reached (${(x as Error)?.name === "TimeoutError" ? "timed out" : "network error"})`, hide);
    return "down";
  }
  const j = (await r.json().catch(() => null)) as Record<string, unknown> | null;
  const token = cleanToken(j?.access_token);
  if (r.ok && token) {
    const exp = Number(j?.expires_in);
    return { token, expiresIn: Number.isFinite(exp) && exp > 0 ? exp : 0 };
  }
  const e = (j?.error ?? {}) as { code?: unknown; type?: unknown; error_subcode?: unknown; message?: unknown; fbtrace_id?: unknown; is_transient?: unknown };
  const code = Number(e.code);
  logFail(step, `HTTP ${r.status}, code ${String(e.code ?? "-")}, subcode ${String(e.error_subcode ?? "-")}, type ${String(e.type ?? "-")}, trace ${String(e.fbtrace_id ?? "-")}: ${typeof e.message === "string" ? e.message : r.ok ? "(no token in the answer)" : "(no message)"}`, hide);
  if ([4, 17, 32, 613].includes(code) || r.status === 429) return "limit";
  if (code !== 190 && (passing(r.status, code, e.is_transient) || (!r.ok && !j))) return "down";
  return "token";
}

/** Swaps the code Meta sent back for his access token, on the server (the app secret never leaves it). A system-user
    token (the configuration Bastah uses) does not end and is kept as it is; a short-lived user token is swapped for a
    long-lived one (about 60 days) when Meta allows it, else kept as it is. */
export async function codeToToken(req: NextRequest, code: string): Promise<string | LoginProblem> {
  const l = login();
  if (!l) return "down";
  const hide = [code, l.secret];
  const u = new URL(TOKEN_URL);
  u.searchParams.set("client_id", l.appId);
  u.searchParams.set("client_secret", l.secret);
  u.searchParams.set("redirect_uri", callbackUrl(req));
  u.searchParams.set("code", code);
  const got = await tokenCall(u, "code for token (/oauth/access_token)", hide);
  if (typeof got === "string") return got;
  if (!got.expiresIn || got.expiresIn >= SHORT_LIVED) return got.token;
  const x = new URL(TOKEN_URL);
  x.searchParams.set("grant_type", "fb_exchange_token");
  x.searchParams.set("client_id", l.appId);
  x.searchParams.set("client_secret", l.secret);
  x.searchParams.set("fb_exchange_token", got.token);
  const long = await tokenCall(x, "long-lived token (fb_exchange_token)", [...hide, got.token]);
  return typeof long === "string" ? got.token : long.token;
}

/** A code as Meta sends it: letters, digits and - _ . # only, at most 2,000 */
export const cleanCode = (v: string | null): string | null => (v && /^[A-Za-z0-9._#-]{10,2000}$/.test(v) ? v : null);
