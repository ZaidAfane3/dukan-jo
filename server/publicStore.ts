import { PUBLIC_PRODUCT_FIELDS, salesRanks, type PublicSetup, type PublicStore, type PublicStoreOpen } from "@/components/publicStore";
import { ordersPaused, planOf } from "./plans";
import { inBin, SIZE_MAX, sizeName } from "@/components/safeOrder";
import { storeReturns } from "./returns";
import { cleanColours, cleanCoupon, cleanProductWords, parseList, PRODUCT_MAX } from "@/components/records";
import { freeDeliveryShown } from "@/components/discounts";
import { readSettings } from "./settings";
import { PLAN_NUMBER_MAX } from "@/components/plans";
import { publicDiscounts } from "./storeOrders";
import { cleanLine, cleanLines, safeStoredImage, SLUG_RULE } from "@/components/safe";
import { cleanSetup } from "@/components/safeAccount";
import { safePicture, sanitizeDesign, sanitizePages } from "@/components/safeDesign";
import { defaultConfig, type PageRef, type StorefrontConfig } from "@/components/storefront/config";
import { shownBlocks, shownDesign } from "@/components/storefront/shownDesign";
import { stripPaidLooks, withLookOf } from "@/components/themeLooks";
import { db } from "./db";
import { courierApproved } from "./courierProof";
import { keepLegalPages } from "./legalPages";
import { legalOf, pagesForShow } from "@/components/diwan/platformSettings";
import { themeInUse, themeOwner } from "./themeOwnership";
import { storeOnlyLang } from "@/components/storeEnglish";
import { storeLangOf } from "./storeEnglish";
import { wordsInOnly } from "@/components/productWords";
import { withoutMegaMenu } from "@/components/storefront/categoryLinks";
import { shownRatings } from "./storeRatings";
import { returnDaysOf } from "@/components/returnsPromise";
import { publicCategoryList } from "@/components/storefront/categories";
import { savedCategories } from "@/components/store/categories";
import { joinSavedKeys } from "./store/read";
import { parsed } from "./rowValues";
import { isObj } from "@/components/isObj";

/* A store as anyone sees it at its address (app/[slug] and GET /api/public/store/<slug>). The shop is found by its link
   name in the shops table; its saved data (store_data, opened by db()) is read only for the few keys a storefront
   shows, and each of those is cut down to what a visitor may see before it leaves this file. Orders, customers,
   subscribers, settings and anything about the account are never read here at all. Of the discounts (seen-coupons)
   only the automatic ones that run leave this file, without their uses (server/storeOrders.ts publicDiscounts): codes
   never do.

   - no shop with that link: null (the page answers "not found")
   - suspended by Bastah: only "unavailable", nothing about the store
   - not published yet (its design was never saved): only its name and its one language, for a "not open yet" page
   - paused by the merchant: its name, logo, colour, one language and his "back soon" message
   - open: the store's public setup, design (with the free default theme in place of a paid theme it did not buy, and
     without the looks of one), visible products (with Diwan's «الأكثر مبيعًا» on, each one's place in the store's online
     sales, never how many sold), published pages (of a hidden block only its place: storefront/shownDesign.ts), free delivery offer and automatic discounts */

/* the only keys of the merchant's saved data this file ever asks the database for. Of "seen-themes" only the theme in
   use is read (server/themeOwnership.ts themeInUse), to know whether the store bought it; nothing of it is sent out. */
const READ_KEYS = ["seen-setup", "seen-storefront", "seen-products", "seen-pages", "seen-maintenance", "seen-themes", "seen-coupons", "seen-categories"];

const strings = (v: unknown, max: number) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, max) : undefined);

/* one saved product, with only the parts a storefront reads; the storefront checks each value again (toStoreProduct).
   Its words and pictures are cleaned here too, with the helpers the dashboard and the store page use (cleanLine and
   cleanLines with the product limits, safeStoredImage), so the public answer never carries markup, control characters
   or a picture address the page would not show (a link to another site, javascript:, SVG data), whoever reads it. */
