import { answer, currentAccount, otherAccount, readJsonOr, tooManyFor, unreadable } from "@/server/auth";
import { cartAutoOf, saveCartAuto } from "@/server/storeCarts";
import { merchantRoute } from "@/server/tickets";

export const dynamic = "force-dynamic";

/* The signed-in merchant's automatic cart reminders (Marketing > Automatic reminders, components/CartAutoReminders.tsx;
   server/storeCarts.ts). Only his own store's: the account comes from his session.
     GET /api/abandoned-carts/auto -> { settings, limits: { on, max, gapHours }, coupons: [{ id, code, name }], english }
     PUT /api/abandoned-carts/auto { on, first, second, third, items, message, text: { ar, en }, coupon }
                                   -> { settings }
   Answers 400 "invalid" with { problem: "first" | "second" | "third" | "text" | "coupon", long? } (components/
   cartReminderRules.ts checkCartAuto: a time that is not one of the choices is refused; steps past Diwan's most are dropped and a step under its gap moves to the next choice that keeps it), 403 "plan" (turning them on while his plan has none; ones on already can still be changed), 409 "other-account" (the page was signed in as
   another account), 423 "suspended", 413 "too-big", 429 "slow-down". */
const MAX_BODY = 8_000;

export const GET = merchantRoute(async (_req, me) => answer({ result: "ok", ...(await cartAutoOf(me.id)) }));

export const PUT = merchantRoute(async (req, me) => {
  if (otherAccount(req, me)) return answer({ result: "other-account" }, 409);
  /* a store Bastah suspended changes nothing, like its other saves */
  if ((await currentAccount(req))?.suspended) return answer({ result: "suspended" }, 423);
  if (tooManyFor(`cart-auto:${me.id}`, 60, 10)) return answer({ result: "slow-down" }, 429);
  const read = await readJsonOr(req, MAX_BODY);
  if (!("body" in read)) return unreadable(read.why);
  const r = await saveCartAuto(me.id, read.body);
  return answer(r.body, r.status);
});
