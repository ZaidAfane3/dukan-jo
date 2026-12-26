import type { NextRequest } from "next/server";
import { onceByKey } from "@/server/onceKey";
import { answer, reserveTry, sameOrigin, storeForLimits, storeKey, tooMany, readJsonOr, unreadable } from "@/server/auth";
import { formProblems } from "@/server/forms";
import { contactMessage } from "@/server/storeContact";

export const dynamic = "force-dynamic";

/* A visitor sends a message from a store's contact form: POST /api/public/store/<link name>/contact
   { name, email?, phone?, message, lang, page?, website, took }, without a session. server/storeContact.ts checks the
   store is open and puts the message in its merchant's bell and email.

   Limits: only from Bastah's own pages (sameOrigin), a small body, a few messages per visitor, a ceiling per store
   from every visitor together, so a script can't flood a merchant, and one for all stores together, so contact emails
   can't crowd out Bastah's other emails: past that one a message is still kept in the merchant's bell, only its email
   is skipped, so a flood across stores never switches off every store's contact form. Answers: 200 "ok", 400 "invalid" (with the fields),
   404 "none" (no such store, or its page shows no contact form), 409 "closed", 403 "forbidden", 413 "too-big", 429 "slow-down". */

const MAX_BODY = 6000;

export async function POST(req: NextRequest, ctx: { params: Promise<{ slug: string }> }) {
  const p = await ctx.params;
  try {
    if (!sameOrigin(req)) return answer({ result: "forbidden" }, 403);
    /* per visitor: a person writes once or twice, a few more after a mistake */
    if (tooMany(req, "store-contact", 5, 15)) return answer({ result: "slow-down" }, 429);
    return await onceByKey("visitor", req, async () => {
      const read = await readJsonOr(req, MAX_BODY);
      if (!("body" in read)) return unreadable(read.why);
      const bad = formProblems("storeContact", read.body);
      if (bad) return answer({ result: "invalid", fields: bad }, 400);
      /* the store first: nothing is counted for a link name no store has (server/auth.ts storeForLimits) */
      const shop = await storeForLimits(p.slug);
      if (!shop) return answer({ result: "none" }, 404);
      /* per store, from every visitor together: only messages that were kept count (given back otherwise) */
      const back = reserveTry(storeKey("store-contact-shop", shop), 60, 60);
      if (!back) return answer({ result: "slow-down" }, 429);
      /* every store together: each kept message sends an email at once (unpaced), and Resend takes only a few a second, so
         a flood across many stores could hold up sign-in codes (server/resendPace.ts). Past this ceiling the message is
         still kept (his bell), with no email. Given back when not kept. */
      const backAll = reserveTry("store-contact-all", 120, 60);
      let r: Awaited<ReturnType<typeof contactMessage>> | null = null;
      try {
        r = await contactMessage(p.slug, read.body, { email: !!backAll });
        return answer(r.body, r.status);
      } finally {
        if (!r?.kept) {
          back();
          backAll?.();
        }
      }
    });
  } catch (e) {
    console.error("[store contact]", p.slug, e);
    return answer({ result: "error" }, 503);
  }
}