const TEXT_MAX: Partial<Record<string, number>> = { name: PRODUCT_MAX.name, brand: PRODUCT_MAX.brand, notes: PRODUCT_MAX.notes, badge: PRODUCT_MAX.badge, category: PRODUCT_MAX.category };
function publicProduct(p: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const words = cleanProductWords(p);
  for (const k of PUBLIC_PRODUCT_FIELDS) {
    const v = p[k];
    if (v === undefined || v === null) continue;
    if (k === "nameAr" || k === "nameEn" || k === "descriptionAr" || k === "descriptionEn" || k === "notesAr" || k === "notesEn" || k === "badgeAr" || k === "badgeEn") {
      if (words[k]) out[k] = words[k];
    } else if (k === "categories") out[k] = strings(v, 20)?.map((c) => cleanLine(c, PRODUCT_MAX.category)).filter(Boolean);
    else if (k === "images") out[k] = strings(v, 8)?.map(safeStoredImage).filter(Boolean);
    else if (k === "sizeChart") {
      const chart = safeStoredImage(v);
      if (chart) out[k] = chart;
    } else if (k === "description") {
      const d = cleanLines(v, PRODUCT_MAX.description);
      if (d) out[k] = d;
    } else if (TEXT_MAX[k] !== undefined) out[k] = cleanLine(v, TEXT_MAX[k]);
    else if (k === "colours") {
      /* each colour's id, names, swatch, stock and (with a picture for each colour) its own pictures, cleaned as the
         dashboard cleans them; none: left out */
      const colours = cleanColours(p, safeStoredImage);
      if (colours.length) out[k] = colours;
    } else if (k === "sizes") {
      /* each size's name and stock only, and the names it had before he renamed it: a basket kept under one finds it */
      if (Array.isArray(v)) out[k] = v.filter(isObj).slice(0, 40).map((z) => ({ name: z.name, quantity: z.quantity, ...(strings(z.was, SIZE_MAX.was)?.length ? { was: strings(z.was, SIZE_MAX.was)?.map(sizeName) } : {}) }));
    } else if (k === "focus") {
      if (isObj(v)) out[k] = { x: v.x, y: v.y, ...(v.zoom !== undefined ? { zoom: v.zoom } : {}) };
    } else if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") out[k] = v;
  }
  return out;
}

type ShopRow = { account_id: string; name: string; slug: string; color: string; status: string; paused: boolean; published: boolean };

/** A shop's row and its saved data as one trip to the database read them (storeRows), before anything else is asked */
export type StoreRows = { shop: ShopRow; data: Map<string, string> };

/** The first and only read of a store's own data: the shop at this link name and, beside it, its saved keys (READ_KEYS).
    null when no shop has the link. publicStore goes on from it; the store's page also draws its loading screen from it
    (storeLoadingLook) while the rest is asked. */
export async function storeRows(slug: string): Promise<StoreRows | null> {
  const name = String(slug ?? "").toLowerCase();
  if (!SLUG_RULE.test(name)) return null;
  const pool = await db();
  /* one trip to the database: the shop, and beside it one row per saved key it has (none: one row with key null). A
     suspended shop's saved data is not read at all. */
  const { rows } = await pool.query(
    `SELECT s.account_id, s.name, s.slug, s.color, s.status, s.paused, s.published, d.key, d.value
       FROM (SELECT account_id, name, slug, color, status, paused, published FROM shops WHERE lower(slug) = $1 LIMIT 1) s
       ${joinSavedKeys("d", "s.account_id", "$2")} AND s.status <> 'suspended'`,
    [name, READ_KEYS],
  );
  const first = rows[0] as (ShopRow & { key: string | null; value: string | null }) | undefined;
  if (!first) return null;
  const shop: ShopRow = { account_id: first.account_id, name: first.name, slug: first.slug, color: first.color, status: first.status, paused: first.paused, published: first.published };
  const data = new Map<string, string>();
  for (const r of rows as { key: string | null; value: string | null }[]) if (r.key !== null && r.value !== null) data.set(r.key, r.value);
  return { shop, data };
}

