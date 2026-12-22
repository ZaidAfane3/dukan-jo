import { readCookie } from "@/components/legacyNames";
import type { NextRequest, NextResponse } from "next/server";
import { accountBusy, answer, currentAccount, otherAccount, sameOrigin, tooMany, tooManyFor, type SessionAccount } from "@/server/auth";
import { GUEST_COOKIE } from "@/components/guest";
import { readSetting } from "@/server/settings";
import { planHas, planOf, planRefusal } from "@/server/plans";

/* What every Instagram import call checks first (app/api/instagram and its parts): signed in, the page's account is the
   session's (server/auth.ts otherAccount: 409 "other-account"), a change only from Bastah's own pages (403
   "forbidden"), not suspended (423), within the merchant routes' ceiling and the call's own limit (429 "slow-down"),
   and Diwan has the import on (platform setting instagram_import; off: 403 "off") and
   his plan has it (403 "plan"); disconnecting (DELETE) passes both. Gives the account and the setting,
   or the answer to send. */
export async function igCall(
  req: NextRequest,
  limit: { name: string; max: number; minutes: number } | null,
  /* the page asking whether to show the import at all, and what is connected: answered with the switch off too */
  offOk = false,
): Promise<{ a: SessionAccount; set: { on: boolean; maxPosts: number } } | NextResponse> {
  if (req.method !== "GET" && !sameOrigin(req)) return answer({ result: "forbidden" }, 403);
  const a = await currentAccount(req);
  if (!a) return answer({ result: "signed-out" }, 401);
  if (otherAccount(req, a)) return answer({ result: "other-account" }, 409);
  if (accountBusy(a.id)) return answer({ result: "slow-down" }, 429);
  if (limit && tooManyFor(`${limit.name}:${a.id}`, limit.max, limit.minutes)) return answer({ result: "slow-down" }, 429);
  const set = await readSetting("instagram_import");
  if (!set.on && !offOk && req.method !== "DELETE") return answer({ result: "off" }, 403);
  if (req.method !== "GET" && a.suspended) return answer({ result: "suspended" }, 423);
  /* his plan has the import (server/plans.ts); disconnecting Instagram always works */
  if (!offOk && req.method !== "DELETE") {
    const plan = await planOf(a.id);
    if (!planHas(plan, "instagram")) return answer(planRefusal(plan, "instagram"), 403);
  }
  return { a, set };
}

/** The same first checks for "continue without an account" (components/guest.ts; app/api/instagram/guest): the guest
    mark (cookie) and no session (a signed-in merchant uses the routes above: 409 "signed-in"), a change only from
    Bastah's own pages, the guest import's ceiling and the call's own limit, both per visitor's address (429
    "slow-down"), and Diwan has the import on (403 "off"). Gives the setting, or the answer to send. */
export async function igGuestCall(
  req: NextRequest,
  limit: { name: string; max: number; minutes: number } | null,
  offOk = false,
): Promise<{ set: { on: boolean; maxPosts: number } } | NextResponse> {
  if (req.method !== "GET" && !sameOrigin(req)) return answer({ result: "forbidden" }, 403);
  if (readCookie(req.cookies, GUEST_COOKIE) !== "1") return answer({ result: "signed-out" }, 401);
  if (await currentAccount(req)) return answer({ result: "signed-in" }, 409);
  if (tooMany(req, "ig-guest", 120, 15)) return answer({ result: "slow-down" }, 429);
  if (limit && tooMany(req, limit.name, limit.max, limit.minutes)) return answer({ result: "slow-down" }, 429);
  const set = await readSetting("instagram_import");
  if (!set.on && !offOk) return answer({ result: "off" }, 403);
  return { set };
}
