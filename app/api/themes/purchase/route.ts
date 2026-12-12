import type { NextRequest } from "next/server";
import { THEME_PAYS, type ThemePay } from "@/components/diwan/platformSettings";
import { FREE_THEME_IDS } from "@/components/platformDefaults";
import { answer, currentAccount, guarded, readJson, sameOrigin, tooMany } from "@/server/auth";
import { livePrice } from "@/server/catalog";
import { db } from "@/server/db";
import { readSettings } from "@/server/settings";

export const dynamic = "force-dynamic";

/* A theme the merchant bought from the theme store: { themeId, method }. The price comes from the theme store's list on
   the server (catalog_themes, run from Diwan; server/catalog.ts livePrice), never from the page, and only a theme live in
   the store can be bought. The free themes every store has (components/platformDefaults.ts FREE_THEME_IDS) cost nothing.
   The way to pay must be one the theme checkout offers and Diwan has on (payment_methods). One record per shop and theme:
   buying it again changes nothing.
   Prototype: the checkout takes no money yet, so this is the record of what was "bought" and at what price.
   Answers "ok", "invalid" (not a theme in the store), "method-off" (that way to pay is not open), "price-changed" (the
   price sent, the one the checkout showed, is no longer the store's). */
export const POST = guarded(async (req: NextRequest) => {
  if (!sameOrigin(req)) return answer({ result: "forbidden" }, 403);
  if (tooMany(req, "theme-purchase", 60, 60)) return answer({ result: "slow-down" }, 429);
  const a = await currentAccount(req);
  if (!a) return answer({ result: "none" }, 401);
  const body = await readJson(req, 1_000);
  const themeId = body?.themeId;
  const listed = await livePrice(themeId);
  if (listed === null) return answer({ result: "invalid" }, 400);
  /* the price the checkout showed: when staff changed it in Diwan since, nothing is bought and the page shows the new one */
  if (!(FREE_THEME_IDS as readonly unknown[]).includes(themeId) && typeof body?.price === "number" && Math.abs(body.price - listed) > 0.0005) return answer({ result: "price-changed", price: listed }, 409);
  const s = await readSettings(["payment_methods"] as const);
  const method = THEME_PAYS.find((m) => m === body?.method) as ThemePay | undefined;
  if (!method || !s.payment_methods[method].on) return answer({ result: "method-off" }, 400);
  const price = (FREE_THEME_IDS as readonly unknown[]).includes(themeId) ? 0 : listed;
  await (await db()).query(
    `INSERT INTO theme_purchases (account_id, theme_id, price, method) VALUES ($1, $2, $3, $4) ON CONFLICT (account_id, theme_id) DO NOTHING`,
    [a.id, themeId, price, method],
  );
  return answer({ result: "ok" });
});