/* the platform settings the shaping below reads */
const SHAPE_SETTINGS = ["product_colours", "discount_features", "store_english", "mega_menu", "store_legal_templates", "info_pages", "best_selling"] as const;
type ShapeSettings = Awaited<ReturnType<typeof readSettings<(typeof SHAPE_SETTINGS)[number]>>>;

/** What the store will look like, for its loading screen only (app/[slug]/page.tsx): shaped by the same code as publicStore
    from the store's own rows and Bastah's settings, read side by side, without the further questions publicStore asks one
    after the other (whether it bought its theme, its courier's proof, CliQ, the legal pages kept for it). Never sent as
    the store: the page draws it with every word and picture held back (StorefrontTheme `skeleton`), and the real store
    replaces it as soon as publicStore has answered. Nothing is written. */
export async function storeLoadingLook(rows: StoreRows): Promise<PublicStore> {
  if (rows.shop.status === "suspended") return { status: "unavailable" };
  const pool = await db();
  const s = await readSettings(SHAPE_SETTINGS);
  const shaped = await shapePublicStore(
    rows.shop,
    rows.data,
    /* a store with no design of its own (or whose theme falls back) is drawn with the starter design, as publicStore does */
    async () => (await pool.query(`SELECT value FROM platform_settings WHERE key = 'starter_template'`)).rows[0]?.value ?? null,
    /* the same theme check as the real store: a paid theme the store did not buy is never drawn, not even while loading */
    () => themeOwner(pool, rows.shop.account_id),
    undefined,
    s,
  );
  if (shaped.status === "open" && shaped.pages) shaped.pages = pagesForShow(shaped.pages as Parameters<typeof pagesForShow>[0], s.store_legal_templates, s.info_pages);
  return shaped;
}

/** The store at this link name, as its visitors may see it, or null when no shop has it. `read`: its rows, when the page
    read them already (storeRows), so they are not asked for twice. */
export async function publicStore(slug: string, read?: StoreRows | null): Promise<PublicStore | null> {
  const got = read === undefined ? await storeRows(slug) : read;
  if (!got) return null;
  const { shop, data } = got;
  if (shop.status === "suspended") return { status: "unavailable" };
  const pool = await db();
  /* a live store that never saved its pages gets the legal pages' text as it is today, kept as its own
     (server/legalPages.ts), so a later change in Diwan does not change a live store's terms. If that can't be done now,
     the store is served as before and it is tried again on the next visit. */
  if (shop.published && !data.has("seen-pages")) {
    const kept = await keepLegalPages(pool, shop.account_id).catch((e) => (console.error("[pages] keeping legal pages", shop.account_id, e), null));
    if (kept !== null) data.set("seen-pages", kept);
  }
  const shaped = await shapePublicStore(
    shop,
    data,
    async () => {
      const t = await pool.query(`SELECT value FROM platform_settings WHERE key = 'starter_template'`);
      return t.rows[0]?.value ?? null;
    },
    /* asked only for a store that is open and has a design of its own */
    () => themeOwner(pool, shop.account_id),
    /* asked only for an open store that delivers with its own courier: approved for that courier (its phone) */
    (phone) => courierApproved(pool, shop.account_id, phone),
  );
  /* closed: its page is in the store's one language too (a store not live yet has it in its draft); a failure says none */
  if (shaped.status === "paused" || shaped.status === "soon") {
    const only = await storeLangOf(pool, String(shop.account_id)).catch((e) => (console.error("[store language]", shop.account_id, e), "both" as const));
    return only === "both" ? shaped : { ...shaped, onlyLang: only };
  }
  /* the days its customers can ask for a return in, null when they can't: what its pages promise. A failure promises none */
  const returnDays = shaped.status === "open" ? await storeReturns(shop.account_id).then(returnDaysOf).catch((e) => (console.error("[returns]", shop.account_id, e), null)) : null;
  /* a policy with «استخدم السياسة التلقائية» on shows Diwan's template as it is now, and with the formatting switched
     off in Diwan every page shows its plain text (platformSettings.ts pagesForShow) */
  if (shaped.status === "open" && shaped.pages) {
    const s = await readSettings(["store_legal_templates", "info_pages"]);
    shaped.pages = pagesForShow(shaped.pages as Parameters<typeof pagesForShow>[0], s.store_legal_templates, s.info_pages, returnDays);
  }
  /* the ratings its customers allowed on its page (its reviews block shows them): a failure here never stops the store */
  if (shaped.status === "open") {
    const ratings = await shownRatings(shop.account_id).catch((e) => (console.error("[ratings]", shop.account_id, e), []));
    if (ratings.length) shaped.ratings = ratings;
    /* it takes no new orders for now (server/freeStart.ts): said on the store and in its cart; never why */
    if (await planOf(shop.account_id).then(ordersPaused).catch((e) => (console.error("[free start]", shop.account_id, e), false))) shaped.ordersPaused = true;
    if (returnDays) {
      shaped.returns = true;
      shaped.returnDays = returnDays;
    }
  }
  return shaped;
}

