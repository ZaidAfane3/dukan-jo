/* The layout check's own data (scripts/check-layout.mjs): stores in every built-in theme and every header look, with
   words long enough to test the layout, a running store's orders and returns, and something on each page of Diwan.
   Everything is made up. It writes only to a database on this computer whose name ends in _test and that this file made
   itself (its mark, MADE): any other is refused, never emptied. */
import { createHash, randomBytes } from "node:crypto";
import { createRequire } from "node:module";
import path from "node:path";

const MADE = "made by npm run check:layout";
const sha = (t) => createHash("sha256").update(t).digest("hex");

/** A new, empty database at `address`; a reason to stop when it may not be touched */
export async function freshDatabase(address, root) {
  const { Client } = createRequire(path.join(root, "package.json"))("pg");
  let u;
  try {
    u = new URL(address);
  } catch {
    throw new Error("DATABASE_URL is not an address");
  }
  const name = decodeURIComponent(u.pathname.slice(1));
  if (!["127.0.0.1", "localhost"].includes(u.hostname)) throw new Error("the database must be on this computer");
  if (!/^[a-z0-9_]+_test$/.test(name)) throw new Error(`the database's name must end in _test (small letters, digits, _), not "${name}"`);
  const home = new URL(u);
  home.pathname = "/postgres";
  const c = new Client({ connectionString: home.href });
  await c.connect();
  try {
    const { rows } = await c.query(`SELECT shobj_description(oid, 'pg_database') AS mark FROM pg_database WHERE datname = $1`, [name]);
    if (rows[0] && rows[0].mark !== MADE) throw new Error(`the database "${name}" is there already and was not made by this check: give it another name`);
    if (rows[0]) await c.query(`DROP DATABASE ${name} WITH (FORCE)`);
    await c.query(`CREATE DATABASE ${name}`);
    await c.query(`COMMENT ON DATABASE ${name} IS '${MADE}'`);
  } finally {
    await c.end();
  }
}

/** Fills the new database (DATABASE_URL and DUKKAN_DATA_KEY are set by then). Answers what the pages need: the sign-ins
    and the links that carry a token. */
