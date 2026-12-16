import { answer, readJsonOr, tooManyFor, unreadable } from "@/server/auth";
import { previewCartAuto } from "@/server/storeCarts";
import { merchantRoute } from "@/server/tickets";

export const dynamic = "force-dynamic";

/* The merchant's preview of his automatic cart reminder (components/CartAutoReminders.tsx): the email exactly as the
   sweep sends it (server/storeCarts.ts previewCartAuto), for the choices on his page now, saved or not.
     POST /api/abandoned-carts/auto/preview { settings, lang: "ar" | "en" } -> { subject, from, html }
   Nothing is saved or sent. 400 "invalid" with { problem } when a choice can't be kept, 429 "slow-down". */
const MAX_BODY = 8_000;

export const POST = merchantRoute(async (req, me) => {
  /* redrawn as he types (the page waits a moment between): room for that, not for a script */
  if (tooManyFor(`cart-auto-preview:${me.id}`, 240, 1)) return answer({ result: "slow-down" }, 429);
  const read = await readJsonOr(req, MAX_BODY);
  if (!("body" in read)) return unreadable(read.why);
  const r = await previewCartAuto(me.id, read.body);
  return answer(r.body, r.status);
});