/** What the return page of a store its merchant paused needs (app/[slug] ?account=returns): the store's look, language and
    return policy as it has them open, with nothing to buy and no contact numbers. The days to return go on while it is
    paused, so its customers can still ask here. Null for any other store: open, suspended, or never opened yet. */
export async function returnsWhilePaused(read: StoreRows): Promise<PublicStoreOpen | null> {
  const { shop, data } = read;
  if (!shop.paused || !shop.published || shop.status === "suspended") return null;
  const maint = parsed(data.get("seen-maintenance"));
  if (isObj(maint) && maint.ready === true) return null;
  const s = await storeLoadingLook({ shop: { ...shop, paused: false }, data });
  if (s.status !== "open") return null;
  /* its policy says the days it takes returns for, as while it is open */
  const [days, t] = await Promise.all([storeReturns(shop.account_id).then(returnDaysOf).catch((e) => (console.error("[returns]", shop.account_id, e), null)), readSettings(["store_legal_templates", "info_pages"])]);
  const pages = s.pages?.filter((p) => legalOf(p as Parameters<typeof legalOf>[0]) === "returns");
  const look = (d: unknown) => (isObj(d) ? { theme: d.theme, identity: d.identity } : null);
  const { name, description, color, slug, logo } = s.setup;
  return {
    status: "open",
    setup: { name, description, color, slug, logo, phone: "", whatsapp: "", pickup: false, shipping: null },
    design: look(s.design),
    template: look(s.template),
    products: [],
    pages: pages ? pagesForShow(pages as Parameters<typeof pagesForShow>[0], t.store_legal_templates, t.info_pages, days) : s.pages,
    freeDelivery: { on: false, min: 0 },
    ...(s.onlyLang ? { onlyLang: s.onlyLang } : {}),
  };
}

/** What a visitor may see of a shop, from its shops row and its saved data (only READ_KEYS are looked at). `starter`
    gives Bastah's starter design, asked only when the store has no design of its own. */