export async function seed(load) {
  const pool = await load("server/db.ts").db();
  const q = (sql, params = []) => pool.query(sql, params).then((r) => r.rows);
  const { demoSeed } = load("components/demoData.ts");
  const { storeThemes, defaultTheme, madaTheme } = load("components/themes.ts");
  const { defaultConfig } = load("components/storefront/config.ts");
  const { headerWithLanguage } = load("components/storeEnglish.ts");
  const { prepareShops, syncShop } = load("server/shops.ts");
  const orders = load("server/storeOrders.ts");
  const returns = load("server/returns.ts");
  const { addMessage } = load("server/tickets.ts");
  await prepareShops();

  /* ---------- staff ---------- */
  const staff = (await q(`INSERT INTO staff (email, name, role, password_hash) VALUES ('layout@example.test', 'Lina Al-Khatib', 'owner', 'none') RETURNING id`))[0].id;
  await q(`INSERT INTO staff (email, name, role, password_hash) VALUES ('second.staff.member@example.test', 'عبدالرحمن الحوراني', 'owner', 'none')`);
  /* Diwan and the dashboard answer one person so many times in ten minutes, and this check opens more than anyone does:
     several staff and several new merchants share it */
  const staffTokens = [];
  for (let i = 0; i < 30; i++) {
    const who = i ? (await q(`INSERT INTO staff (email, name, role, password_hash) VALUES ($1, 'Lina Al-Khatib', 'owner', 'none') RETURNING id`, [`layout${i}@example.test`]))[0].id : staff;
    staffTokens.push(randomBytes(32).toString("base64url"));
    await q(`INSERT INTO staff_sessions (token_hash, staff_id, ip, verified, expires_at) VALUES ($1, $2, '', true, now() + interval '12 hours')`, [sha(staffTokens[i]), who]);
  }

  /* ---------- stores ---------- */
  const base = Object.fromEntries(["ar", "en"].map((l) => [l, demoSeed(l).local]));
  let n = 0;
  async function account(name) {
    const k = String(++n).padStart(4, "0");
    const id = String((await q(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ($1, $2, $3, 'none') RETURNING id`, [name, `merchant.with.a.long.address.${k}@example.test`, `+96279555${k}`]))[0].id);
    /* the gift pop-up is looked at on its own (store "gift"), not over every page */
    return id;
  }
  const seenPopups = (id) => q(`INSERT INTO popup_views (popup_id, account_id) SELECT id, $1 FROM popups ON CONFLICT DO NOTHING`, [id]);
  async function store(slug, { name = "متجر الياسمين للأزياء والعطور", lang = "ar", design, plan = "pro", theme = "", over = {}, extra = {} } = {}) {
    const id = await account("هدى المجالي");
    const kv = { ...base[lang] };
    const setup = { ...JSON.parse(kv["seen-setup"]), name, slug, ...over };
    const products = JSON.parse(kv["seen-products"]);
    /* what stretches a layout: a long name in both languages, a big price with a sale, no picture */
    products.unshift({
      ...products[0], id: 90, name: "عباءة مطرّزة يدويًا بخيوط ذهبية من مجموعة ليالي رمضان المحدودة", nameEn: "Hand-embroidered abaya from the limited Ramadan evenings collection", price: 12450.75, sale: 9999.5,
      badge: "إصدار محدود جدًا", badgeEn: "Very limited edition", images: [], quantity: 2, featured: true, sizes: ["S", "M", "L", "XL", "XXL", "مقاس خاص"].map((z, i) => ({ name: z, quantity: i })), kind: "clothing",
    });
    const values = { "seen-setup": setup, "seen-products": products, "seen-coupons": JSON.parse(kv["seen-coupons"]), "seen-freedelivery": { on: true, min: 25 }, "seen-pages": JSON.parse(kv["seen-pages"]), ...(design ? { "seen-storefront": design } : {}), ...extra };
    if (theme) {
      values["seen-themes"] = { owned: [{ id: theme, at: Date.now(), paid: 0 }], custom: [], active: theme };
      await q(`INSERT INTO theme_purchases (account_id, theme_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [id, theme]);
    }
    for (const [key, value] of Object.entries(values)) await q(`INSERT INTO store_data (account_id, key, value) VALUES ($1, $2, $3)`, [id, key, JSON.stringify(value)]);
    await syncShop(id);
    await q(`UPDATE shops SET plan = $2, setup_done = 6, published = true, published_at = now(), opened_at = now(), open_greeted_at = now(), plan_paid_until = current_date + 20, plan_since = current_date - 10 WHERE account_id = $1`, [id, plan]);
    await seenPopups(id);
    return { id, slug };
  }
  /* every button on: menu, search, account, basket and the language */
  const five = (c, header = {}) => ({ ...c, header: headerWithLanguage({ ...c.header, showMenu: true, showSearch: true, showUser: true, showCart: true, ...header }, "both") });
  const stores = {};
  for (const t of [defaultTheme, madaTheme, ...storeThemes()].filter((t, i, all) => all.findIndex((x) => x.id === t.id) === i)) {
    const c = five(t.build("ar", { samples: true, storeName: "متجر الياسمين" }));
    stores[t.id] = await store(`layout-${t.id}`, { design: c, theme: t.price > 0 ? t.id : "" });
  }
  /* the header in every look, on the default design; an English name of two long words, and a wide logo with no name */
  const links = [["New arrivals", "وصل حديثًا"], ["Women", "نساء"], ["Accessories", "إكسسوارات"], ["Special offers", "عروض خاصة"], ["Contact us", "تواصل معنا"], ["About", "من نحن"]].map(([en, ar], i) => ({ en, ar, key: `l${i}`, to: "products" }));
  for (const style of ["button", "links", "pill"])
    for (const align of ["start", "center", "end"]) {
      const c = five(defaultConfig);
      stores[`${style}-${align}`] = await store(`layout-${style}-${align}`, { name: "Amman Fashion House", lang: "en", design: { ...c, nav: { ...c.nav, style, links }, identity: { ...c.identity, align } } });
      await store(`layout-${style}-${align}-logo`, { over: { logo: "/brand/bastah-lockup.png" }, design: { ...c, nav: { ...c.nav, style, links }, identity: { ...c.identity, align, showLogo: true, showName: false, logoSize: 120, logo: { ...c.identity.logo, kind: "image", image: "/themes/mada.jpg" } } } });
    }
  /* one language only, and the states a visitor can meet */
  await store("layout-english", { name: "Amman Fashion House", lang: "en", design: { ...defaultConfig, header: headerWithLanguage(defaultConfig.header, "en") } });
  await store("layout-arabic", { design: { ...defaultConfig, header: headerWithLanguage(defaultConfig.header, "ar") } });
  const main = await store("layout-running", { design: five(defaultConfig) });
  const paused = await store("layout-paused", { extra: { "seen-maintenance": { on: true, message: "نعود يوم الأحد إن شاء الله، شكرًا لصبركم.", since: Date.now() } } });
  await q(`UPDATE shops SET paused = true WHERE account_id = $1`, [paused.id]);
  const soon = await store("layout-soon");
  await q(`UPDATE shops SET published = false WHERE account_id = $1`, [soon.id]);
  const off = await store("layout-suspended");
  await q(`UPDATE shops SET status = 'suspended', suspend_reason = 'بلاغات كثيرة عن منتجات مقلّدة', suspended_at = now() WHERE account_id = $1`, [off.id]);
  const noPlan = await store("layout-over", { plan: null });
  await q(`UPDATE shops SET free_used_at = now() - interval '10 days', free_used_of = 5, plan_paid_until = NULL, plan_since = NULL WHERE account_id = $1`, [noPlan.id]);

  /* ---------- merchants who sign in ---------- */
  const signIn = async (id) => {
    const token = randomBytes(32).toString("base64url");
    await q(`INSERT INTO sessions (token_hash, account_id, expires_at) VALUES ($1, $2, now() + interval '1 day')`, [sha(token), id]);
    return token;
  };
  const fresh = [];
  for (let i = 0; i < 20; i++) {
    fresh.push(await account("تاجر جديد"));
    await syncShop(fresh[i]);
    await seenPopups(fresh[i]);
  }
  const gift = await account("هدى المجالي");
  await syncShop(gift);

  const SHOPPER = "0795551999";
  /* ---------- orders of the running store, one at each step, and a return at each step ---------- */
  for (let i = 0; i < 14; i++) {
    const r = await orders.placeStoreOrder(main.slug, {
      lines: [{ id: [1, 2, 3, 10][i % 4], qty: 1 + (i % 3) }],
      customer: { name: i % 3 ? "عبدالرحمن محمود الحوراني" : "Christopher Montgomery", phone: i > 3 && i < 9 ? SHOPPER : `0795${String(551000 + i)}`, email: `customer${i}@example.test`, pay: i % 2 ? "cliq" : "cash", fulfil: i % 4 === 3 ? "pickup" : "delivery", city: "Amman", address: "شارع وصفي التل، عمارة 114، الطابق الثالث" },
      lang: i % 3 ? "ar" : "en",
    });
    if (r.status !== 200) throw new Error(`a sample order was refused: ${JSON.stringify(r.body)}`);
  }
  const rows = await q(`SELECT id, number FROM store_orders WHERE account_id = $1 ORDER BY number`, [main.id]);
  const to = async (row, ...steps) => { for (const s of steps) await orders.setStoreOrderStatus(main.id, String(row.id), s); };
  await to(rows[1], "confirmed");
  await to(rows[2], "confirmed", "shipped");
  for (const r of rows.slice(4, 11)) await to(r, "confirmed", "shipped", "delivered");
  await to(rows[11], "cancelled");
  await returns.saveStoreReturns(main.id, { on: true, ask: true, days: 7, except: [], digital: false });
  for (const [i, r] of rows.slice(4, 8).entries()) {
    const a = await returns.askReturn({ accountId: main.id, source: "store", number: Number(r.number) }, { lines: [{ i: 0, q: 1 }], reason: "damaged", note: "وصل المنتج مكسورًا من الجهة اليسرى والعلبة مفتوحة." }, i ? "merchant" : "customer");
    if (a.result !== "ok") throw new Error(`a sample return was refused: ${a.result}`);
  }

  const { shopperKey } = load("server/shoppers.ts");
  const { savedMobile } = load("components/phone.ts");
  const mobile = savedMobile(SHOPPER);
  const shopper = (await q(`INSERT INTO shopper_accounts (phone, phone_hash, first_name, last_name, email, profile_saved_at) VALUES ($1, $2, 'عبدالرحمن', 'الحوراني', 'a.customer.with.a.long.address@example.test', now()) ON CONFLICT (phone_hash) DO UPDATE SET first_name = EXCLUDED.first_name, last_name = EXCLUDED.last_name, email = EXCLUDED.email RETURNING id`, [mobile, shopperKey(mobile)]))[0].id;
  const shopperToken = randomBytes(32).toString("base64url");
  await q(`INSERT INTO shopper_sessions (token_hash, shopper_id, expires_at) VALUES ($1, $2, now() + interval '1 day')`, [sha(shopperToken), shopper]);

  /* ---------- Diwan's pages ---------- */
  const { seal } = load("server/crypto.ts");
  const long = "لا تظهر دفعة كليك في صفحة الطلبات مع أن العميل أرسل لي صورة التحويل من تطبيق البنك";
  const some = [main, ...Object.values(stores).slice(0, 5)];
  for (const [i, s] of some.entries()) {
    for (const [kind, status, priority] of [["support", ["new", "open", "waiting_merchant"][i % 3], ["low", "normal", "high", "urgent"][i % 4]], ["bug", "new", "normal"], ["idea", "resolved", "low"]]) {
      const t = (await q(`INSERT INTO tickets (account_id, kind, category, subject, status, priority, assignee_id, where_text) VALUES ($1, $2, $3, $4, $5, $6, $7, '/orders') RETURNING id`, [s.id, kind, i % 5, seal(i % 2 ? "CliQ payment does not show on the order after the customer paid" : long), status, priority, i % 2 ? staff : null]))[0].id;
      await addMessage(pool, String(t), { author: "merchant", body: `${long}.\nرقم الطلب 1024` });
      await addMessage(pool, String(t), { author: "staff", staffId: staff, body: "We are looking into it and will answer today." });
      await addMessage(pool, String(t), { author: "staff", staffId: staff, internal: true, body: "تواصلنا مع البنك" });
    }
    await q(`INSERT INTO payments (account_id, amount, method, reference, paid_on, marked_by, note, months, plan) VALUES ($1, $2, $3, 'TRX-2026-000918273', current_date - $4::int, $5, 'دفعة ثلاثة أشهر مقدمًا', 3, 'pro')`, [s.id, 12450.5 / (i + 1), ["bank", "cliq", "cash"][i % 3], i, staff]);
    await q(`INSERT INTO store_reports (account_id, reporter_kind, reporter_contact, reason, body, status) VALUES ($1, 'customer', $2, $3, $4, $5)`, [s.id, seal("a.customer.with.a.long.address@example.test"), ["scam", "fake", "banned", "other"][i % 4], seal(long), ["new", "checking", "closed"][i % 3]]);
    await q(`INSERT INTO documents (public_id, account_id, kind, name, seq, status, partner, partner_kind, mime, bytes, sent_at, created_at) VALUES ($1, $2, 'courier_proof', 'عقد-شركة-التوصيل-السريع-2026.pdf', $3, $4, 'شركة التوصيل السريع', 0, 'application/pdf', 120000, now(), now())`, [sha(`doc${i}`), s.id, i + 1, ["waiting", "approved", "rejected"][i % 3]]);
    await q(`INSERT INTO shop_notes (account_id, staff_id, body) VALUES ($1, $2, $3)`, [s.id, staff, seal(long)]);
    await q(`INSERT INTO merchant_log (account_id, action, meta) VALUES ($1, 'signed-in', NULL)`, [s.id]);
    await q(`INSERT INTO store_campaigns (account_id, status, subject, heading, body, audience, recipients, sent, failed, started_at, finished_at) VALUES ($1, $2, $3, $3, $4, '{}', 1240, 1180, 60, now() - interval '1 day', now())`, [s.id, ["sent", "stopped", "failed", "draft"][i % 4], seal("تخفيضات نهاية الموسم على كل العطور والدهون"), seal(long)]);
  }
  const dev = (await q(`INSERT INTO developers (name, email, company, status) VALUES ('Mohammad Al-Zoubi', 'developer@example.test', 'Zoubi Digital Studio for Web Design', 'approved') RETURNING id`))[0].id;
  for (const [i, s] of ["sent", "checking", "approved", "live", "rejected"].entries()) await q(`INSERT INTO marketplace_items (developer_id, kind, key, name, description, price, status) VALUES ($1, $2, $3, 'Loyalty points and gift cards', 'Customers collect points on every order and pay with them later.', 14.5, $4)`, [dev, i % 2 ? "app" : "theme", `item-${i}`, s]);
  for (const [i, at] of ["now() - interval '1 day'", "now() + interval '5 days'", "now() - interval '20 days'"].entries())
    await q(`INSERT INTO announcements (title_en, title_ar, body_en, body_ar, audience, banner, starts_at, ends_at, created_by) VALUES ('Bastah Ship now delivers to Aqaba and Ma''an the next day', 'شحن بسطة يوصل الآن إلى العقبة ومعان في اليوم التالي', 'Turn it on from Delivery.', 'فعّله من صفحة التوصيل.', $1, false, ${at}, ${i === 2 ? "now() - interval '2 days'" : "NULL"}, $2)`, [JSON.stringify({ accounts: [Number(main.id)] }), staff]);
  for (const [i, s] of ["live", "draft", "hidden"].entries()) await q(`INSERT INTO dukkan_pages (slug, title_en, title_ar, summary_en, summary_ar, body_en, body_ar, status, in_menu, published_at, created_by) VALUES ($1, 'How to photograph your products with a phone', 'كيف تصوّر منتجاتك بالهاتف', 'Light, background and three angles.', 'الإضاءة والخلفية وثلاث زوايا.', 'Stand near a window.', 'قف قرب نافذة.', $2, false, now(), $3)`, [`photos-${i}`, s, staff]);
  for (const s of ["draft", "sent", "stopped"]) await q(`INSERT INTO merchant_campaigns (status, subject_en, subject_ar, heading_en, heading_ar, body_en, body_ar, audience, recipients, sent, created_by, started_at, finished_at) VALUES ($1, 'Three things that raise your sales before Ramadan', 'ثلاثة أمور ترفع مبيعاتك قبل رمضان', 'Before Ramadan', 'قبل رمضان', 'Add your offers early.', 'أضف عروضك مبكرًا.', '{}', 320, 318, $2, now(), now())`, [s, staff]);
  for (const a of ["login", "shop.suspend", "ticket.reply"]) await q(`INSERT INTO audit_log (staff_id, action, target_type, target_id, reason) VALUES ($1, $2, 'shop', $3, $4)`, [staff, a, main.id, seal("بلاغات كثيرة")]);

  /* ---------- the links customers and merchants get by email ---------- */
  const { invoiceToken } = load("server/invoiceEmails.ts");
  const { unsubToken } = load("server/campaigns.ts");
  const { emailKey } = load("server/crypto.ts");
  const { marketingUnsubHeaders } = load("server/merchantCampaigns.ts");
  const delivered = rows[9];
  const link = await returns.returnLinkFor(main.id, String(delivered.id), main.slug);
  const ticketNo = async (kind) => String((await q(`SELECT number FROM tickets WHERE account_id = $1 AND kind = $2`, [main.id, kind]))[0].number);
  const merchants = (ids) => Promise.all(ids.map(async (id) => ({ cookies: { "bastah-session": await signIn(id) }, email: (await q(`SELECT email FROM accounts WHERE id = $1`, [id]))[0].email })));
  const out = {
    /* each kind of visitor: one or more of them, with their cookies and the email the browser itself keeps */
    people: {
      shopper: [{ cookies: { "bastah-shopper": shopperToken } }],
      staff: staffTokens.map((t) => ({ cookies: { "bastah-diwan": t } })),
      suspended: [{ cookies: { "bastah-session": await signIn(off.id) } }],
      merchant: await merchants([main.id]),
      gift: await merchants([gift]),
      fresh: await merchants(fresh),
    },
    names: {
      shop: main.id,
      ticket: await ticketNo("support"),
      feedback: await ticketNo("bug"),
      invoice: invoiceToken(main.id, String(rows[4].id)),
      returned: link ? new URL(link.url).hash : "",
      unsub: unsubToken(main.id, emailKey("customer1@example.test")),
      bastahUnsub: /[?&]t=([^>&]+)/.exec(JSON.stringify(marketingUnsubHeaders(main.id, "ar")))?.[1] ?? "",
      bastahUnsubEn: /[?&]t=([^>&]+)/.exec(JSON.stringify(marketingUnsubHeaders(main.id, "en")))?.[1] ?? "",
    },
  };
  await pool.end();
  return out;
}
