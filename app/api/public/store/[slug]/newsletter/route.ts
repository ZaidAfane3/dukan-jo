import type { NextRequest } from "next/server";
import { onceByKey } from "@/server/onceKey";
import { answer, reserveTry, sameOrigin, storeForLimits, storeKey, tooMany, readJsonOr, unreadable } from "@/server/auth";
import { formOk } from "@/server/forms";
import { newsletterSignup } from "@/server/storeSignups";

export const dynamic = "force-dynamic";

/* A visitor leaves an email in a store's newsletter block: POST /api/public/store/<link name>/newsletter
   { email, lang, page?, product? }, without a session. server/storeSignups.ts checks the store is open (like an
   order) and keeps the email, sealed, once per store, for the store's merchant only. Nothing is sent to the email.

   Limits: only from Bastah's own pages (the same origin check as the other routes), a small body, a few sign-ups per
   visitor and a ceiling per store from every visitor together, so a script can't fill a store's list.
   Answers: 200 "ok", 200 "already" (on the list already, or it stopped or paused the store's emails: nothing changed;
   owner decision 2026-11-24), 400 "invalid", 404 "none",
   409 "closed", 403 "forbidden", 413 "too-big", 429 "slow-down". */

const MAX_BODY = 600;

export async function POST(req: NextRequest, ctx: { params: Promise<{ slug: string }> }) {
  const p = await ctx.params;
  try {
    if (!sameOrigin(req)) return answer({ result: "forbidden" }, 403);
    /* per visitor: a person signs up once or twice, a family on one connection a few times */
    if (tooMany(req, "store-newsletter", 10, 15)) return answer({ result: "slow-down" }, 429);
    return await onceByKey("visitor", req, async () => {
      const read = await readJsonOr(req, MAX_BODY);
      if (!("body" in read)) return unreadable(read.why);
      if (!formOk("storeNewsletter", read.body)) return answer({ result: "invalid" }, 400);
      /* per store, from every visitor together: only sign-ups that went through count */
      const shop = await storeForLimits(p.slug);
      if (!shop) return answer({ result: "none" }, 404);
      const shopKey = storeKey("store-newsletter-shop", shop);
      /* taken before the database wait, so requests sent at the same moment can't all pass the look; given back when
         nothing was kept (as store orders, F10; "already" kept nothing either) */
      const back = reserveTry(shopKey, 300, 60);
      if (!back) return answer({ result: "slow-down" }, 429);
      let r: Awaited<ReturnType<typeof newsletterSignup>> | null = null;
      try {
        r = await newsletterSignup(p.slug, read.body);
        return answer(r.body, r.status);
      } finally {
        if (r?.status !== 200 || r.body.result !== "ok") back();
      }
    });
  } catch (e) {
    console.error("[store newsletter]", p.slug, e);
    return answer({ result: "error" }, 503);
  }
}