export async function shapePublicStore(
  shop: ShopRow,
  data: Map<string, string>,
  starter: () => Promise<unknown>,
  owner?: () => Promise<(themeId: string) => boolean>,
  courierOk?: (phone: string) => Promise<boolean>,
  /* Bastah's settings, when they were read already (storeLoadingLook); otherwise read here */
  settings?: ShapeSettings,
): Promise<PublicStore> {
  const setting = <K extends (typeof SHAPE_SETTINGS)[number]>(keys: readonly K[]): Promise<Pick<ShapeSettings, K>> => (settings ? Promise.resolve(settings) : readSettings(keys));
  if (shop.status === "suspended") return { status: "unavailable" };
  const setup = cleanSetup(parsed(data.get("seen-setup")));
  const storeName = setup?.name || shop.name || "";
  const color = setup?.color || (/^#[0-9a-f]{6}$/i.test(shop.color) ? shop.color : "#ae72ff");
  const logo = setup?.logo ?? "";

  if (!shop.published) return { status: "soon", name: storeName };
  /* closed since its setup ended and never opened yet (components/maintenance.ts `ready`, owner 15 Dec 2026): to
     visitors it is still "coming soon", not "under maintenance" */
  const maint = parsed(data.get("seen-maintenance"));
  if (shop.paused && isObj(maint) && maint.ready === true) return { status: "soon", name: storeName };
  if (shop.paused) {
    /* the logo his open store and his own preview of the paused page show (resolveLogo, app/(merchant)/store/StorePreview.tsx): the
       designer's choice of logo, read from his saved design and nothing else of it. "auto" is the setup logo, a picture
       of his own is that picture (cleaned like every picture of a design), a letter or a sample mark is no picture (the
       page draws the first letter on the store colour). */
    const saved = parsed(data.get("seen-storefront"));
    const id = isObj(saved) ? saved.identity : null;
    const lg = isObj(id) && isObj(id.logo) ? id.logo : null;
    const kind = lg && typeof lg.kind === "string" ? lg.kind : "auto";
    const pausedLogo = kind === "image" ? safeStoredImage(safePicture(lg?.image) ?? "") : kind === "letter" || kind === "sample" ? "" : logo;
    /* always Bastah's own "under maintenance" words: a message an older version let the merchant write is not shown */
    return { status: "paused", name: storeName, logo: pausedLogo, color, message: { en: "", ar: "" } };
  }

  const publicSetup: PublicSetup = {
    name: storeName,
    description: setup?.description ?? "",
    ...(setup?.descriptionEn ? { descriptionEn: setup.descriptionEn } : {}),
    color,
    phone: setup?.phone ?? "",
    ...(setup && setup.whatsapp !== undefined ? { whatsapp: setup.whatsapp } : {}),
    slug: shop.slug,
    logo,
    pickup: setup?.pickup === true,
    /* no delivery choice saved: no home delivery (safeOrder checkoutShipMode null; nothing is chosen for him, owner
       16 Dec 2026), pickup only when he allows it: the checkout offers what the server will accept for its orders */
    /* his own courier is offered only once Bastah's team approved its proof (server/courierProof.ts): until then no
       delivery choice is sent, so the checkout offers pickup only (when he allows it), as the server accepts */
    shipping: setup?.shipping?.mode === "own" && courierOk && !(await courierOk(setup.shipping.phone))
      ? null
      : setup?.shipping
      ? { mode: setup.shipping.mode, ...(setup.shipping.fee !== undefined ? { fee: setup.shipping.fee } : {}), ...(setup.shipping.cities ? { cities: setup.shipping.cities } : {}), ...(setup.shipping.free ? { free: setup.shipping.free } : {}), ...(setup.shipping.options ? { options: setup.shipping.options } : {}) }
      : null,
    ...(setup?.pays ? { pays: setup.pays } : {}),
  };
  const rawPages = data.has("seen-pages") ? sanitizePages(parsed(data.get("seen-pages"))) : undefined;
  const rawDesign = parsed(data.get("seen-storefront"));
  let design = isObj(rawDesign) ? sanitizeDesign(rawDesign) : null;
  if (design && owner) {
    const owns = await owner();
    /* a paid theme is shown only for a store that bought it (server/themeOwnership.ts): a store whose theme in use (or
       the theme under his copy in use) is one it did not buy is shown with the free default theme instead (Bastah's
       starter design), with everything that is his kept (components/themeLooks.ts withLookOf). Nothing saved changes:
       the merchant's dashboard switches him to the free theme on his next visit (components/themes.ts). */
    const inUse = themeInUse(data.get("seen-themes"));
    if (inUse && !owns(inUse)) {
      const t = await starter();
      design = sanitizeDesign(withLookOf(design, t ? sanitizeDesign(t) : defaultConfig, (rawPages ?? null) as PageRef[] | null));
    }
    /* the looks of a paid theme are shown only for a store that bought it, whatever its saved design says
       (components/themeLooks.ts): the designer takes them out when it saves, and this holds for a design saved around it */
    design = stripPaidLooks(design, owns);
  }
  /* a store with no design of its own shows Bastah's starter design, like the merchant's own preview */
  let template: unknown = null;
  if (!design) {
    const t = await starter();
    template = t ? sanitizeDesign(t) : null;
  }

  /* the store's one language while Diwan has the switch on (its «لغة المتجر» / "Store language", Arabic for a design from
     before it with English off or no design of his own: components/storeEnglish.ts); none for a store in both */
  const onlyLang = storeOnlyLang(design, (await setting(["store_english"] as const)).store_english.on);

  const rawProducts = parsed(data.get("seen-products"));
  /* Diwan's product colours off: the store shows no colours (and the server sells as if there were none) */
  const coloursOn = (await setting(["product_colours"] as const)).product_colours.on;
  const shown = Array.isArray(rawProducts) ? rawProducts.filter(isObj).filter((p) => !inBin(p) && !p.hidden).slice(0, PLAN_NUMBER_MAX.products) : [];
  /* Diwan's «الأكثر مبيعًا» on: each product sold online gets only its place in the store's sales (`rank`, 1 = the most),
     never how many sold (components/publicStore.ts salesRanks); the sales are read from the products, no order is read */
  const ranks = (await setting(["best_selling"] as const)).best_selling.on ? salesRanks(shown) : null;
  const products = shown.map((p) => {
    /* a store in one language sends its products' words in that language only */
    const said = onlyLang ? wordsInOnly(p, onlyLang) : p;
    const out = publicProduct(coloursOn ? said : { ...said, colours: undefined, colourPics: undefined });
    const rank = ranks?.get(p.id as number);
    return rank ? { ...out, rank } : out;
  });

  /* only the pages customers can open: published ones, never the sample pages a ready theme brings (9100 to 9299) */
  const pages = rawPages
    ? rawPages.filter((p) => isObj(p) && p.published === true && !(typeof p.id === "number" && p.id >= 9100 && p.id < 9300))
    : null;

  /* the discounts (the Discounts page): the automatic ones the cart applies by itself, and the "free delivery above N" line the store's bar shows */
  const { discount_features } = await setting(["discount_features"] as const);
  const all = parseList(data.get("seen-coupons") ?? null, cleanCoupon);
  const freeDelivery = freeDeliveryShown(all, discount_features);
  const discounts = publicDiscounts(all, discount_features);

  /* Diwan's mega menu switch off: header dropdowns and links to categories are sent as plain links (categoryLinks.ts) */
  if (!(await setting(["mega_menu"] as const)).mega_menu.on) {
    if (design) design = withoutMegaMenu(design);
    if (isObj(template)) template = withoutMegaMenu(template as Partial<StorefrontConfig>);
  }

  /* what he switched off (hidden blocks, links, footer parts, the bar) never leaves the server (shownDesign.ts) */
  if (design) design = shownDesign(design);
  if (isObj(template)) template = shownDesign(template as Partial<StorefrontConfig>);
  const openPages = pages && pages.map((p) => (isObj(p) && Array.isArray(p.sections) ? { ...p, sections: shownBlocks(p.sections) } : p));

  /* his categories list (the Products page), checked: names and ids only, and only the categories customers can see
     (made on purpose, a product on show is in it, or the main category of one kept: categories.ts publicCategoryList) */
  const categories = publicCategoryList(savedCategories(data.get("seen-categories")), shown);

  return { status: "open", setup: publicSetup, design, template, products, ...(categories.length ? { categories } : {}), pages: openPages, freeDelivery, discounts, ...(onlyLang ? { onlyLang } : {}) };
}
