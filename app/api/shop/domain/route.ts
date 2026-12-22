import type { NextRequest, NextResponse } from "next/server";
import { answer, currentAccount, guarded, otherAccount, readJsonOr, sameOrigin, tooManyFor, unreadable, type SessionAccount } from "@/server/auth";
import { readSetting } from "@/server/settings";
import { planHas, planOf, planRefusal } from "@/server/plans";
import { cleanDomain, recordName } from "@/components/customDomain";
import { checkDomain, claimDomain, domainAddresses, domainInfo, domainTarget, removeDomain } from "@/server/customDomains";

export const dynamic = "force-dynamic";

/* «اربط نطاقك الخاص» / "Connect your own domain" (owner, 16 Dec 2026; components/CustomDomainCard.tsx,
   server/customDomains.ts): the store's own domain, pointed at Bastah: a root domain (example.com) with an A record for
   "@" and a CNAME for www, or a sub-name (shop.example.com) with one CNAME.

   GET: { on, target, ipv4, ipv6, domain: DomainInfo | null, name? }: whether Diwan has it on, the address his CNAME
   records must name (target), Bastah's server addresses his root's A (and AAAA) records must name (ipv4 is the
   placeholder until CUSTOM_DOMAIN_IP is set; ipv6 empty: no AAAA record), and his domain with where it stands (name: the
   record's Name for it, "shop" for shop.example.com, "" for a root domain, which registrars write "@").
   PUT { domain }: keeps the domain as his (in place of any he had; www.example.com is kept as example.com) and checks it
   at once. Refused: 400 "invalid" with
   why (components/customDomain.ts DomainProblem), 409 "taken" (another store connected it first), 403 "plan" (his plan has no own domain).
   POST: checks his domain with DNS now ("Check now", and the page's own re-checks). checked: false when DNS could not
   answer in time (the state is as before). 404 "none" when he has no domain.
   DELETE: forgets his domain.

   Every call: signed in, the page's account is the session's (409 "other-account"), a change only from Bastah's own pages
   (403 "forbidden"), not suspended (423), within the merchant routes' ceiling and this route's limits (429 "slow-down"),
   and Diwan has it on (platform setting custom_domains; off: 403 "off", GET answers with on false). The checks only ask
   DNS, never open the domain. A guest ("continue without an account") gets 401 like any visitor. */

async function domainCall(req: NextRequest, limit: { name: string; max: number; minutes: number } | null, offOk = false): Promise<{ a: SessionAccount; on: boolean } | NextResponse> {
  if (req.method !== "GET" && !sameOrigin(req)) return answer({ result: "forbidden" }, 403);
  const a = await currentAccount(req);
  if (!a) return answer({ result: "signed-out" }, 401);
  if (otherAccount(req, a)) return answer({ result: "other-account" }, 409);
  if (tooManyFor(`merchant:${a.id}`, 600, 10)) return answer({ result: "slow-down" }, 429);
  if (limit && tooManyFor(`${limit.name}:${a.id}`, limit.max, limit.minutes)) return answer({ result: "slow-down" }, 429);
  const { on } = await readSetting("custom_domains");
  if (!on && !offOk) return answer({ result: "off" }, 403);
  if (req.method !== "GET" && a.suspended) return answer({ result: "suspended" }, 423);
  return { a, on };
}

/* the addresses his records name: the CNAME target and Bastah's server addresses */
function setup() {
  const { v4, v6 } = domainAddresses();
  return { target: domainTarget(), ipv4: v4, ipv6: v6 };
}

/* what every answer carries: the addresses and his domain, with its record's Name */
async function state(accountId: string) {
  const domain = await domainInfo(accountId);
  return { ...setup(), domain, ...(domain ? { name: recordName(domain.domain).name } : {}) };
}

export const GET = guarded(async (req: NextRequest) => {
  const g = await domainCall(req, { name: "domain-read", max: 120, minutes: 10 }, true);
  if (!("a" in g)) return g;
  if (!g.on) return answer({ result: "ok", on: false, ...setup(), domain: null });
  return answer({ result: "ok", on: true, ...(await state(g.a.id)) });
});

export const PUT = guarded(async (req: NextRequest) => {
  const g = await domainCall(req, { name: "domain-save", max: 20, minutes: 15 });
  if (!("a" in g)) return g;
  /* connecting one needs a plan that has it (server/plans.ts); a domain already connected keeps working, is still
     checked and can be removed */
  const plan = await planOf(g.a.id);
  if (!planHas(plan, "ownDomain")) return answer(planRefusal(plan, "ownDomain"), 403);
  const read = await readJsonOr(req, 2_000);
  if (!("body" in read)) return unreadable(read.why);
  const clean = cleanDomain(read.body.domain, domainTarget());
  if (!clean.ok) return answer({ result: "invalid", why: clean.why }, 400);
  if ((await claimDomain(g.a.id, clean.host)) === "taken") return answer({ result: "taken" }, 409);
  const done = await checkDomain(g.a.id);
  return answer({ result: "ok", on: true, checked: done?.checked ?? false, ...(await state(g.a.id)) });
});

export const POST = guarded(async (req: NextRequest) => {
  /* "Check now" and the page's re-checks (every minute while it is open, for a while): each one asks DNS */
  const g = await domainCall(req, { name: "domain-check", max: 40, minutes: 15 });
  if (!("a" in g)) return g;
  const done = await checkDomain(g.a.id);
  if (!done) return answer({ result: "none", on: true, ...(await state(g.a.id)) }, 404);
  return answer({ result: "ok", on: true, checked: done.checked, ...(await state(g.a.id)) });
});

export const DELETE = guarded(async (req: NextRequest) => {
  const g = await domainCall(req, { name: "domain-save", max: 20, minutes: 15 });
  if (!("a" in g)) return g;
  await removeDomain(g.a.id);
  return answer({ result: "ok", on: true, ...setup(), domain: null });
});
