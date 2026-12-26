import { answer } from "@/server/auth";
import { db } from "@/server/db";
import { readSetting } from "@/server/settings";
import { prepareShops } from "@/server/shops";
import { staffRoute } from "@/server/staff";
import { REAL_STORE_ORDER } from "@/server/orderSql";

export const dynamic = "force-dynamic";

/* How far the shops that signed up in a period got: signed up, finished setup (6 of 6), added a product, published (opened to
   customers at least once), got a first order. period: 7, 30 or 90 (days) or all. Each step counts the shops that reached it, whatever the
   order they did things in.
   heard: how the same shops' merchants heard about Bastah (the «كيف سمعت عن بسطة؟» pop-up, components/HeardAbout.tsx):
   a count per answer, each with its words from Diwan's heard_about setting (null for a choice since removed: shown by
   its id), how many skipped it and how many have not answered yet. Accounts made before the question are left out. */
export const GET = staffRoute("shops.read", async (req) => {
  await prepareShops();
  const raw = req.nextUrl.searchParams.get("period");
  const days = raw === "7" ? 7 : raw === "30" ? 30 : raw === "90" ? 90 : null;
  const { rows } = await (await db()).query(
    `SELECT count(*)::int AS signed_up,
            count(*) FILTER (WHERE setup_done >= 6)::int AS setup,
            count(*) FILTER (WHERE product_count > 0 OR first_product_at IS NOT NULL)::int AS product,
            /* published: opened to customers at least once. Since 15 Dec 2026 a finished setup leaves the store closed
               («جاهز، لم يُفتح بعد») until its merchant opens it, so being published (or published_at) no longer says that */
            count(*) FILTER (WHERE opened_at IS NOT NULL)::int AS published,
            /* a platform figure: only an order a customer placed on its page that is not a card/CliQ test order (the
               merchant's own rule, server/shops.ts STORE_ORDERS_SQL); orders he added himself are not counted here
               (STORE_PAGE_SQL) */
            count(*) FILTER (WHERE EXISTS (SELECT 1 FROM store_orders o WHERE o.account_id = shops.account_id AND ${REAL_STORE_ORDER()}))::int AS ordered
       FROM shops WHERE $1::int IS NULL OR created_at > now() - make_interval(days => $1::int)`,
    [days],
  );
  const pool = await db();
  const [heardRows, set] = await Promise.all([
    pool.query(
      /* not answered yet: choice NULL, never a word that could also be a choice's id (Diwan may name one "waiting") */
      `SELECT a.heard_about AS choice, count(*)::int AS n
         FROM shops s JOIN accounts a ON a.id = s.account_id
        WHERE ($1::int IS NULL OR s.created_at > now() - make_interval(days => $1::int))
          AND (a.heard_about IS NOT NULL OR a.heard_about_at IS NULL)
        GROUP BY 1`,
      [days],
    ),
    readSetting("heard_about"),
  ]);
  const count = (id: string | null) => Number(heardRows.rows.find((r) => r.choice === id)?.n ?? 0);
  const picked = heardRows.rows.filter((r) => r.choice !== null && r.choice !== "skip");
  /* Diwan's order first (with the ones nobody picked), then "other", then choices since removed */
  const listed = [...set.choices.map((c) => c.id), "other"];
  const choices = [
    ...set.choices.map((c) => ({ id: c.id, label: { en: c.en, ar: c.ar }, n: count(c.id) })),
    ...(set.other || count("other") ? [{ id: "other", label: null, n: count("other") }] : []),
    ...picked.filter((r) => !listed.includes(r.choice)).map((r) => ({ id: String(r.choice), label: null, n: Number(r.n) })),
  ];
  const heard = { on: set.on, choices, skipped: count("skip"), waiting: count(null) };
  return answer({ result: "ok", period: days ? String(days) : "all", ...rows[0], heard });
});
