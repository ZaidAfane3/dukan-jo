import type { NextRequest } from "next/server";
import { answer, reserveTry, sameOrigin, tooMany, readJsonOr, unreadable } from "@/server/auth";
import { contactMessage } from "@/server/storeContact";

export const dynamic = "force-dynamic";

/* A visitor sends a message from a store's contact form: POST /api/public/store/<link name>/contact
   { name, email?, phone?, message, lang, page?, website, took }, without a session. server/storeContact.ts checks the
   store is open and puts the message in its merchant's bell and email.

   Limits: only from Bastah's own pages (sameOrigin), a small body, a few messages per visitor, and a ceiling per store
   from every visitor together, so a script can't flood a merchant. Answers: 200 "ok", 400 "invalid" (with the fields),
   404 "none" (no such store, or its page shows no contact form), 409 "closed", 403 "forbidden", 413 "too-big", 429 "slow-down". */

const MAX_BODY = 6000;

export async function POST(req: NextRequest, ctx: { params: Promise<{ slug: string }> }) {
  const p = await ctx.params;
  try {
    if (!sameOrigin(req)) return answer({ result: "forbidden" }, 403);
    /* per visitor: a person writes once or twice, a few more after a mistake */
    if (tooMany(req, "store-contact", 5, 15)) return answer({ result: "slow-down" }, 429);
    const read = await readJsonOr(req, MAX_BODY);
    if (!("body" in read)) return unreadable(read.why);
    /* per store, from every visitor together: only messages that were kept count (given back otherwise) */
    const back = reserveTry(`store-contact-shop:${String(p.slug ?? "").toLowerCase().slice(0, 64)}`, 60, 60);
    if (!back) return answer({ result: "slow-down" }, 429);
    let r: Awaited<ReturnType<typeof contactMessage>> | null = null;
    try {
      r = await contactMessage(p.slug, read.body);
      return answer(r.body, r.status);
    } finally {
      if (!r?.kept) back();
    }
  } catch (e) {
    console.error("[store contact]", p.slug, e);
    return answer({ result: "error" }, 503);
  }
}
