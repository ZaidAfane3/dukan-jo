import type { NextRequest } from "next/server";
import { answer, guarded } from "@/server/auth";
import { igGuestCall } from "../guard";

export const dynamic = "force-dynamic";

/* «استيراد من إنستغرام» without an account ("Continue without an account", components/guest.ts; the owner's preview,
   owner 16 Dec 2026). The team's testing mode has no account, and Meta's sign-in needs one, so nothing is linked or
   imported there: the page only asks whether to show the button. Removed together with guest mode before launch
   (docs/ON-LAUNCH.md).

   GET: { on, maxPosts }: whether Diwan has the import on (platform setting instagram_import), and the most posts read.
   Refused: 401 "signed-out" (no guest mark), 409 "signed-in" (a merchant uses app/api/instagram), 429 "slow-down"
   (guard.ts igGuestCall, per visitor's address). */

export const GET = guarded(async (req: NextRequest) => {
  const g = await igGuestCall(req, null, true);
  if (!("set" in g)) return g;
  return answer({ result: "ok", on: g.set.on, maxPosts: g.set.maxPosts });
});
