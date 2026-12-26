/* The tables behind Diwan (Bastah's staff console) and everything merchants send to Bastah. Run after the first three
   tables in db.ts, inside the same advisory lock, on the first request. Every statement can run again safely
   (IF NOT EXISTS / ON CONFLICT), so an existing database just gains what is new. A "shop" is one merchant account:
   account_id is the shop's id everywhere. Money is in JOD with 3 decimals (fils). */

import { SHOPPER_SCHEMA } from "./shopperSchema";

export const DIWAN_SCHEMA = `
  /* ---------- merchant accounts: sign-in history ---------- */
  ALTER TABLE accounts ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ;
  ALTER TABLE accounts ADD COLUMN IF NOT EXISTS login_count   INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE sessions ADD COLUMN IF NOT EXISTS created_at    TIMESTAMPTZ NOT NULL DEFAULT now();
  /* impersonation_id was set when a staff member opened a session with "Log in as merchant", removed 2026-11-16: no
     session has had it since, so it goes (2026-11-23), with the impersonations table further down. */
  ALTER TABLE sessions DROP COLUMN IF EXISTS impersonation_id;

  /* ---------- staff ---------- */
  CREATE TABLE IF NOT EXISTS staff (
    id            BIGSERIAL PRIMARY KEY,
    email         TEXT NOT NULL UNIQUE,
    name          TEXT NOT NULL,
    role          TEXT NOT NULL CHECK (role IN ('owner', 'support', 'developer')),
    password_hash TEXT NOT NULL,
    totp_secret   TEXT,
    totp_on       BOOLEAN NOT NULL DEFAULT false,
    active        BOOLEAN NOT NULL DEFAULT true,
    last_login_at TIMESTAMPTZ,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  /* verified: the 2-step code was given for this sign-in */
  CREATE TABLE IF NOT EXISTS staff_sessions (
    token_hash   TEXT PRIMARY KEY,
    staff_id     BIGINT NOT NULL REFERENCES staff (id) ON DELETE CASCADE,
    verified     BOOLEAN NOT NULL DEFAULT false,
    ip           TEXT NOT NULL DEFAULT '',
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_used_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at   TIMESTAMPTZ NOT NULL
  );
  CREATE INDEX IF NOT EXISTS staff_sessions_staff ON staff_sessions (staff_id);
  /* when this sign-in last typed its password again for a change every new store gets (server/staffConfirm.ts) */
  ALTER TABLE staff_sessions ADD COLUMN IF NOT EXISTS password_confirmed_at TIMESTAMPTZ;

  /* everything staff open or change. Only ever added to: a trigger refuses UPDATE and DELETE. */
  /* the newest 2-step code each staff member and each merchant signed in with (its 30-second step): a code is accepted
     once (server/staff.ts useTotpCode) */
  ALTER TABLE staff ADD COLUMN IF NOT EXISTS totp_last_step BIGINT;
  ALTER TABLE accounts ADD COLUMN IF NOT EXISTS totp_last_step BIGINT;
  /* a keyed fingerprint of each unused recovery code (server/recovery.ts recoveryHash): typed instead of the 6-digit code when the phone is lost */
  ALTER TABLE accounts ADD COLUMN IF NOT EXISTS totp_recovery TEXT[] NOT NULL DEFAULT '{}';

  CREATE TABLE IF NOT EXISTS audit_log (
    id          BIGSERIAL PRIMARY KEY,
    at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    staff_id    BIGINT REFERENCES staff (id),
    action      TEXT NOT NULL,
    target_type TEXT,
    target_id   TEXT,
    reason      TEXT,
    ip          TEXT NOT NULL DEFAULT '',
    meta        JSONB
  );
  CREATE INDEX IF NOT EXISTS audit_log_target ON audit_log (target_type, target_id, at DESC);
  CREATE INDEX IF NOT EXISTS audit_log_staff ON audit_log (staff_id, at DESC);
  /* the activity page's list of actions to filter by (one step through this index per action, not the whole log) */
  CREATE INDEX IF NOT EXISTS audit_log_action ON audit_log (action);
  CREATE OR REPLACE FUNCTION audit_log_frozen() RETURNS trigger AS $f$ BEGIN RAISE EXCEPTION 'audit_log is append-only'; END $f$ LANGUAGE plpgsql;
  DROP TRIGGER IF EXISTS audit_log_frozen ON audit_log;
  CREATE TRIGGER audit_log_frozen BEFORE UPDATE OR DELETE ON audit_log FOR EACH ROW EXECUTE FUNCTION audit_log_frozen();

  /* ---------- shops: one row per merchant account, kept up to date from what the merchant syncs ---------- */
  CREATE TABLE IF NOT EXISTS shops (
    account_id       BIGINT PRIMARY KEY REFERENCES accounts (id) ON DELETE CASCADE,
    name             TEXT NOT NULL DEFAULT '',
    slug             TEXT,
    phone            TEXT NOT NULL DEFAULT '',
    color            TEXT NOT NULL DEFAULT '',
    city             TEXT NOT NULL DEFAULT '',
    category         TEXT NOT NULL DEFAULT '',
    setup_done       SMALLINT NOT NULL DEFAULT 0,
    published        BOOLEAN NOT NULL DEFAULT false,
    paused           BOOLEAN NOT NULL DEFAULT false,
    ship_mode        TEXT NOT NULL DEFAULT '',
    pickup_city      TEXT NOT NULL DEFAULT '',
    pickup_address   TEXT NOT NULL DEFAULT '',
    status           TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
    suspend_reason   TEXT,
    suspended_at     TIMESTAMPTZ,
    product_count    INTEGER NOT NULL DEFAULT 0,
    order_count      INTEGER NOT NULL DEFAULT 0,
    total_sales      NUMERIC(14, 3) NOT NULL DEFAULT 0,
    first_product_at TIMESTAMPTZ,
    published_at     TIMESTAMPTZ,
    first_order_at   TIMESTAMPTZ,
    last_seen_at     TIMESTAMPTZ,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  /* a store link belongs to one shop only */
  CREATE UNIQUE INDEX IF NOT EXISTS shops_slug ON shops (lower(slug)) WHERE slug IS NOT NULL AND slug <> '';
  /* finding a store by its link (every store page, visit, coupon and order asks lower(slug) = $1): the unique index above
     only covers non-empty links, so Postgres can't use it for a lookup by a parameter and read the whole table */
  CREATE INDEX IF NOT EXISTS shops_slug_find ON shops (lower(slug));

  /* ---------- payments ---------- */
  CREATE TABLE IF NOT EXISTS payments (
    id              BIGSERIAL PRIMARY KEY,
    account_id      BIGINT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    amount          NUMERIC(10, 3) NOT NULL CHECK (amount >= 0),
    method          TEXT NOT NULL CHECK (method IN ('bank', 'cliq', 'cash', 'card')),
    reference       TEXT NOT NULL DEFAULT '',
    paid_on         DATE NOT NULL,
    marked_by       BIGINT REFERENCES staff (id),
    note            TEXT NOT NULL DEFAULT '',
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS payments_account ON payments (account_id, paid_on DESC);
  /* one key per "Mark a payment as received" form: the same press sent twice (a double click, a retry after a lost
     answer) saves one payment, never two (QA 31) */
  ALTER TABLE payments ADD COLUMN IF NOT EXISTS request_key TEXT;
  CREATE UNIQUE INDEX IF NOT EXISTS payments_request ON payments (account_id, request_key) WHERE request_key IS NOT NULL;
  /* what it paid for: the months it added to the store's "paid until" (0: none) and the plan. Empty before this was kept. */
  ALTER TABLE payments ADD COLUMN IF NOT EXISTS months INT;
  ALTER TABLE payments ADD COLUMN IF NOT EXISTS plan TEXT;

  /* ---------- tables gone on 2026-11-23 ----------
     Unused since 2026-11-16 and kept until now only for their old rows (a copy is taken before this goes live):
     plans and subscriptions (the plans of today are three columns of shops, below: never these names again), with payments.subscription_id, their link that
     stayed empty; impersonations ("Log in as merchant" was removed); domains (Bastah no longer sells domains; a store's
     own domain came back on 2026-12-16 in its own table, store_domains, below, so this old one is never reused); feature_flags (the flags were removed); email_verifications (email codes live in
     email_codes since 2026-11-21). Their indexes go with them. The column goes before subscriptions, which it points
     at, and subscriptions before plans. Nothing happens on a database that never had them. */
  ALTER TABLE payments DROP COLUMN IF EXISTS subscription_id;
  DROP TABLE IF EXISTS subscriptions;
  DROP TABLE IF EXISTS plans;
  DROP TABLE IF EXISTS impersonations;
  DROP TABLE IF EXISTS domains;
  DROP TABLE IF EXISTS feature_flags;
  DROP TABLE IF EXISTS email_verifications;

  /* ---------- the store's plan (owner, 22 Dec 2026; components/plans.ts, server/plans.ts) ----------
     plan: basic, growth or pro, or NULL while nobody gave it one (then Diwan's fallback plan counts). plan_since: the
     Jordan day it has been on it. plan_paid_until: the last day paid for, NULL when none was set. Changed only from
     Diwan (app/api/diwan/shops/[id]/plan, or a recorded payment). Only new columns. */
  ALTER TABLE shops ADD COLUMN IF NOT EXISTS plan TEXT CHECK (plan IN ('basic', 'growth', 'pro'));
  ALTER TABLE shops ADD COLUMN IF NOT EXISTS plan_since DATE;
  ALTER TABLE shops ADD COLUMN IF NOT EXISTS plan_paid_until DATE;
  /* the day of the month it is paid to, kept through shorter months (components/plans.ts planDayOf); NULL: the date's own */
  ALTER TABLE shops ADD COLUMN IF NOT EXISTS plan_day SMALLINT;
  /* the last thing the merchant was told of his plan ending, with the date it was about (server/planRenewals.ts) */
  ALTER TABLE shops ADD COLUMN IF NOT EXISTS plan_told TEXT;
  /* the free start of a store with no plan (server/freeStart.ts): free_used_at: when its last free order came, saved once,
     and free_used_of: how many free orders there were then (Diwan's number may change); free_paused_told: the merchant was
     told his new orders paused. */
  ALTER TABLE shops ADD COLUMN IF NOT EXISTS free_used_at TIMESTAMPTZ;
  ALTER TABLE shops ADD COLUMN IF NOT EXISTS free_used_of INT;
  ALTER TABLE shops ADD COLUMN IF NOT EXISTS free_paused_told BOOLEAN NOT NULL DEFAULT false;
  CREATE INDEX IF NOT EXISTS shops_plan_paid_until ON shops (plan_paid_until) WHERE plan_paid_until IS NOT NULL;

  /* ---------- tickets, bug reports and ideas ---------- */
  CREATE SEQUENCE IF NOT EXISTS ticket_number START 1001;
  CREATE TABLE IF NOT EXISTS tickets (
    id          BIGSERIAL PRIMARY KEY,
    number      BIGINT NOT NULL UNIQUE DEFAULT nextval('ticket_number'),
    account_id  BIGINT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    kind        TEXT NOT NULL DEFAULT 'support' CHECK (kind IN ('support', 'bug', 'idea')),
    category    SMALLINT NOT NULL DEFAULT 5,
    subject     TEXT NOT NULL,
    status      TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'open', 'waiting_merchant', 'waiting_dukkan', 'resolved', 'closed')),
    priority    TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
    assignee_id BIGINT REFERENCES staff (id),
    where_text  TEXT NOT NULL DEFAULT '',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  /* plan_priority: sent by a store whose plan has priority support (components/plans.ts "priority"): first in Diwan's list
     while it is open and still marked high or urgent (server/tickets.ts) */
  ALTER TABLE tickets ADD COLUMN IF NOT EXISTS plan_priority BOOLEAN NOT NULL DEFAULT false;
  /* status_seen_at: when staff last changed the status as the merchant sees it (server/tickets.ts merchantActivitySql) */
  ALTER TABLE tickets ADD COLUMN IF NOT EXISTS status_seen_at TIMESTAMPTZ;
  CREATE INDEX IF NOT EXISTS tickets_account ON tickets (account_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS tickets_status ON tickets (status, updated_at DESC);
  /* internal: a staff note the merchant never sees */
  CREATE TABLE IF NOT EXISTS ticket_messages (
    id         BIGSERIAL PRIMARY KEY,
    ticket_id  BIGINT NOT NULL REFERENCES tickets (id) ON DELETE CASCADE,
    author     TEXT NOT NULL CHECK (author IN ('merchant', 'staff', 'system')),
    staff_id   BIGINT REFERENCES staff (id),
    internal   BOOLEAN NOT NULL DEFAULT false,
    body       TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS ticket_messages_ticket ON ticket_messages (ticket_id, created_at);
  /* pictures are data URLs (JPEG) until file storage exists; size checked by the route */
  CREATE TABLE IF NOT EXISTS ticket_pictures (
    id         BIGSERIAL PRIMARY KEY,
    ticket_id  BIGINT NOT NULL REFERENCES tickets (id) ON DELETE CASCADE,
    message_id BIGINT REFERENCES ticket_messages (id) ON DELETE CASCADE,
    data       TEXT NOT NULL,
    mime       TEXT NOT NULL,
    bytes      INTEGER NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  /* a ticket's pictures are found by their ticket (the chat and the Bugs and ideas board), without reading the table */
  CREATE INDEX IF NOT EXISTS ticket_pictures_ticket ON ticket_pictures (ticket_id, id);
  CREATE INDEX IF NOT EXISTS ticket_pictures_message ON ticket_pictures (message_id) WHERE message_id IS NOT NULL;
  /* close_request (added 2026-12-15): the ticket is the merchant's request to close his account (Settings > Close
     account, app/api/account/close). One open at a time per account: a second is refused until staff resolve or close
     the first (or the merchant closes it in Support). An old request opened again while a newer one is open becomes an
     ordinary ticket (server/closeRequest.ts), so a reply or Reopen on it is never refused by the index. */
  ALTER TABLE tickets ADD COLUMN IF NOT EXISTS close_request BOOLEAN NOT NULL DEFAULT false;
  CREATE UNIQUE INDEX IF NOT EXISTS tickets_one_close_request ON tickets (account_id) WHERE close_request AND status NOT IN ('resolved', 'closed');

  /* ---------- deleted orders: the number and the reason only, never the order ---------- */
  CREATE TABLE IF NOT EXISTS order_deletions (
    id         BIGSERIAL PRIMARY KEY,
    account_id BIGINT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    order_id   BIGINT NOT NULL,
    order_no   TEXT NOT NULL,
    reason     TEXT NOT NULL,
    deleted_by TEXT NOT NULL,
    deleted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (account_id, order_id)
  );

  /* ---------- orders placed by customers on a store's public page (app/[slug]) ----------
     server/storeOrders.ts writes them. number counts per shop and goes on from the shop's own orders (it is what the
     customer and the merchant see). The customer's details are sealed (server/crypto.ts); items are the products as
     priced by the server (id, name, qty, price, size, image). No payment is taken online yet: payment_status is 'test',
     and 'paid' for a cash order while it is marked delivered.
     stock_taken: whether the order took its stock (server/storeOrders.ts: an order placed since 2026-11-22 takes it only
     once it is confirmed or paid, and is saved with false until then; every order placed before took it when it was
     placed, so the default true is right for them). What an order took is counted on each product too
     (soldOnline). */
  CREATE TABLE IF NOT EXISTS store_orders (
    id               BIGSERIAL PRIMARY KEY,
    account_id       BIGINT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    number           INTEGER NOT NULL,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    status           TEXT NOT NULL DEFAULT 'pending'
                     CHECK (status IN ('pending', 'processing', 'shipping', 'delivered', 'cancelled', 'refunded')),
    items            JSONB NOT NULL DEFAULT '[]',
    subtotal         NUMERIC(12, 3) NOT NULL,
    discount         NUMERIC(12, 3) NOT NULL DEFAULT 0,
    delivery_fee     NUMERIC(12, 3) NOT NULL DEFAULT 0,
    total            NUMERIC(12, 3) NOT NULL,
    coupon           TEXT,
    fulfil           TEXT NOT NULL DEFAULT 'delivery' CHECK (fulfil IN ('delivery', 'pickup')),
    customer_name    TEXT NOT NULL,
    customer_phone   TEXT,
    customer_email   TEXT,
    city             TEXT,
    address          TEXT,
    notes            TEXT,
    payment_method   TEXT NOT NULL CHECK (payment_method IN ('cliq', 'cash', 'card')),
    payment_status   TEXT NOT NULL DEFAULT 'test' CHECK (payment_status IN ('unpaid', 'test', 'paid')),
    source           TEXT NOT NULL DEFAULT 'storefront' CHECK (source IN ('storefront')),
    stock_taken      BOOLEAN NOT NULL DEFAULT true,
    UNIQUE (account_id, number)
  );
  CREATE INDEX IF NOT EXISTS store_orders_account ON store_orders (account_id, id DESC);
  /* 'paid': a cash order the merchant marked delivered (the courier took the cash; server/storeOrders.ts
     setStoreOrderStatus). A database made before it allows it too. */
  DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'store_orders_payment_status_check' AND pg_get_constraintdef(oid) NOT LIKE '%''paid''%') THEN
      ALTER TABLE store_orders DROP CONSTRAINT store_orders_payment_status_check;
      ALTER TABLE store_orders ADD CONSTRAINT store_orders_payment_status_check CHECK (payment_status IN ('unpaid', 'test', 'paid'));
    END IF;
  END $$;

  /* ---------- customers' ratings of their delivered orders (server/storeRatings.ts; owner, 17 Dec 2026) ----------
     One per order, made by the shopper from his account on the store once the order was delivered, and changed by him
     later. show_on_store: he allowed it on the store's page (its reviews block), with only name (the first word of his
     order's name, sealed) and city (his order's city when it is one of Jordan's cities). text is sealed too. Goes with
     its order, and with his shopper account when he deletes it (server/shoppers.ts deleteShopper). */
  CREATE TABLE IF NOT EXISTS store_ratings (
    id            BIGSERIAL PRIMARY KEY,
    order_id      BIGINT NOT NULL UNIQUE REFERENCES store_orders (id) ON DELETE CASCADE,
    account_id    BIGINT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    stars         SMALLINT NOT NULL CHECK (stars BETWEEN 1 AND 5),
    text          TEXT NOT NULL DEFAULT '',
    show_on_store BOOLEAN NOT NULL DEFAULT false,
    name          TEXT,
    city          TEXT,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS store_ratings_shown ON store_ratings (account_id, updated_at DESC) WHERE show_on_store;

  /* ---------- visitors of the stores at their addresses (server/storeVisits.ts) ----------
     store_visits: one row per page a visitor opened, kept only for yesterday and today (Jordan time). No IP address,
     browser name or page address: visitor is a keyed fingerprint that changes every day and differs per shop, source is
     one word. new_visit: the visitor had opened nothing in this store for 30 minutes (or it is a new day).
     store_visit_days: the older days rolled up, one row per shop per day, kept for good. sources: visits by source
     word; products: views of the day's 20 most viewed products, by product id. */
  CREATE TABLE IF NOT EXISTS store_visits (
    account_id BIGINT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    visitor    TEXT NOT NULL,
    kind       TEXT NOT NULL CHECK (kind IN ('home', 'product', 'page', 'cart')),
    product_id BIGINT,
    source     TEXT NOT NULL CHECK (source IN ('whatsapp', 'instagram', 'facebook', 'tiktok', 'google', 'direct', 'other')),
    new_visit  BOOLEAN NOT NULL
  );
  CREATE INDEX IF NOT EXISTS store_visits_shop_at ON store_visits (account_id, at);
  /* each saved view asks whether this visitor opened anything in the last 30 minutes (server/storeVisits.ts) */
  CREATE INDEX IF NOT EXISTS store_visits_visitor ON store_visits (account_id, visitor, at);
  CREATE TABLE IF NOT EXISTS store_visit_days (
    account_id BIGINT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    day        DATE NOT NULL,
    visitors   INTEGER NOT NULL DEFAULT 0,
    visits     INTEGER NOT NULL DEFAULT 0,
    views      INTEGER NOT NULL DEFAULT 0,
    sources    JSONB NOT NULL DEFAULT '{}',
    products   JSONB NOT NULL DEFAULT '{}',
    PRIMARY KEY (account_id, day)
  );
  /* hours: the day's visits by the hour they started (Jordan time, "0" to "23"), for the Reports page's busiest times.
     Days rolled up before this column came have none: they read as no visits by hour (their day totals still count). */
  ALTER TABLE store_visit_days ADD COLUMN IF NOT EXISTS hours JSONB NOT NULL DEFAULT '{}';

  /* ---------- themes bought ---------- */
  CREATE TABLE IF NOT EXISTS theme_purchases (
    id         BIGSERIAL PRIMARY KEY,
    account_id BIGINT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    theme_id   TEXT NOT NULL,
    price      NUMERIC(10, 3) NOT NULL DEFAULT 0,
    paid_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (account_id, theme_id)
  );
  -- the way it was paid (card or cliq), for the payment numbers in Diwan; purchases from before have none
  ALTER TABLE theme_purchases ADD COLUMN IF NOT EXISTS method TEXT;
  CREATE INDEX IF NOT EXISTS theme_purchases_theme ON theme_purchases (theme_id);

  /* ---------- papers staff check (courier proof, commercial registration) ---------- */
  CREATE TABLE IF NOT EXISTS documents (
    id          BIGSERIAL PRIMARY KEY,
    account_id  BIGINT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    kind        TEXT NOT NULL CHECK (kind IN ('courier_proof', 'commercial_registration', 'other')),
    name        TEXT NOT NULL,
    file_key    TEXT,                 -- set once file storage exists
    status      TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'approved', 'rejected')),
    reviewed_by BIGINT REFERENCES staff (id),
    note        TEXT NOT NULL DEFAULT '',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  /* The file itself, kept in the database like ticket pictures (there is no separate file storage): its bytes encrypted
     with server/crypto.ts sealBytes(), the type read from those bytes, and its size. partner and partner_kind say which
     delivery partner a courier proof is for (the name sealed; kind 0 a shipping company, 1 a person), as the merchant
     named them when the file was sent. Rows from before have no file (data IS NULL). */
  ALTER TABLE documents ADD COLUMN IF NOT EXISTS data BYTEA;
  /* A document's address in every link (its file, its review): a random code of 32 letters and digits, never the
     counting number, so no one can find a document by trying the next number. Older rows get one here. */
  ALTER TABLE documents ADD COLUMN IF NOT EXISTS public_id TEXT;
  ALTER TABLE documents ALTER COLUMN public_id SET DEFAULT replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  UPDATE documents SET public_id = replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') WHERE public_id IS NULL;
  CREATE UNIQUE INDEX IF NOT EXISTS documents_public_id ON documents (public_id);
  /* A rejected document is shown to its merchant once in a pop-up with the reason (components/DocumentRejected.tsx):
     this is set when they close it, and cleared each time Diwan rejects it again. */
  ALTER TABLE documents ADD COLUMN IF NOT EXISTS rejection_seen BOOLEAN NOT NULL DEFAULT false;
  ALTER TABLE documents ADD COLUMN IF NOT EXISTS mime TEXT;
  ALTER TABLE documents ADD COLUMN IF NOT EXISTS bytes INTEGER;
  ALTER TABLE documents ADD COLUMN IF NOT EXISTS partner TEXT NOT NULL DEFAULT '';
  ALTER TABLE documents ADD COLUMN IF NOT EXISTS partner_kind SMALLINT;
  CREATE INDEX IF NOT EXISTS documents_account ON documents (account_id, kind, created_at);
  /* A document's number among its account's documents of the same kind ("Proof of delivery #002"), kept for good: it was
     counted on every read before, so removing one renumbered the rest and the merchant and staff no longer meant the
     same file by the same number. A new document takes the next number after every one of its kind, removed ones too,
     so a number is never given twice. Rows from before get the number they showed until now (their place in the order
     they were sent), after any number already given in their account, before the unique index needs them. */
  ALTER TABLE documents ADD COLUMN IF NOT EXISTS seq INTEGER;
  UPDATE documents d SET seq = n.seq
    FROM (SELECT x.id,
                 COALESCE((SELECT max(m.seq) FROM documents m WHERE m.account_id = x.account_id AND m.kind = x.kind), 0)
                   + row_number() OVER (PARTITION BY x.account_id, x.kind ORDER BY x.created_at, x.id) AS seq
            FROM documents x WHERE x.seq IS NULL) n
   WHERE d.id = n.id;
  CREATE UNIQUE INDEX IF NOT EXISTS documents_seq ON documents (account_id, kind, seq);
  /* Set when the merchant removes a document. Its file goes (data and file_key are cleared, as the merchant asked, once
     the few minutes he can undo it in are over: server/documents.ts RESTORE_MINUTES; it is never served meanwhile) but
     the row stays as a record for staff: a proof staff were checking, or already approved, doesn't vanish from Diwan
     without a trace. The merchant's own pages and limits never count it again. */
  ALTER TABLE documents ADD COLUMN IF NOT EXISTS removed_at TIMESTAMPTZ;
  /* draft: a courier proof Diwan doesn't see yet. Proofs used to be drafts until the merchant saved his delivery choice
     with his own courier; since 2026-11-24 none is made (app/api/documents POST) and start-up hands the old ones over
     (below, with sent_at). Kept so old rows and the NOT draft filters stay valid. */
  ALTER TABLE documents ADD COLUMN IF NOT EXISTS draft BOOLEAN NOT NULL DEFAULT false;

  /* ---------- pictures and videos of the stores (product photos, logos, designs, page backgrounds) ---------- */
  /* One row per file a merchant's store shows, served to anyone at /media/<id> (server/media.ts). The id is random and
     long, so a file can't be guessed. The bytes are kept here (data) while MEDIA_BACKEND is postgres; with another
     backend this row keeps only what the file is and the bytes live there (data stays NULL). sha256 lets the same file
     sent twice by one store be kept once. Not encrypted, on purpose: every storefront visitor sees these pictures. */
  CREATE TABLE IF NOT EXISTS media (
    id          TEXT PRIMARY KEY,
    account_id  BIGINT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    kind        TEXT NOT NULL CHECK (kind IN ('product', 'logo', 'design', 'background')),
    mime        TEXT NOT NULL,
    bytes       INTEGER NOT NULL CHECK (bytes > 0),
    sha256      TEXT NOT NULL,
    backend     TEXT NOT NULL DEFAULT 'postgres',
    data        BYTEA,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE UNIQUE INDEX IF NOT EXISTS media_account_sha ON media (account_id, sha256);
  CREATE INDEX IF NOT EXISTS media_account_created ON media (account_id, created_at);
  /* unused_since: when the sweep (server/media.ts sweepUnusedMedia) first found no saved page using the file, NULL
     while one uses it. A file goes only once it was unused that long (UNUSED_DAYS), not just once it is that old: a
     photo removed and brought back by Undo, or a picture re-used, stays. Files kept before this column start unmarked,
     so none goes sooner than it would have. */
  ALTER TABLE media ADD COLUMN IF NOT EXISTS unused_since TIMESTAMPTZ;
  /* was_used: a saved page has named the file since it was last sent. One no page named yet (a design or product still
     being written) keeps the full UNUSED_DAYS, also in a store that is full (server/media.ts sweepInTx). */
  ALTER TABLE media ADD COLUMN IF NOT EXISTS was_used BOOLEAN NOT NULL DEFAULT false;

  /* ---------- messages to merchants ---------- */
  CREATE TABLE IF NOT EXISTS announcements (
    id         BIGSERIAL PRIMARY KEY,
    title_en   TEXT NOT NULL,
    title_ar   TEXT NOT NULL,
    body_en    TEXT NOT NULL DEFAULT '',
    body_ar    TEXT NOT NULL DEFAULT '',
    audience   JSONB NOT NULL DEFAULT '{"all": true}',   -- {"all":true}, {"newStores":true} or {"accounts":[ids]}
    banner     BOOLEAN NOT NULL DEFAULT true,
    starts_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    ends_at    TIMESTAMPTZ,
    created_by BIGINT REFERENCES staff (id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  /* the merchant's bell. account_id NULL with an announcement_id: shown to whoever the announcement is for */
  CREATE TABLE IF NOT EXISTS notifications (
    id              BIGSERIAL PRIMARY KEY,
    account_id      BIGINT REFERENCES accounts (id) ON DELETE CASCADE,
    announcement_id BIGINT REFERENCES announcements (id) ON DELETE CASCADE,
    kind            TEXT NOT NULL,
    params          JSONB NOT NULL DEFAULT '{}',
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS notifications_account ON notifications (account_id, created_at DESC);
  /* an announcement's bell line, and its reads, are found by the announcement (Diwan's lists count them per row) */
  CREATE INDEX IF NOT EXISTS notifications_announcement ON notifications (announcement_id) WHERE announcement_id IS NOT NULL;
  /* "has the merchant an unread reply on this ticket" (the tickets list asks once per ticket) */
  CREATE INDEX IF NOT EXISTS notifications_account_kind ON notifications (account_id, kind);
  CREATE TABLE IF NOT EXISTS notification_reads (
    notification_id BIGINT NOT NULL REFERENCES notifications (id) ON DELETE CASCADE,
    account_id      BIGINT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    read_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (notification_id, account_id)
  );
  /* What the merchant chose on Settings, Customize notifications (app/api/notification-prefs/route.ts):
     prefs = { "<event>": { "whatsapp": true|false, "email": true|false } } for the events in components/notifyPrefs.ts
     (newOrder, storeRating, productRating, shippingRating, customerQuestion, lowStock, outOfStock). No row, or an event
     missing from prefs: the default, both on. server/notify.ts reads the email choice of the events it emails
     (notifyPrefs.ts LIVE_EMAIL); WhatsApp is not sent yet. The bell does not use it. */
  CREATE TABLE IF NOT EXISTS notification_prefs (
    account_id BIGINT PRIMARY KEY REFERENCES accounts (id) ON DELETE CASCADE,
    prefs      JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );

  /* ---------- complaints about stores ---------- */
  CREATE TABLE IF NOT EXISTS store_reports (
    id               BIGSERIAL PRIMARY KEY,
    account_id       BIGINT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    reporter_kind    TEXT NOT NULL CHECK (reporter_kind IN ('customer', 'staff')),
    reporter_contact TEXT NOT NULL DEFAULT '',
    reason           TEXT NOT NULL CHECK (reason IN ('scam', 'fake', 'banned', 'other')),
    body             TEXT NOT NULL DEFAULT '',
    status           TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'checking', 'closed')),
    notes            TEXT NOT NULL DEFAULT '',
    handled_by       BIGINT REFERENCES staff (id),
    ip               TEXT NOT NULL DEFAULT '',
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
  );

  /* The team's internal notes about a store (Diwan's store page, «ملاحظات داخلية»: the redesign mock-up's yellow sticky
     notes, html:1423). Only Diwan reads them; the merchant never sees them. The text is staff-written about the merchant,
     so it is stored sealed (server/crypto.ts), like the suspend reasons. Added 13 Dec 2026. */
  CREATE TABLE IF NOT EXISTS shop_notes (
    id         BIGSERIAL PRIMARY KEY,
    account_id BIGINT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    staff_id   BIGINT REFERENCES staff (id),
    body       TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS shop_notes_account ON shop_notes (account_id, created_at DESC);

  /* ---------- platform-wide settings and features ---------- */
  CREATE TABLE IF NOT EXISTS platform_settings (
    key        TEXT PRIMARY KEY,
    value      JSONB NOT NULL,
    updated_by BIGINT REFERENCES staff (id),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  /* Two rows nothing has read or written since 2026-11-16 go (2026-11-23): 'trial_days' (the free trial's length; Bastah
     has no free trial) and 'site_content' (the landing page's words, once saved from Diwan > Website; the website's copy
     lives in code, components/siteContent.ts). */
  DELETE FROM platform_settings WHERE key IN ('trial_days', 'site_content');

  /* ---------- theme and app marketplace ---------- */
  /* name, email and company: sealed (server/crypto.ts). email_hash: the email's fingerprint, which keeps it unique (its
     index is made by encryptOldRows, server/encryptData.ts) */
  CREATE TABLE IF NOT EXISTS developers (
    id         BIGSERIAL PRIMARY KEY,
    name       TEXT NOT NULL,
    email      TEXT NOT NULL UNIQUE,
    company    TEXT NOT NULL DEFAULT '',
    status     TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'approved', 'blocked')),
    share_pct  NUMERIC(5, 2) NOT NULL DEFAULT 70,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  ALTER TABLE developers ADD COLUMN IF NOT EXISTS email_hash TEXT;
  CREATE TABLE IF NOT EXISTS marketplace_items (
    id           BIGSERIAL PRIMARY KEY,
    developer_id BIGINT REFERENCES developers (id),   -- NULL: made by Bastah
    kind         TEXT NOT NULL CHECK (kind IN ('theme', 'app')),
    key          TEXT NOT NULL UNIQUE,
    name         TEXT NOT NULL,
    description  TEXT NOT NULL DEFAULT '',
    price        NUMERIC(10, 3) NOT NULL DEFAULT 0,
    version      TEXT NOT NULL DEFAULT '1.0',
    status       TEXT NOT NULL DEFAULT 'sent' CHECK (status IN ('sent', 'checking', 'approved', 'rejected', 'live', 'removed')),
    reviewed_by  BIGINT REFERENCES staff (id),
    note         TEXT NOT NULL DEFAULT '',
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
  );

  /* agent A: a staff member given a temporary password by an owner picks their own at the first sign-in */
  ALTER TABLE staff ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT false;

  /* the language each merchant and staff member uses Bastah in (server/lang.ts), saved when they sign in or switch it, so
     the emails sent while they are away come in that language alone. NULL until then: those emails come in both. */
  ALTER TABLE accounts ADD COLUMN IF NOT EXISTS lang TEXT CHECK (lang IN ('ar', 'en'));
  ALTER TABLE staff ADD COLUMN IF NOT EXISTS lang TEXT CHECK (lang IN ('ar', 'en'));

  /* agent B: merchants' optional 2-step sign-in (totp_on). Since 2026-11-21 its codes come by email (server/emailVerify.ts,
     two_step_method below); totp_secret was the authenticator app's secret before that, is no longer written for
     merchants, and is cleared whenever 2-step is turned on or off (staff still use theirs for Diwan).
     pending_totp: the password was right, the session waits for the code (counts as signed out until then). */
  ALTER TABLE accounts ADD COLUMN IF NOT EXISTS totp_secret TEXT;
  ALTER TABLE accounts ADD COLUMN IF NOT EXISTS totp_on BOOLEAN NOT NULL DEFAULT false;
  ALTER TABLE sessions ADD COLUMN IF NOT EXISTS pending_totp BOOLEAN NOT NULL DEFAULT false;
  -- one device at a time (server/auth.ts makeSession): when a newer sign-in took this session's place
  ALTER TABLE sessions ADD COLUMN IF NOT EXISTS replaced_at TIMESTAMPTZ;
  /* agent B: Diwan's shop list sorts and filters on these */
  CREATE INDEX IF NOT EXISTS shops_created ON shops (created_at DESC);
  /* "new stores" audiences count the accounts made since an announcement, pop-up or page went out (server/announce.ts) */
  CREATE INDEX IF NOT EXISTS accounts_created ON accounts (created_at);

  /* agent D: the rest of the merchant's profile from the settings page (all optional; dob as YYYY-MM-DD) */
  ALTER TABLE accounts ADD COLUMN IF NOT EXISTS city   TEXT NOT NULL DEFAULT '';
  ALTER TABLE accounts ADD COLUMN IF NOT EXISTS dob    DATE;
  ALTER TABLE accounts ADD COLUMN IF NOT EXISTS gender TEXT NOT NULL DEFAULT '' CHECK (gender IN ('', 'male', 'female'));
  /* agent D: Diwan's queues */
  CREATE INDEX IF NOT EXISTS documents_status ON documents (status, created_at DESC);
  CREATE INDEX IF NOT EXISTS store_reports_status ON store_reports (status, created_at DESC);
  CREATE INDEX IF NOT EXISTS store_reports_account ON store_reports (account_id, created_at DESC);

  /* encryption (server/crypto.ts): private columns hold sealed text, so they must be TEXT without value checks, and
     emails and mobiles are found by their fingerprints. The unique indexes on the fingerprints are made by
     encryptOldRows (server/encryptData.ts) once every row has one. */
  ALTER TABLE accounts ADD COLUMN IF NOT EXISTS email_hash TEXT;
  ALTER TABLE accounts ADD COLUMN IF NOT EXISTS phone_hash TEXT;
  ALTER TABLE staff    ADD COLUMN IF NOT EXISTS email_hash TEXT;
  ALTER TABLE accounts ALTER COLUMN dob TYPE TEXT USING dob::text;
  ALTER TABLE accounts DROP CONSTRAINT IF EXISTS accounts_gender_check;
  ALTER TABLE store_data ADD COLUMN IF NOT EXISTS plain_len INT;
  /* the theme the store's design is built on (seen-themes: the active one, or the theme a saved copy came from) */
  ALTER TABLE shops ADD COLUMN IF NOT EXISTS theme_id TEXT NOT NULL DEFAULT 'dukkan';
  /* the ways to pay the merchant chose ("cliq,cash"; "" none yet); NULL: an older store that never chose (every way Bastah has on) */
  ALTER TABLE shops ADD COLUMN IF NOT EXISTS store_pays TEXT;

  /* The theme store's list, run from Diwan (components/themeListing.ts). A "code" theme's look is in the code and its
     empty words fall back to the code's; a "design" theme is all here (design: the whole store design, as JSON). The
     two code themes sold today start live at their prices. Bastah's free designs (dukkan, mada) are every store's and
     are not listed. */
  CREATE TABLE IF NOT EXISTS catalog_themes (
    id          TEXT PRIMARY KEY,
    source      TEXT NOT NULL CHECK (source IN ('code', 'design')),
    status      TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'review', 'live', 'hidden')),
    name        JSONB,
    tagline     JSONB,
    about       JSONB,
    features    JSONB,
    tags        JSONB,
    price       NUMERIC(10, 3) NOT NULL DEFAULT 0 CHECK (price >= 0),
    sort        INT NOT NULL DEFAULT 100,
    featured    BOOLEAN NOT NULL DEFAULT false,
    demo        JSONB,
    design      JSONB,
    released_at TIMESTAMPTZ,
    created_by  BIGINT REFERENCES staff (id),
    updated_by  BIGINT REFERENCES staff (id),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS catalog_themes_store ON catalog_themes (status, sort);
  -- themes are only live or hidden now: a draft or a theme in review becomes hidden (still only staff see it)
  UPDATE catalog_themes SET status = 'hidden' WHERE status IN ('draft', 'review');

  /* Pages Bastah's team publishes for merchants, read inside their dashboard (guides, news, rules). Made in Diwan's
     marketing pages (/diwan/pages): draft → live → hidden. audience as in announcements (server/announce.ts). Not
     private, so not sealed. */
  /* the Developer role (components/diwan/perms.ts): a database made before it allows it too */
  DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'staff_role_check' AND pg_get_constraintdef(oid) NOT LIKE '%developer%') THEN
      ALTER TABLE staff DROP CONSTRAINT staff_role_check;
      ALTER TABLE staff ADD CONSTRAINT staff_role_check CHECK (role IN ('owner', 'support', 'developer'));
    END IF;
  END $$;
  -- Diwan has no roles any more (2026-11-19): every staff member is an owner
  UPDATE staff SET role = 'owner' WHERE role <> 'owner';

  CREATE TABLE IF NOT EXISTS dukkan_pages (
    id           BIGSERIAL PRIMARY KEY,
    slug         TEXT NOT NULL UNIQUE,
    title_en     TEXT NOT NULL,
    title_ar     TEXT NOT NULL,
    summary_en   TEXT NOT NULL DEFAULT '',
    summary_ar   TEXT NOT NULL DEFAULT '',
    body_en      TEXT NOT NULL DEFAULT '',
    body_ar      TEXT NOT NULL DEFAULT '',
    status       TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'live', 'hidden')),
    in_menu      BOOLEAN NOT NULL DEFAULT false,
    sort         INT NOT NULL DEFAULT 100,
    audience     JSONB NOT NULL DEFAULT '{"all": true}',
    published_at TIMESTAMPTZ,
    created_by   BIGINT REFERENCES staff (id),
    updated_by   BIGINT REFERENCES staff (id),
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE TABLE IF NOT EXISTS dukkan_page_views (
    page_id    BIGINT NOT NULL REFERENCES dukkan_pages (id) ON DELETE CASCADE,
    account_id BIGINT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    seen_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (page_id, account_id)
  );

  /* Pop-ups Bastah's team shows merchants in their dashboard (an offer, a new feature, a notice), made in Diwan's
     marketing pages (/diwan/popups): draft → live → ended, between starts_at and ends_at, to an audience as in
     announcements. Each merchant sees one at most once (popup_views); "clicked" counts its button. */
  CREATE TABLE IF NOT EXISTS popups (
    id          BIGSERIAL PRIMARY KEY,
    title_en    TEXT NOT NULL,
    title_ar    TEXT NOT NULL,
    body_en     TEXT NOT NULL DEFAULT '',
    body_ar     TEXT NOT NULL DEFAULT '',
    image       TEXT NOT NULL DEFAULT '',
    button_en   TEXT NOT NULL DEFAULT '',
    button_ar   TEXT NOT NULL DEFAULT '',
    button_link TEXT NOT NULL DEFAULT '',
    status      TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'live', 'ended')),
    audience    JSONB NOT NULL DEFAULT '{"all": true}',
    starts_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    ends_at     TIMESTAMPTZ,
    priority    INT NOT NULL DEFAULT 0,
    created_by  BIGINT REFERENCES staff (id),
    updated_by  BIGINT REFERENCES staff (id),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE TABLE IF NOT EXISTS popup_views (
    popup_id   BIGINT NOT NULL REFERENCES popups (id) ON DELETE CASCADE,
    account_id BIGINT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    seen_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    clicked_at TIMESTAMPTZ,
    PRIMARY KEY (popup_id, account_id)
  );
  /* A pop-up is drawn by one of the coded templates (components/popupTemplateRules.ts: "card", "theme-gift", ...) with
     its slots filled in (slots: { key: {en, ar} | "text" | {en: [...], ar: [...]} }, checked by server/popups.ts).
     title_en/title_ar keep its title for Diwan's lists and the activity log; the other text columns are a card's, kept
     filled for cards. placement: 'home' (the dashboard home only) or 'any' (any merchant page after sign-in). Not
     private, so not sealed (like the columns above). */
  ALTER TABLE popups ADD COLUMN IF NOT EXISTS template  TEXT NOT NULL DEFAULT 'card';
  ALTER TABLE popups ADD COLUMN IF NOT EXISTS slots     JSONB NOT NULL DEFAULT '{}';
  ALTER TABLE popups ADD COLUMN IF NOT EXISTS placement TEXT NOT NULL DEFAULT 'home';
  DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'popups_placement_check') THEN
      ALTER TABLE popups ADD CONSTRAINT popups_placement_check CHECK (placement IN ('home', 'any'));
    END IF;
  END $$;
  -- pop-ups made before templates were cards: their words move into the card's slots (once: only while slots are empty)
  UPDATE popups SET slots = jsonb_build_object(
      'title', jsonb_build_object('en', title_en, 'ar', title_ar),
      'body', jsonb_build_object('en', body_en, 'ar', body_ar),
      'image', image,
      'button', jsonb_build_object('en', button_en, 'ar', button_ar),
      'buttonLink', button_link)
   WHERE template = 'card' AND slots = '{}'::jsonb;

  /* What start-up put in once (a pop-up, an announcement), by name, so it is never put in again: not even after staff
     delete or end it. */
  CREATE TABLE IF NOT EXISTS start_seeds (
    key     TEXT PRIMARY KEY,
    done_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  DO $$
  DECLARE nid BIGINT;
  BEGIN
    /* The founders' gift (Mada, Bastah's free theme) used to be written into the pages (components/ThemePopup.tsx) and
       shown once to every account after it signed in. It is a pop-up run from Diwan now, with the same words, for the
       stores that sign up while it is live, on whichever merchant page they open first. */
    IF NOT EXISTS (SELECT 1 FROM start_seeds WHERE key = 'founders-gift') THEN
      INSERT INTO popups (template, slots, title_en, title_ar, status, audience, placement, priority)
      VALUES ('theme-gift', jsonb_build_object(
          'badge', jsonb_build_object('en', 'A gift for you', 'ar', 'هدية لك'),
          'title', jsonb_build_object('en', 'Bastah Founders', 'ar', 'مؤسسو بسطة'),
          'body', jsonb_build_object('en', 'Because you are one of Bastah''s founders, we are gifting you this free theme for your store.', 'ar', 'لأنك من مؤسسي بسطة، نهديك هذا التصميم مجانًا لتستخدمه في متجرك.'),
          'note', jsonb_build_object('en', 'It stays in My themes, so you can use it any time.', 'ar', 'يبقى في «ثيماتي» لتستخدمه في أي وقت.'),
          'theme', 'mada',
          'image', '/themes/mada.jpg',
          'use', jsonb_build_object('en', 'Use it on my store', 'ar', 'استخدمه في متجري'),
          'preview', jsonb_build_object('en', 'Preview', 'ar', 'معاينة'),
          'later', jsonb_build_object('en', 'Later', 'ar', 'لاحقًا')),
        'Bastah Founders', 'مؤسسو بسطة', 'live', '{"newStores": true}', 'any', 10);
      INSERT INTO start_seeds (key) VALUES ('founders-gift');
    END IF;
    /* The welcome in the bell used to be added by the page itself (components/DashboardBar.tsx). It is an announcement
       now (bell only, no banner) for the stores that sign up while it runs; each store reads it once, as any other. */
    IF NOT EXISTS (SELECT 1 FROM start_seeds WHERE key = 'welcome-note') THEN
      INSERT INTO announcements (title_en, title_ar, body_en, body_ar, audience, banner)
      VALUES ('Welcome to Bastah!', 'أهلًا بك في بسطة!', 'Finish setting up your store to start selling.', 'أكمل إعداد متجرك لتبدأ البيع.', '{"newStores": true}', false)
      RETURNING id INTO nid;
      INSERT INTO notifications (account_id, announcement_id, kind) VALUES (NULL, nid, 'announcement');
      INSERT INTO start_seeds (key) VALUES ('welcome-note');
    END IF;
    /* the two rows above, seeded before the Bastah name (16 Dec 2026) on a database that already ran: renamed once */
    IF NOT EXISTS (SELECT 1 FROM start_seeds WHERE key = 'bastah-rename') THEN
      UPDATE popups SET title_en = 'Bastah Founders', title_ar = 'مؤسسو بسطة',
        slots = jsonb_set(jsonb_set(slots, '{title}', jsonb_build_object('en', 'Bastah Founders', 'ar', 'مؤسسو بسطة')), '{body}', jsonb_build_object('en', 'Because you are one of Bastah''s founders, we are gifting you this free theme for your store.', 'ar', 'لأنك من مؤسسي بسطة، نهديك هذا التصميم مجانًا لتستخدمه في متجرك.'))
        WHERE template = 'theme-gift' AND title_en = 'Dukkan Founders';
      UPDATE announcements SET title_en = 'Welcome to Bastah!', title_ar = 'أهلًا بك في بسطة!' WHERE title_en = 'Welcome to Dukkan!';
      INSERT INTO start_seeds (key) VALUES ('bastah-rename');
    END IF;
    /* the support email merchants see, when it was saved from Diwan while the old name's address was still the default:
       moved once to the new default (only that exact old address; any other address staff wrote stays) */
    IF NOT EXISTS (SELECT 1 FROM start_seeds WHERE key = 'bastah-rename-2') THEN
      UPDATE platform_settings SET value = jsonb_set(value, '{email}', '"hello@bastah.co"')
        WHERE key = 'support_contact' AND value->>'email' = 'hello@dukkan.store';
      INSERT INTO start_seeds (key) VALUES ('bastah-rename-2');
    END IF;
    /* Bastah's domain is bastah.co (owner, 20 Dec 2026), not bastah.store: the default support address saved before that
       moves once to hello@bastah.co (only that exact address; any other address staff wrote stays) */
    IF NOT EXISTS (SELECT 1 FROM start_seeds WHERE key = 'bastah-co-domain') THEN
      UPDATE platform_settings SET value = jsonb_set(value, '{email}', '"hello@bastah.co"')
        WHERE key = 'support_contact' AND value->>'email' = 'hello@bastah.store';
      INSERT INTO start_seeds (key) VALUES ('bastah-co-domain');
    END IF;
  END $$;
  INSERT INTO catalog_themes (id, source, status, price, sort, released_at) VALUES
    ('atelier', 'code', 'live', 19.99, 10, now()), ('lamma', 'code', 'live', 39, 20, now()),
    ('riwaq', 'code', 'live', 0, 30, now()),
    ('wahj', 'code', 'live', 0, 40, now()), ('nabd', 'code', 'live', 0, 50, now()), ('bareeq', 'code', 'live', 0, 280, now()), ('mawja', 'code', 'live', 0, 270, now()), ('raqmi', 'code', 'live', 0, 260, now()), ('safra', 'code', 'live', 0, 250, now()), ('ghosn', 'code', 'live', 0, 240, now()), ('jawhar', 'code', 'live', 0, 230, now()), ('nada', 'code', 'live', 0, 220, now()), ('lamsa', 'code', 'live', 0, 210, now()), ('atyab', 'code', 'live', 0, 200, now()), ('bayti', 'code', 'live', 0, 190, now()), ('hadiya', 'code', 'live', 0, 180, now()), ('souq', 'code', 'live', 0, 170, now()), ('anaqa', 'code', 'live', 0, 160, now()), ('haqiba', 'code', 'live', 0, 150, now()), ('raneen', 'code', 'live', 0, 140, now()), ('wishah', 'code', 'live', 0, 130, now()), ('zayy', 'code', 'live', 0, 120, now()), ('farha', 'code', 'live', 0, 110, now()), ('layan', 'code', 'live', 0, 100, now()), ('hattaf', 'code', 'live', 0, 90, now()), ('khatwa', 'code', 'live', 0, 80, now()), ('majlis', 'code', 'live', 0, 70, now()), ('masar', 'code', 'live', 0, 60, now())
  ON CONFLICT (id) DO NOTHING;

  /* ---------- store orders: one order per checkout ----------
     The cart sends a key of its own with an order and keeps it until it hears the order is in (server/storeOrders.ts):
     the same key sent again (its answer was lost) gets the order already saved, never a second one. */
  ALTER TABLE store_orders ADD COLUMN IF NOT EXISTS attempt_key TEXT;
  CREATE UNIQUE INDEX IF NOT EXISTS store_orders_attempt ON store_orders (account_id, attempt_key) WHERE attempt_key IS NOT NULL;
  /* Diwan's Payment methods card counts the orders of the last 30, 90 or 365 days by way to pay
     (app/api/diwan/payment-methods): read by when they were placed, never the whole table for a short window */
  CREATE INDEX IF NOT EXISTS store_orders_created ON store_orders (created_at, payment_method);

  /* ---------- forgotten passwords: a one-time code sent to the email or mobile (server/passwordReset.ts) ----------
     One row per code asked for. contact_hash: the fingerprint of the email or mobile it was asked for (crypto.ts
     emailKey / phoneKey), which the code is checked against. account_id is NULL when nobody has that email or mobile:
     the row is still made (with a code that can never match), so asking for and checking a code answer the same whether
     there is an account or not. code_hash: an HMAC of the code with the server's key, never the code. Every
     good code of a contact works until one is used (limits: server/passwordReset.ts). A right code gives a reset
     token (only its SHA-256 kept here) good for one password change within 15 minutes. ip_hash: a keyed fingerprint of
     the address that asked, never the address. attempts: wrong tries from the connection that asked; shared_tries: from
     every other one. Rows are cleared a day after they ran out (server/endedRows.ts). */
  CREATE TABLE IF NOT EXISTS password_resets (
    id               BIGSERIAL PRIMARY KEY,
    account_id       BIGINT REFERENCES accounts (id) ON DELETE CASCADE,
    contact_hash     TEXT NOT NULL,
    code_hash        TEXT NOT NULL,
    channel          TEXT NOT NULL CHECK (channel IN ('email', 'phone')),
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at       TIMESTAMPTZ NOT NULL,
    attempts         SMALLINT NOT NULL DEFAULT 0,
    verified_at      TIMESTAMPTZ,
    token_hash       TEXT,
    token_expires_at TIMESTAMPTZ,
    used_at          TIMESTAMPTZ,
    ip_hash          TEXT NOT NULL DEFAULT ''
  );
  ALTER TABLE password_resets ADD COLUMN IF NOT EXISTS shared_tries SMALLINT NOT NULL DEFAULT 0;
  CREATE INDEX IF NOT EXISTS password_resets_contact ON password_resets (contact_hash, id DESC);
  CREATE INDEX IF NOT EXISTS password_resets_account ON password_resets (account_id) WHERE account_id IS NOT NULL;
  CREATE UNIQUE INDEX IF NOT EXISTS password_resets_token ON password_resets (token_hash) WHERE token_hash IS NOT NULL;

  /* ---------- finding a shop by its owner's name ----------
     The name is sealed, so Diwan finds it by the fingerprints of its words (server/crypto.ts nameKeys): written at sign-up
     and on every name change. NULL: not worked out yet (an account from before this column), filled in batches by
     prepareShops (server/shops.ts) before Diwan's lists read it. */
  ALTER TABLE accounts ADD COLUMN IF NOT EXISTS name_keys TEXT[];
  CREATE INDEX IF NOT EXISTS accounts_name_keys ON accounts USING GIN (name_keys);
  /* the form of those fingerprints (server/crypto.ts NAME_KEYS_VERSION): 2 adds each word without its "ال"/"al-", 3 the
     joined form of a compound name ("عبد الله" also as "عبدالله"). The partial index finds the rows still to fill. */
  ALTER TABLE accounts ADD COLUMN IF NOT EXISTS name_keys_v SMALLINT NOT NULL DEFAULT 0;
  DROP INDEX IF EXISTS accounts_name_keys_old;
  CREATE INDEX IF NOT EXISTS accounts_name_keys_old3 ON accounts (id) WHERE name_keys_v < 3;

  /* ---------- the rule a shops row's order_count and total_sales were counted by (server/shops.ts SHOP_COUNTS_VERSION) ----------
     1: the merchant's own rule (no card/CliQ test orders; sales are the orders his Home calls sales). 2: the same, with
     what he kept of an order whose every piece came back. A row counted by
     an older rule is counted again by prepareShops, in batches. */
  ALTER TABLE shops ADD COLUMN IF NOT EXISTS counts_v SMALLINT NOT NULL DEFAULT 0;
  /* the store's delivery way, for Diwan's store page (filled with counts_v 1): its own courier's name (ship_mode 'own';
     a company or person the merchant works with, made safe like the store's name) and whether customers may pick up */
  ALTER TABLE shops ADD COLUMN IF NOT EXISTS ship_name TEXT NOT NULL DEFAULT '';
  ALTER TABLE shops ADD COLUMN IF NOT EXISTS pickup BOOLEAN NOT NULL DEFAULT false;

  /* ---------- store orders Bastah Ship delivers (Diwan > Bastah Ship > Orders) ----------
     ship_by: who takes the order to the customer, as it was when the order was placed (server/storeOrders.ts):
     'dukkan' (the store delivers with Bastah Ship), 'own' (the merchant's own courier) or 'pickup' (the customer
     collects it). Orders placed before this column get it once from what their store uses now (ship_by is null only
     until then). ship_state: Bastah's delivery of a 'dukkan' order, set by staff: 'waiting', 'delivered' or 'failed'
     (not delivered, with ship_note saying why, sealed); ship_at and ship_staff: when and by whom. */
  ALTER TABLE store_orders ADD COLUMN IF NOT EXISTS ship_by TEXT CHECK (ship_by IN ('dukkan', 'own', 'pickup', 'none'));
  /* 'none': nothing in the order is delivered (codes, services). A database made before 'none' was allowed gets it once */
  DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'store_orders_ship_by_check' AND pg_get_constraintdef(oid) NOT LIKE '%none%') THEN
      ALTER TABLE store_orders DROP CONSTRAINT store_orders_ship_by_check;
      ALTER TABLE store_orders ADD CONSTRAINT store_orders_ship_by_check CHECK (ship_by IN ('dukkan', 'own', 'pickup', 'none'));
    END IF;
  END $$;
  ALTER TABLE store_orders ADD COLUMN IF NOT EXISTS ship_state TEXT NOT NULL DEFAULT 'waiting' CHECK (ship_state IN ('waiting', 'delivered', 'failed'));
  ALTER TABLE store_orders ADD COLUMN IF NOT EXISTS ship_note TEXT;
  ALTER TABLE store_orders ADD COLUMN IF NOT EXISTS ship_at TIMESTAMPTZ;
  ALTER TABLE store_orders ADD COLUMN IF NOT EXISTS ship_staff BIGINT REFERENCES staff (id) ON DELETE SET NULL;
  UPDATE store_orders o
     SET ship_by = CASE WHEN o.fulfil = 'pickup' THEN 'pickup' WHEN COALESCE(s.ship_mode, '') = 'own' THEN 'own' ELSE 'dukkan' END,
         /* an order its store already marked delivered was delivered: it never comes back as one to deliver */
         ship_state = CASE WHEN o.status = 'delivered' THEN 'delivered' ELSE o.ship_state END
    FROM shops s
   WHERE o.ship_by IS NULL AND s.account_id = o.account_id;
  CREATE INDEX IF NOT EXISTS store_orders_dukkan_ship ON store_orders (id DESC) WHERE ship_by = 'dukkan';

  /* ---------- announcements and pop-ups that were ended early ----------
     "End now" in Diwan keeps the row (it moves to the "Past" list) and says here when and by whom. Null: it ran to its
     own end, is still on, or was ended before these columns. "Start again" clears them. */
  ALTER TABLE announcements ADD COLUMN IF NOT EXISTS ended_at TIMESTAMPTZ;
  ALTER TABLE announcements ADD COLUMN IF NOT EXISTS ended_by BIGINT REFERENCES staff (id) ON DELETE SET NULL;
  ALTER TABLE popups ADD COLUMN IF NOT EXISTS ended_at TIMESTAMPTZ;
  ALTER TABLE popups ADD COLUMN IF NOT EXISTS ended_by BIGINT REFERENCES staff (id) ON DELETE SET NULL;
  /* restarted_at: when "Start again" last sent an ended announcement out again. Its start stays as it was (so "new
     stores" still means the stores made since it first went out); the bell dates it from this instead, so it is at the
     top again. Null: never started again. */
  ALTER TABLE announcements ADD COLUMN IF NOT EXISTS restarted_at TIMESTAMPTZ;
  /* draft: an announcement saved with «حفظ كمسودة» ("Save draft", the redesign mock-up, 13 Dec 2026). It stays in
     Diwan's list to be finished later and never reaches a merchant's bell or home page (server/announce.ts FOR_ACCOUNT)
     until it is published. Rows from before are all published, so the default is false. */
  ALTER TABLE announcements ADD COLUMN IF NOT EXISTS draft BOOLEAN NOT NULL DEFAULT false;

  /* ---------- store files: the platform's own, the way their bytes are kept, and files taken down ----------
     A file with no account (account_id NULL) is the platform's: a picture of a theme store design or of the starter
     design (server/media.ts adoptPlatformMedia). Staff used to send those while signed in as some merchant, so the ones
     saved then are handed to the platform here (every start: it only moves what is still under an account).
     Bytes are kept uncompressed (STORAGE EXTERNAL; pictures and videos are already compressed), so a piece of a file
     (a video's Range, a piece of a stream) is read without reading the whole file first. Applies to files kept from
     now on. media_blocked: the bytes of files Diwan took down, which can't be kept again. */
  ALTER TABLE media ALTER COLUMN account_id DROP NOT NULL;
  ALTER TABLE media ALTER COLUMN data SET STORAGE EXTERNAL;
  UPDATE media SET account_id = NULL
   WHERE account_id IS NOT NULL AND id IN (
     SELECT (regexp_matches(x.v, '/media/([A-Za-z0-9_-]{24})', 'g'))[1]
       FROM (SELECT design::text AS v FROM catalog_themes WHERE design::text LIKE '%/media/%'
             UNION ALL SELECT value::text FROM platform_settings WHERE value::text LIKE '%/media/%') x);
  CREATE TABLE IF NOT EXISTS media_blocked (
    sha256     TEXT PRIMARY KEY,
    media_id   TEXT NOT NULL,
    staff_id   BIGINT REFERENCES staff (id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );

  /* accounts.email_verified said the account proved it gets the email it signs in with. Since 2026-11-21 an account
     exists only once its email was confirmed at sign-up (see "email codes" below), so it was always true and nothing
     read it: it goes (2026-11-23). */
  ALTER TABLE accounts DROP COLUMN IF EXISTS email_verified;

  /* ---------- email codes: sign-up, 2-step sign-in, a new email (server/emailVerify.ts) ----------
     Since 2026-11-21 an account exists only once its email was confirmed at sign-up, so every account counts as
     confirmed.
     email_codes: every code sent by email. ref: what it is for ("s:" a sign-up waiting, "l:" a session waiting for its
     2-step code, "c:" an account's new email, "t:" turning 2-step on or off). Kept only as an HMAC (crypto.ts blind).
     new_email: for "c:", the address the account moves to (sealed). confirmed_at: the code was right (a second tab
     sending the same code at once is answered "ok" too). cancelled_at: the email change was given up.
     signup_pending: a sign-up whose email code isn't typed yet. Nothing in accounts until it is, so an address
     nobody confirmed holds nothing. Its browser holds the token (cookie bastah-signup). It
     works for an hour; one never finished is deleted a day after that, as ended codes are (server/endedRows.ts).
     two_step_method: how a merchant with 2-step on (totp_on) gets the code: 'email', or 'phone' (two_step_phone below). The authenticator
     app is gone: accounts that used it get their codes by email. */
  CREATE TABLE IF NOT EXISTS email_codes (
    id           BIGSERIAL PRIMARY KEY,
    ref          TEXT NOT NULL,
    purpose      TEXT NOT NULL,
    email_hash   TEXT NOT NULL,
    new_email    TEXT,
    code_hash    TEXT NOT NULL,
    attempts     SMALLINT NOT NULL DEFAULT 0,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at   TIMESTAMPTZ NOT NULL,
    used_at      TIMESTAMPTZ,
    confirmed_at TIMESTAMPTZ,
    cancelled_at TIMESTAMPTZ
  );
  CREATE INDEX IF NOT EXISTS email_codes_ref ON email_codes (ref, id DESC);
  CREATE TABLE IF NOT EXISTS signup_pending (
    id            BIGSERIAL PRIMARY KEY,
    token_hash    TEXT NOT NULL UNIQUE,
    email         TEXT NOT NULL,
    email_hash    TEXT NOT NULL,
    name          TEXT NOT NULL,
    phone         TEXT NOT NULL,
    phone_hash    TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    name_keys     TEXT[],
    name_keys_v   SMALLINT NOT NULL DEFAULT 0,
    account_id    BIGINT REFERENCES accounts (id) ON DELETE CASCADE,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at    TIMESTAMPTZ NOT NULL
  );
  ALTER TABLE accounts ADD COLUMN IF NOT EXISTS two_step_method TEXT;
  /* accounts that used an authenticator app get their codes by email from now on. Their app's secret is kept, so the
     app's codes keep signing them in too (app/api/auth/totp): nobody loses their way in, even while email is down. It
     goes when 2-step is turned off or on again. */
  UPDATE accounts SET two_step_method = 'email' WHERE totp_on AND two_step_method IS NULL;
  /* 2-step codes by phone, sent by WhatsApp (added 15 Dec 2026): two_step_method 'phone' sends them to two_step_phone, a mobile
     (+9627XXXXXXXX, sealed like the account's other private values: server/encryptData.ts) the merchant verified with a
     code before it was saved. It can differ from the account's own mobile. Cleared whenever 2-step is turned off. */
  ALTER TABLE accounts ADD COLUMN IF NOT EXISTS two_step_phone TEXT;

  /* ---------- the merchant log: what each merchant did with his account and store (server/merchantLog.ts) ----------
     Diwan's "Merchant log" and each store's page read it. Only what happened, never his products, orders or customers:
     signing up and in, his password, email, mobile and 2-step, his setup steps, going live, his store's name, link,
     theme and delivery. meta: the line's details (from / to), sealed. Lines are never changed (a trigger refuses it);
     they go with the account. */
  CREATE TABLE IF NOT EXISTS merchant_log (
    id         BIGSERIAL PRIMARY KEY,
    at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    account_id BIGINT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    action     TEXT NOT NULL,
    meta       TEXT
  );
  CREATE INDEX IF NOT EXISTS merchant_log_account ON merchant_log (account_id, id DESC);
  CREATE INDEX IF NOT EXISTS merchant_log_action ON merchant_log (action);
  CREATE INDEX IF NOT EXISTS merchant_log_at ON merchant_log (at);
  CREATE OR REPLACE FUNCTION merchant_log_frozen() RETURNS trigger AS $f$ BEGIN RAISE EXCEPTION 'merchant_log is append-only'; END $f$ LANGUAGE plpgsql;
  DROP TRIGGER IF EXISTS merchant_log_frozen ON merchant_log;
  CREATE TRIGGER merchant_log_frozen BEFORE UPDATE ON merchant_log FOR EACH ROW EXECUTE FUNCTION merchant_log_frozen();

  /* ---------- the emails visitors leave on a store (server/storeSignups.ts) ----------
     kind 'newsletter': an email left in the store's newsletter block; source: where the block was ('home', 'page': an
     info page, page_id its id, 'product'). kind 'back_in_stock': "Remind me when it's back" on a sold-out product;
     product_id, size (the sold-out size, '' for the whole product) and product_name (its name then, for when it is
     gone). Only the store's own merchant sees them (Marketing > Customer notifications). email: sealed. email_hash: a keyed
     fingerprint of the email for this shop only (the same email in two shops gives two different ones): an email is
     kept once per shop in the newsletter, and once per product and size for back in stock. The merchant sees numbers
     only, never the addresses (owner decision 2026-11-24). Back in stock: when he says a product is back, Bastah emails
     those waiting once (notified_at: when), and the address is then wiped (email ''): the row stays only to be counted
     ("told so far") and so the same email asking again for the same product is still one row (email_hash). They go
     with the account. */
  CREATE TABLE IF NOT EXISTS store_signups (
    id           BIGSERIAL PRIMARY KEY,
    account_id   BIGINT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    kind         TEXT NOT NULL CHECK (kind IN ('newsletter', 'back_in_stock')),
    email        TEXT NOT NULL,
    email_hash   TEXT NOT NULL,
    lang         TEXT NOT NULL CHECK (lang IN ('ar', 'en')),
    source       TEXT NOT NULL CHECK (source IN ('home', 'page', 'product')),
    page_id      BIGINT,
    product_id   BIGINT,
    size         TEXT NOT NULL DEFAULT '',
    product_name TEXT,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (kind <> 'back_in_stock' OR product_id IS NOT NULL)
  );
  CREATE UNIQUE INDEX IF NOT EXISTS store_signups_newsletter ON store_signups (account_id, email_hash) WHERE kind = 'newsletter';
  CREATE UNIQUE INDEX IF NOT EXISTS store_signups_back ON store_signups (account_id, email_hash, product_id, size) WHERE kind = 'back_in_stock';
  CREATE INDEX IF NOT EXISTS store_signups_account ON store_signups (account_id, kind, id DESC);
  ALTER TABLE store_signups ADD COLUMN IF NOT EXISTS notified_at TIMESTAMPTZ;
  /* back in stock, "Tell them it's back" (server/storeSignups.ts notifyBackInStock): a request in a batch being sent has
     claim_key (the batch's key for the email service), claimed_at (when a process last took it: a stale one is sent
     again under the same key by sweepBackInStock) and key_at (the key's first use: given up after 23 hours); notified_at
     stays empty until the email went out, and is set in the same statement that wipes the address. */
  ALTER TABLE store_signups ADD COLUMN IF NOT EXISTS claim_key TEXT;
  ALTER TABLE store_signups ADD COLUMN IF NOT EXISTS claimed_at TIMESTAMPTZ;
  ALTER TABLE store_signups ADD COLUMN IF NOT EXISTS key_at TIMESTAMPTZ;
  CREATE INDEX IF NOT EXISTS store_signups_claimed ON store_signups (claimed_at) WHERE claim_key IS NOT NULL;
  /* ---------- Diwan: 2-step sign-in by emailed code (server/staffSignin.ts) ----------
     Since 2026-11-22 every staff sign-in asks, after the password, for a 6-digit code sent to the member's email
     (email_codes, refs "sl:" and "sc:"). The authenticator app is gone for staff: staff.totp_on, totp_secret and
     totp_last_step stay but are no longer read or written.
     email_confirmed_at: when the member typed a code sent to their email (at a sign-in, or when they changed it). NULL:
     not confirmed yet (an owner typed it when adding them, or they haven't signed in since this came).
     staff_signins: a password that was right, waiting for its emailed code. No staff session (no bastah-diwan cookie)
     exists until the code is typed; the browser holds this row's token (cookie bastah-diwan-wait). password_hash: the
     hash the password matched; the sign-in finishes only while the account still has it. Kept 15 minutes. */
  ALTER TABLE staff ADD COLUMN IF NOT EXISTS email_confirmed_at TIMESTAMPTZ;
  CREATE TABLE IF NOT EXISTS staff_signins (
    token_hash    TEXT PRIMARY KEY,
    staff_id      BIGINT NOT NULL REFERENCES staff (id) ON DELETE CASCADE,
    password_hash TEXT NOT NULL,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at    TIMESTAMPTZ NOT NULL
  );
  CREATE INDEX IF NOT EXISTS staff_signins_staff ON staff_signins (staff_id);
  /* ---------- Diwan: remembered browsers (server/staffSignin.ts, owner decision 2026-11-22) ----------
     staff_devices: a browser where the member typed the emailed code; there the password alone signs them in later.
     The browser holds the token (cookie bastah-diwan-device, sent only to the /api/diwan/auth routes); only its hash is kept.
     password_hash / email_hash: the account's when it was remembered; the row works only while the account still has
     both. A password change, an email change and taking access away delete the member's rows. 365 days, 10 a member. */
  CREATE TABLE IF NOT EXISTS staff_devices (
    token_hash    TEXT PRIMARY KEY,
    staff_id      BIGINT NOT NULL REFERENCES staff (id) ON DELETE CASCADE,
    password_hash TEXT NOT NULL,
    email_hash    TEXT NOT NULL,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_used_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at    TIMESTAMPTZ NOT NULL
  );
  CREATE INDEX IF NOT EXISTS staff_devices_staff ON staff_devices (staff_id, last_used_at DESC);
  /* ---------- Store links given up (server/slugHolds.ts, owner decision 2026-11-22, testing S-2) ----------
     A live store that changes its link keeps its old one for 2 days (until): no other store can take it meanwhile, and a
     visit to it shows "this store moved" with the new address. slug: the old link, in small letters. After until it is
     free again (the row is only read while until is ahead, and old rows are cleared when a link is next given up). */
  CREATE TABLE IF NOT EXISTS slug_holds (
    slug       TEXT PRIMARY KEY,
    account_id BIGINT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    until      TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS slug_holds_account ON slug_holds (account_id);
  /* ---------- where each account signed in from (server/auth.ts knownSigninPlace, security audit N05) ----------
     signin_places: who ("m:<account id>" or "s:<staff id>") fully signed in from which address: only a keyed
     fingerprint of the address (crypto.ts blind), never the address. While wrong passwords from everywhere hold an
     account's sign-in, a place listed here still gets through. 90 days, 20 a person (the newest). */
  CREATE TABLE IF NOT EXISTS signin_places (
    who      TEXT NOT NULL,
    place    TEXT NOT NULL,
    last_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (who, place)
  );
  CREATE INDEX IF NOT EXISTS signin_places_at ON signin_places (last_at);
  /* ---------- Diwan: correcting a recorded payment (app/api/diwan/payments/[id], testing D-5) ----------
     version: 1 when it was recorded, one more at each correction. A correction is saved only from the version its form
     showed, so two staff correcting the same payment at once can't overwrite each other. edited_at / edited_by: the
     last correction. The values before each one are kept in its activity-log line ("shop.payment_edit"). */
  ALTER TABLE payments ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;
  ALTER TABLE payments ADD COLUMN IF NOT EXISTS edited_at TIMESTAMPTZ;
  ALTER TABLE payments ADD COLUMN IF NOT EXISTS edited_by BIGINT REFERENCES staff (id);
  /* Each correction of a payment (owner, 19 Dec 2026, R15): when, by whom, and its values before and after. Written in
     the same step as the correction (app/api/diwan/payments/[id] PATCH). Corrections made before this was kept are only
     in the activity log. */
  CREATE TABLE IF NOT EXISTS payment_edits (
    id            BIGSERIAL PRIMARY KEY,
    payment_id    BIGINT NOT NULL REFERENCES payments (id) ON DELETE CASCADE,
    account_id    BIGINT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    at            TIMESTAMPTZ NOT NULL DEFAULT now(),
    staff_id      BIGINT REFERENCES staff (id),
    old_amount    NUMERIC(10, 3) NOT NULL,
    old_method    TEXT NOT NULL,
    old_reference TEXT NOT NULL DEFAULT '',
    old_paid_on   DATE NOT NULL,
    new_amount    NUMERIC(10, 3) NOT NULL,
    new_method    TEXT NOT NULL,
    new_reference TEXT NOT NULL DEFAULT '',
    new_paid_on   DATE NOT NULL
  );
  CREATE INDEX IF NOT EXISTS payment_edits_account ON payment_edits (account_id, at);
  CREATE INDEX IF NOT EXISTS payment_edits_payment ON payment_edits (payment_id);
  /* ---------- whether a store order's delivery fee was left for the store to confirm (server/storeOrders.ts) ----------
     fee_open: true when his own courier had no fee set and the delivery was not free (the customer was told "Confirmed by
     the store"), false when not. Empty on orders placed before it was kept: the Orders page works it out from the
     settings then, as before. Kept with the order, so changing the delivery settings later never changes what an order
     was told. */
  ALTER TABLE store_orders ADD COLUMN IF NOT EXISTS fee_open BOOLEAN;
  /* ---------- Diwan: the red number beside a page in the sidebar (server/badges.ts) ----------
     staff_seen: when each staff member last opened each page that shows one ("tickets", "documents"...). What came in
     after it is new to them; opening the page again moves it to now. A page they never opened starts from the first
     time their Diwan asked for the numbers, so what was there before isn't counted as new. */
  CREATE TABLE IF NOT EXISTS staff_seen (
    staff_id BIGINT NOT NULL REFERENCES staff (id) ON DELETE CASCADE,
    tab      TEXT NOT NULL,
    seen_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (staff_id, tab)
  );
  /* ---------- the merchant dashboard's red numbers (server/merchantBadges.ts) ----------
     merchant_seen: when the merchant last opened each page that shows one ("orders", "carts", "signups"), or for "bell"
     the newest notification his bell's open panel showed. What came after it is new to him; opening the page again moves
     it. Kept here, not in his browser, so his phone and his computer agree. A page he never opened starts from the first
     time his dashboard asked for the numbers (what was there before isn't new); the bell starts with every unread
     notification. It goes with the account. */
  CREATE TABLE IF NOT EXISTS merchant_seen (
    account_id BIGINT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    tab        TEXT NOT NULL,
    seen_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (account_id, tab)
  );
  /* sent_at: when a document reached Diwan: when it was sent, or for an old courier proof kept as a draft, when it was
     handed over (a save of his delivery choice, or the start-up below). Rows from before take the day they were sent. */
  ALTER TABLE documents ADD COLUMN IF NOT EXISTS sent_at TIMESTAMPTZ;
  UPDATE documents SET sent_at = created_at WHERE sent_at IS NULL;
  ALTER TABLE documents ALTER COLUMN sent_at SET DEFAULT now();
  /* Which courier a courier proof is for, by phone (sealed; server/courierProof.ts): partner_phone is the courier the
     merchant's delivery choice had when the proof reached Diwan, and follows his courier while the proof waits for a
     check (as partner does); approved_phone is the one Diwan approved it for, kept from the approval on. A different
     courier (another phone) needs a new proof (owner decision 2026-11-23). Rows from before have neither: an approval
     without approved_phone counts for whichever courier he has, so no store loses its delivery with this change. */
  ALTER TABLE documents ADD COLUMN IF NOT EXISTS partner_phone TEXT;
  ALTER TABLE documents ADD COLUMN IF NOT EXISTS approved_phone TEXT;
  /* A courier proof is kept back only during the Undo countdown after its upload (app/api/documents/send, owner
     decision 2026-11-24). The drafts left from before (a merchant who uploaded during setup and never saved his
     delivery choice) go to Diwan now, as sent at this moment, when their file is still there and he didn't remove them.
     Runs again harmlessly: once handed over no row is a draft.
     hold_until: until when a just-uploaded proof is kept back for its page (server/courierProof.ts HOLD_MINUTES from
     the upload, moved on by the page while its Undo toast still counts, app/api/documents/send "hold"). Rows from before
     have none and wait 2 minutes from their upload, as they did. A proof still within its hold is left for its page. */
  ALTER TABLE documents ADD COLUMN IF NOT EXISTS hold_until TIMESTAMPTZ;
  UPDATE documents SET draft = false, sent_at = now()
   WHERE draft AND removed_at IS NULL AND (data IS NOT NULL OR file_key IS NOT NULL)
     AND COALESCE(hold_until, created_at + interval '2 minutes') < now();
  /* the numbers look only at what came in lately, so each count goes through a short index rather than the whole table */
  CREATE INDEX IF NOT EXISTS documents_waiting_sent ON documents (sent_at) WHERE status = 'waiting' AND NOT draft AND removed_at IS NULL;
  CREATE INDEX IF NOT EXISTS ticket_messages_merchant ON ticket_messages (created_at) WHERE author = 'merchant';
  CREATE INDEX IF NOT EXISTS store_orders_ship_new ON store_orders (created_at) WHERE ship_by = 'dukkan';
  /* ship_ready_at: when a store order became Bastah Ship's to deliver: when it was placed, or for one brought back from cancelled, refunded or delivered, when he moved it on (server/storeOrders.ts
     shipFollows). Diwan's red number beside Bastah Ship counts from it, so an order confirmed after staff last
     opened the page is still new to them. Orders from before it was kept take the time they were placed. */
  ALTER TABLE store_orders ADD COLUMN IF NOT EXISTS ship_ready_at TIMESTAMPTZ;
  ALTER TABLE store_orders ALTER COLUMN ship_ready_at SET DEFAULT now();
  UPDATE store_orders SET ship_ready_at = created_at WHERE ship_ready_at IS NULL;
  /* "Awaiting review" is gone (owner, 23 Dec 2026): an order saved with it is a new one */
  UPDATE store_orders SET status = 'pending' WHERE status = 'review';
  CREATE INDEX IF NOT EXISTS store_orders_ship_ready ON store_orders (ship_ready_at) WHERE ship_by = 'dukkan';
  CREATE INDEX IF NOT EXISTS shops_created ON shops (created_at);
  CREATE INDEX IF NOT EXISTS store_reports_created ON store_reports (created_at);
  CREATE INDEX IF NOT EXISTS payments_created ON payments (created_at);
  CREATE INDEX IF NOT EXISTS theme_purchases_paid ON theme_purchases (paid_at) WHERE price > 0;

  /* ---------- carts customers leave on a store (server/storeCarts.ts, Marketing > Abandoned carts) ----------
     A visitor's basket, kept once he has typed a valid email or Jordan mobile at checkout, so the merchant can remind
     him of it. key_hash: a keyed fingerprint of the random key his browser keeps for this store's basket (never the key
     itself). items: the lines as the server priced them from the store's own products (id, name, qty, price, size,
     picture), never the browser's prices; subtotal: their sum then. email, phone, name: sealed; email_hash: a keyed
     fingerprint of the email for this shop only (as store_signups), phone_hash the same for the mobile, so an order
     with that email or mobile marks his carts here as recovered. lang: the language he shopped in (the reminder's language). recovered_at / order_number: the order
     that ended it. reminders / reminded_at: emails sent (at most 3, one a day: storeCarts.ts). A cart with no change
     for an hour counts as abandoned; carts untouched for 30 days are deleted. They go with the account.
     abandoned_at: when a cart left an hour came back to life (he returned and the basket was saved again), so it still
     counts as abandoned, and as recovered if he then orders; null while it was never left that long. */
  CREATE TABLE IF NOT EXISTS store_carts (
    id           BIGSERIAL PRIMARY KEY,
    account_id   BIGINT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    key_hash     TEXT NOT NULL,
    email        TEXT,
    email_hash   TEXT,
    phone        TEXT,
    phone_hash   TEXT,
    name         TEXT,
    lang         TEXT NOT NULL DEFAULT 'ar' CHECK (lang IN ('ar', 'en')),
    items        JSONB NOT NULL DEFAULT '[]',
    subtotal     NUMERIC(12, 3) NOT NULL DEFAULT 0,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    recovered_at TIMESTAMPTZ,
    order_number INTEGER,
    reminders    INTEGER NOT NULL DEFAULT 0,
    reminded_at  TIMESTAMPTZ
  );
  CREATE UNIQUE INDEX IF NOT EXISTS store_carts_key ON store_carts (account_id, key_hash);
  CREATE INDEX IF NOT EXISTS store_carts_account ON store_carts (account_id, updated_at DESC);
  CREATE INDEX IF NOT EXISTS store_carts_email ON store_carts (account_id, email_hash) WHERE recovered_at IS NULL;
  CREATE INDEX IF NOT EXISTS store_carts_phone ON store_carts (account_id, phone_hash) WHERE recovered_at IS NULL;
  CREATE INDEX IF NOT EXISTS store_carts_updated ON store_carts (updated_at);
  ALTER TABLE store_carts ADD COLUMN IF NOT EXISTS abandoned_at TIMESTAMPTZ;
  /* city: the city he picked at checkout (sealed, as his name), shown on the merchant's cart card; null until he picks
     one (carts kept before 13 Dec 2026 have none) */
  ALTER TABLE store_carts ADD COLUMN IF NOT EXISTS city TEXT;
  /* moved_from: the keys (key_hash) a reminded cart was taken over from by another device with its reminder's link
     (server/storeCarts.ts takeOverReminded): those browsers' saves follow this cart and end with it; null for others */
  ALTER TABLE store_carts ADD COLUMN IF NOT EXISTS moved_from TEXT[];
  CREATE INDEX IF NOT EXISTS store_carts_moved ON store_carts USING gin (moved_from) WHERE moved_from IS NOT NULL;
  /* promised: how many reminders its first reminder said it would get at most (the store's steps then,
     server/storeCarts.ts sendAutoReminder): it never gets more, even if the store adds steps later; null until its first
     reminder (and for carts reminded before 17 Dec 2026) */
  ALTER TABLE store_carts ADD COLUMN IF NOT EXISTS promised SMALLINT;
  /* store_cart_auto: one store's automatic cart reminders (components/cartReminderRules.ts; owner, 16 Dec 2026): on or off,
     when each of the (at most three) reminders goes (hours; 0: none), what is in it (the products, his message per
     language: plain text, sealed; a discount code by its coupon id). on_since: when he last turned them on (only carts
     left after it get reminders). No row: off. Kept apart from store_data, so the browser's saving of the store's data
     can never write it without the server's checks. */
  CREATE TABLE IF NOT EXISTS store_cart_auto (
    account_id   BIGINT PRIMARY KEY REFERENCES accounts (id) ON DELETE CASCADE,
    enabled      BOOLEAN NOT NULL DEFAULT false,
    first_hours  INTEGER NOT NULL,
    second_hours INTEGER NOT NULL DEFAULT 0,
    third_hours  INTEGER NOT NULL DEFAULT 0,
    show_items   BOOLEAN NOT NULL DEFAULT true,
    show_message BOOLEAN NOT NULL DEFAULT false,
    message_ar   TEXT,
    message_en   TEXT,
    coupon_id    TEXT,
    on_since     TIMESTAMPTZ,
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  /* store_cart_reminder_sends: each automatic reminder that went out (taken before it is sent, deleted again when it
     could not go): one per cart and step (UNIQUE), so no step is ever sent twice, even by two servers at once; and the
     counts of the last 24 hours per store and per email address (address_key: the address's fingerprint, crypto.ts
     emailKey, never the address). Rows older than two days are deleted by the sweep. */
  CREATE TABLE IF NOT EXISTS store_cart_reminder_sends (
    id          BIGSERIAL PRIMARY KEY,
    account_id  BIGINT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    cart_id     BIGINT NOT NULL,
    step        INTEGER NOT NULL,
    address_key TEXT NOT NULL,
    sent_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (cart_id, step)
  );
  CREATE INDEX IF NOT EXISTS store_cart_reminder_sends_shop ON store_cart_reminder_sends (account_id, sent_at);
  CREATE INDEX IF NOT EXISTS store_cart_reminder_sends_address ON store_cart_reminder_sends (address_key, sent_at);

  /* ---------- marketing campaigns (server/campaigns.ts, Marketing > Campaigns) ----------
     store_campaigns: one message a merchant writes once for his store's customers. channel 'email', or 'mobile' (SMS /
     WhatsApp: written and saved only, until a provider is plugged in). status: 'draft' (being written), 'sending'
     (started: its recipients are in store_campaign_recipients and go out in batches), 'sent' (all went out, or as many
     as could), 'failed' (none could: note says why), 'stopped' (Bastah's staff stopped it from Diwan, stopped_by; or the
     store was suspended meanwhile, note 'suspended'). subject, heading, body, button_label, button_url: the merchant's
     words, sealed like the store's other data. audience: who it is for (components/campaignRules.ts cleanAudience).
     recipients, sent, failed, skipped: counts only (skipped: unsubscribed meanwhile, or never reached because it was
     stopped). sender: the store's name when it started, the emails' sender (fixed, so a batch sent again is the very same
     email). started_at: the store's next campaign starts Diwan's campaign_limits.gapDays days after it (not after one that failed with none sent). They go with the account. */
  CREATE TABLE IF NOT EXISTS store_campaigns (
    id           BIGSERIAL PRIMARY KEY,
    account_id   BIGINT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    channel      TEXT NOT NULL DEFAULT 'email' CHECK (channel IN ('email', 'mobile')),
    status       TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'sending', 'sent', 'failed', 'stopped')),
    subject      TEXT,
    heading      TEXT,
    body         TEXT,
    button_label TEXT,
    button_url   TEXT,
    audience     JSONB NOT NULL DEFAULT '{}',
    recipients   INTEGER NOT NULL DEFAULT 0,
    sent         INTEGER NOT NULL DEFAULT 0,
    failed       INTEGER NOT NULL DEFAULT 0,
    skipped      INTEGER NOT NULL DEFAULT 0,
    note         TEXT,
    sender       TEXT,
    stopped_by   BIGINT REFERENCES staff (id) ON DELETE SET NULL,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    started_at   TIMESTAMPTZ,
    finished_at  TIMESTAMPTZ
  );
  CREATE INDEX IF NOT EXISTS store_campaigns_account ON store_campaigns (account_id, id DESC);
  CREATE INDEX IF NOT EXISTS store_campaigns_started ON store_campaigns (account_id, started_at) WHERE started_at IS NOT NULL;
  CREATE INDEX IF NOT EXISTS store_campaigns_sending ON store_campaigns (started_at) WHERE status = 'sending';
  /* store_campaign_recipients: who a started campaign goes to, fixed when it starts, each address (or mobile) once
     (contact_hash: a keyed fingerprint of it for this shop only). contact: the address itself, sealed, kept only until
     its message went out (or failed, or was skipped), then emptied: afterwards only the fingerprint and the outcome stay.
     lang: the reader's language (the newsletter's, else the campaign's). status: 'waiting', 'sending' (in a batch handed
     to the email service, batch: that batch's key, claimed_at: when it was last handed over, key_at: when its key was
     first used), 'sent', 'failed', 'skipped'. A batch left in 'sending' by a restart is sent again with the same key,
     which the email service answers without sending twice, until the key is 23 hours old (key_at; the service keeps a
     key 24). */
  CREATE TABLE IF NOT EXISTS store_campaign_recipients (
    campaign_id  BIGINT NOT NULL REFERENCES store_campaigns (id) ON DELETE CASCADE,
    contact_hash TEXT NOT NULL,
    contact      TEXT,
    lang         TEXT NOT NULL DEFAULT 'ar' CHECK (lang IN ('ar', 'en')),
    status       TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'sending', 'sent', 'failed', 'skipped')),
    batch        TEXT,
    claimed_at   TIMESTAMPTZ,
    sent_at      TIMESTAMPTZ,
    PRIMARY KEY (campaign_id, contact_hash)
  );
  /* added after the table first shipped: a row from before has none, and its claimed_at stands in (resumeStale) */
  ALTER TABLE store_campaign_recipients ADD COLUMN IF NOT EXISTS key_at TIMESTAMPTZ;
  CREATE INDEX IF NOT EXISTS store_campaign_recipients_waiting ON store_campaign_recipients (campaign_id) WHERE status = 'waiting';
  CREATE INDEX IF NOT EXISTS store_campaign_recipients_sending ON store_campaign_recipients (claimed_at) WHERE status = 'sending';
  /* store_unsubscribes: the store's customers who asked for no more of its campaigns (the link in each campaign email,
     or their mail app's own "Unsubscribe"): a keyed fingerprint of the address or mobile for this shop only, never the
     address. Every later campaign of the store leaves them out. They go with the account. */
  CREATE TABLE IF NOT EXISTS store_unsubscribes (
    account_id   BIGINT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    contact_hash TEXT NOT NULL,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (account_id, contact_hash)
  );

  /* ---------- Bastah's campaigns to merchants (server/merchantCampaigns.ts, Diwan > Marketing > Campaigns to merchants) ----------
     accounts.marketing_off_at: when the merchant stopped Bastah's marketing emails (the link in each of these emails,
     /unsubscribe/bastah); null: on. accounts.marketing_paused_until: he paused them until then (30 days); they come again
     after it. Every campaign meanwhile leaves him out. His account's own emails (codes, orders, tickets) are not
     marketing and still come.
     merchant_campaigns: one email Bastah's team writes in Arabic and in English for merchants; each gets one of them. status: 'draft', 'sending'
     (its recipients are fixed in merchant_campaign_recipients and go out in batches), 'sent', 'failed' (none could: note
     says why), 'stopped' (stopped_by). audience: the filters it was sent with (components/merchantCampaignRules.ts).
     recipients, sent, failed, skipped: counts only. started_at counts towards the team's campaigns of the day. */
  ALTER TABLE accounts ADD COLUMN IF NOT EXISTS marketing_off_at TIMESTAMPTZ;
  ALTER TABLE accounts ADD COLUMN IF NOT EXISTS marketing_paused_until TIMESTAMPTZ;
  CREATE TABLE IF NOT EXISTS merchant_campaigns (
    id              BIGSERIAL PRIMARY KEY,
    status          TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'sending', 'sent', 'failed', 'stopped')),
    subject_en      TEXT NOT NULL DEFAULT '',
    subject_ar      TEXT NOT NULL DEFAULT '',
    heading_en      TEXT NOT NULL DEFAULT '',
    heading_ar      TEXT NOT NULL DEFAULT '',
    body_en         TEXT NOT NULL DEFAULT '',
    body_ar         TEXT NOT NULL DEFAULT '',
    button_label_en TEXT NOT NULL DEFAULT '',
    button_label_ar TEXT NOT NULL DEFAULT '',
    button_url      TEXT NOT NULL DEFAULT '',
    audience        JSONB NOT NULL DEFAULT '{}',
    recipients      INTEGER NOT NULL DEFAULT 0,
    sent            INTEGER NOT NULL DEFAULT 0,
    failed          INTEGER NOT NULL DEFAULT 0,
    skipped         INTEGER NOT NULL DEFAULT 0,
    note            TEXT,
    created_by      BIGINT REFERENCES staff (id) ON DELETE SET NULL,
    started_by      BIGINT REFERENCES staff (id) ON DELETE SET NULL,
    stopped_by      BIGINT REFERENCES staff (id) ON DELETE SET NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    started_at      TIMESTAMPTZ,
    finished_at     TIMESTAMPTZ
  );
  CREATE INDEX IF NOT EXISTS merchant_campaigns_started ON merchant_campaigns (started_at) WHERE started_at IS NOT NULL;
  CREATE INDEX IF NOT EXISTS merchant_campaigns_sending ON merchant_campaigns (started_at) WHERE status = 'sending';
  /* merchant_campaign_recipients: the merchants a started campaign goes to, fixed when it starts, each account once.
     Never their address while waiting: email is a sealed copy of the account's address taken when its batch is handed
     to the email service (so a batch sent again is the very same request), emptied once its outcome is known. lang: the
     one language his email is in ('ar' for a merchant who never chose). status and batch as in store_campaign_recipients. */
  CREATE TABLE IF NOT EXISTS merchant_campaign_recipients (
    campaign_id BIGINT NOT NULL REFERENCES merchant_campaigns (id) ON DELETE CASCADE,
    account_id  BIGINT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    lang        TEXT NOT NULL DEFAULT 'ar' CHECK (lang IN ('ar', 'en')),
    email       TEXT,
    status      TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'sending', 'sent', 'failed', 'skipped')),
    batch       TEXT,
    claimed_at  TIMESTAMPTZ,
    sent_at     TIMESTAMPTZ,
    PRIMARY KEY (campaign_id, account_id)
  );
  CREATE INDEX IF NOT EXISTS merchant_campaign_recipients_waiting ON merchant_campaign_recipients (campaign_id) WHERE status = 'waiting';
  CREATE INDEX IF NOT EXISTS merchant_campaign_recipients_sending ON merchant_campaign_recipients (claimed_at) WHERE status = 'sending';
  /* key_at: when the row's key (batch) was first handed to the email service; claimed_at moves with every try, so the
     key is given up after 23 hours by this one, as in store_campaign_recipients. Rows from before it: NULL (claimed_at counts). */
  ALTER TABLE merchant_campaign_recipients ADD COLUMN IF NOT EXISTS key_at TIMESTAMPTZ;
  /* Opens of Bastah's campaigns to merchants (Diwan's «فتح» column, the redesign mock-up html:1334; added 13 Dec 2026).
     opens_counted: the campaign's emails carry the 1×1 picture that reports an open, decided once when it starts (from the
     platform setting merchant_campaign_opens), so a batch sent again is still the very same email. opened: this
     merchant's email of it was opened at least once (a yes/no only, no time and no count, so nobody is followed). Diwan
     reads the number of yeses per campaign, never whose. Campaigns from before: not counted (Diwan shows «—»). */
  ALTER TABLE merchant_campaigns ADD COLUMN IF NOT EXISTS opens_counted BOOLEAN NOT NULL DEFAULT false;
  ALTER TABLE merchant_campaign_recipients ADD COLUMN IF NOT EXISTS opened BOOLEAN NOT NULL DEFAULT false;
  /* merchant_marketing_reasons: why a merchant last paused ('pause') or stopped ('off') Bastah's marketing emails, picked
     on the unsubscribe page (optional; reason NULL: none given). One row per merchant, the latest. Diwan shows counts per
     reason among the merchants who have them paused or stopped now, never who. */
  CREATE TABLE IF NOT EXISTS merchant_marketing_reasons (
    account_id BIGINT PRIMARY KEY REFERENCES accounts (id) ON DELETE CASCADE,
    action     TEXT NOT NULL CHECK (action IN ('pause', 'off')),
    reason     TEXT CHECK (reason IN ('too_many', 'not_relevant', 'never_asked', 'other')),
    at         TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  /* paused_until: set when the reader chose "pause this store's emails for 30 days" instead (NULL: unsubscribed for
     good). The page no longer offers a pause (owner, 19 Dec 2026: one-click unsubscribe); rows paused before still keep
     the reader out until their pause ends. Until then he is left out like the others; after it he gets the store's campaigns again. Rows kept before
     this column are unsubscribes for good, as they were. */
  ALTER TABLE store_unsubscribes ADD COLUMN IF NOT EXISTS paused_until TIMESTAMPTZ;
  /* reason: the one-line reason this unsubscribe's reader picked on the unsubscribe page after unsubscribing (one of
     components/campaignRules.ts UNSUB_REASONS; NULL: none picked), set once (server/campaigns.ts unsubReasonGiven). The
     counts the merchant sees on Marketing > Campaigns are counted from these rows (listCampaigns), so Undo, which
     deletes the row, takes its reason away too, and unsubscribing again can't count one twice (review, 19 Dec 2026).
     Rows from before have none. */
  ALTER TABLE store_unsubscribes ADD COLUMN IF NOT EXISTS reason TEXT;
  /* reason_given and store_unsub_reasons: how reasons were kept before (a yes/no on the row, and a count per store and
     reason that Undo never took back). No longer written or read since the reason is kept on the row (19 Dec 2026);
     kept so older databases need no change (accounts are reset at launch, so their old counts are simply left out). */
  ALTER TABLE store_unsubscribes ADD COLUMN IF NOT EXISTS reason_given BOOLEAN NOT NULL DEFAULT false;
  CREATE TABLE IF NOT EXISTS store_unsub_reasons (
    account_id BIGINT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    reason     TEXT NOT NULL,
    n          INT NOT NULL DEFAULT 0,
    PRIMARY KEY (account_id, reason)
  );
  /* store_unsub_pages: the merchant's own short words on his store's unsubscribe page, one per language (plain text,
     sealed). No longer written or read (owner, 19 Dec 2026: the page always shows its default words); kept so older
     databases need no change. Kept in a table of its own,
     not in store_data, so the browser's saving of the store's data can never write it without the server's cleaning. */
  CREATE TABLE IF NOT EXISTS store_unsub_pages (
    account_id BIGINT PRIMARY KEY REFERENCES accounts (id) ON DELETE CASCADE,
    message_ar TEXT,
    message_en TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );

  /* ---------- when an order was delivered (the Bastah Card and the Wallet: components/bastahCard.ts, server/wallet.ts) ----------
     Added 2026-12-12. Only new columns: no existing row is changed, but for first_delivered_at below, given its order's
     own delivered_at. */
  /* delivered_at: when the order was last marked delivered (server/storeOrders.ts setStoreOrderStatus, Bastah Ship's mark
     in server/shipOrders.ts); NULL while it is not delivered. Orders delivered before this column have none: the
     Wallet reads their delivery time from ship_at or updated_at instead (first_delivered_at below is read first). */
  ALTER TABLE store_orders ADD COLUMN IF NOT EXISTS delivered_at TIMESTAMPTZ;
  /* first_delivered_at (added 2026-12-15): the first time the order became delivered, never changed after (the same
     deliveredSet keeps it). Orders delivered before it take their delivered_at, once
     (only rows that have one and none yet: safe to run again). */
  ALTER TABLE store_orders ADD COLUMN IF NOT EXISTS first_delivered_at TIMESTAMPTZ;
  UPDATE store_orders SET first_delivered_at = delivered_at WHERE first_delivered_at IS NULL AND delivered_at IS NOT NULL;
  /* Bastah Ship's state follows the merchant's status (server/storeOrders.ts shipFollows, 23 Dec 2026): the orders whose
     status he changed before it did are put right once */
  UPDATE store_orders SET ship_state = 'delivered', ship_note = NULL, ship_staff = NULL, ship_at = COALESCE(delivered_at, updated_at)
   WHERE ship_by = 'dukkan' AND status = 'delivered' AND ship_state <> 'delivered';
  UPDATE store_orders SET ship_state = 'waiting', ship_note = NULL, ship_staff = NULL, ship_at = NULL, ship_ready_at = now()
   WHERE ship_by = 'dukkan' AND status IN ('pending', 'processing', 'shipping') AND ship_state = 'delivered';
  /* a store's delivered orders, counted for its card */
  CREATE INDEX IF NOT EXISTS store_orders_delivered ON store_orders (account_id) WHERE status = 'delivered';

  /* ---------- Bastah Ship's delivery speeds (docs/ship-options-spec.md) ----------
     Added 2026-12-13. ship_level: the speed a Bastah Ship order is delivered at, kept as it was placed
     (server/storeOrders.ts placeStoreOrder). NULL: not a Bastah Ship order, or one placed before speeds existed, which
     every page reads as standard. A new column only: no existing row is changed. */
  ALTER TABLE store_orders ADD COLUMN IF NOT EXISTS ship_level TEXT;
  DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'store_orders_ship_level_check') THEN
      ALTER TABLE store_orders ADD CONSTRAINT store_orders_ship_level_check CHECK (ship_level IS NULL OR ship_level IN ('standard', 'express', 'sameDay'));
    END IF;
  END $$;
  /* Added 2026-12-14. ship_speed: the store's own courier option an order goes with (safeOrder ownSpeeds), kept as it
     was when placed: { id, name: { en, ar }, time: { en, ar } }, the merchant's own words (made safe). NULL: standard,
     or not his own courier. A new column only: no existing row is changed. */
  ALTER TABLE store_orders ADD COLUMN IF NOT EXISTS ship_speed JSONB;

  /* ---------- the emails a store's customer gets after each step of his order (server/orderNotices.ts) ----------
     Added 2026-12-13. Only new tables and columns: no existing row is changed. */
  /* lang: the language the customer ordered in (the checkout's), so his order emails come in it alone. NULL on orders
     placed before: Arabic, the site's default. */
  ALTER TABLE store_orders ADD COLUMN IF NOT EXISTS lang TEXT CHECK (lang IN ('ar', 'en'));
  /* store_order_notices: one store's choice for one step (components/orderNoticeRules.ts NOTICE_STEPS): on or off, and his
     own subject and message per language (plain text, sealed; NULL: the starting words). No row: the step's starting
     choice (NOTICE_ON_DEFAULT) and words. Kept in a table of its own, not in store_data, so the browser's saving of the
     store's data can never write it without the server's cleaning. */
  CREATE TABLE IF NOT EXISTS store_order_notices (
    account_id BIGINT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    step       TEXT NOT NULL CHECK (step IN ('received', 'confirmed', 'shipping', 'delivered', 'refund')),
    enabled    BOOLEAN NOT NULL,
    subject_ar TEXT,
    body_ar    TEXT,
    subject_en TEXT,
    body_en    TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (account_id, step)
  );
  /* store_order_notices_sent: which step's email an order already got (claimed before it is sent, given back when it
     could not go), so moving an order back and forth never emails the customer twice for one step. (The next-order
     code's own email keeps its record on its code: store_next_codes.email_state.) */
  /* 'received' (owner, 15 Dec 2026: the «وصلنا طلبك» email when the order is placed): a database made before it gets it once */
  DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'store_order_notices_step_check' AND pg_get_constraintdef(oid) NOT LIKE '%received%') THEN
      ALTER TABLE store_order_notices DROP CONSTRAINT store_order_notices_step_check;
      ALTER TABLE store_order_notices ADD CONSTRAINT store_order_notices_step_check CHECK (step IN ('received', 'confirmed', 'shipping', 'delivered', 'refund'));
    END IF;
  END $$;
  CREATE TABLE IF NOT EXISTS store_order_notices_sent (
    order_id BIGINT NOT NULL REFERENCES store_orders (id) ON DELETE CASCADE,
    step     TEXT NOT NULL,
    sent_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (order_id, step)
  );
  /* store_invoice_emails_sent: the orders whose invoice was already emailed to their customer, and the status it went
     at (server/invoiceEmails.ts; claimed before it is sent, given back when it could not go), so it is never sent twice
     for one order. Added 2026-12-14, a new table only. 15 Dec: one row per order (it was one per order and status, so
     moving the store's «متى تُرسل الفاتورة» later could send a second one): the extra rows of an order are dropped
     (its first kept), then order_id is made unique. Both are safe to run again. */
  CREATE TABLE IF NOT EXISTS store_invoice_emails_sent (
    order_id BIGINT NOT NULL REFERENCES store_orders (id) ON DELETE CASCADE,
    status   TEXT NOT NULL,
    sent_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (order_id, status)
  );
  DELETE FROM store_invoice_emails_sent a USING store_invoice_emails_sent b
    WHERE a.order_id = b.order_id AND (a.sent_at, a.status) > (b.sent_at, b.status);
  CREATE UNIQUE INDEX IF NOT EXISTS store_invoice_emails_sent_order ON store_invoice_emails_sent (order_id);
  /* 24 Dec 2026, a new column in both: when the email is to be sent (again); NULL: it went (server/orderMail.ts) */
  ALTER TABLE store_order_notices_sent ADD COLUMN IF NOT EXISTS email_at TIMESTAMPTZ;
  ALTER TABLE store_invoice_emails_sent ADD COLUMN IF NOT EXISTS email_at TIMESTAMPTZ;
  CREATE INDEX IF NOT EXISTS store_order_notices_sent_due ON store_order_notices_sent (email_at) WHERE email_at IS NOT NULL;
  CREATE INDEX IF NOT EXISTS store_invoice_emails_sent_due ON store_invoice_emails_sent (email_at) WHERE email_at IS NOT NULL;

  /* ---------- who opened a store's campaign and who pressed its button (server/campaigns.ts) ----------
     Added 2026-12-13, only new columns. tracked: the campaign's emails carry the counting (Diwan's campaign_tracking
     was on when it started; fixed then, so a batch sent again is the very same email). opened / clicked: how many of
     its readers did, each counted once (opened_at / clicked_at on their row). Campaigns from before count nothing. */
  ALTER TABLE store_campaigns ADD COLUMN IF NOT EXISTS tracked BOOLEAN NOT NULL DEFAULT false;
  ALTER TABLE store_campaigns ADD COLUMN IF NOT EXISTS opened INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE store_campaigns ADD COLUMN IF NOT EXISTS clicked INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE store_campaign_recipients ADD COLUMN IF NOT EXISTS opened_at TIMESTAMPTZ;
  ALTER TABLE store_campaign_recipients ADD COLUMN IF NOT EXISTS clicked_at TIMESTAMPTZ;

  /* ---------- the order archive (components/orderArchive.ts, server/storeOrders.ts) ----------
     Added 2026-12-13. Only new columns: no existing row is changed. Archiving only takes a delivered order off the
     merchant's board: it stays a delivered order everywhere else (the home page, Reports).
     archived_at: when he moved it to the archive himself (dragged onto «الأرشيف», or the selection bar); NULL: not by hand.
     board_at: when he put it back on the board from the archive; the archive time he chose counts again from then, so an
     order put back does not leave again at once. A delivered order with neither is archived once his chosen time has
     passed since it was delivered. Both are cleared when the order's status changes.
     shops.archive_hours: the time he chose on the Archive page (48, 72, 168, 336, 720, or 0: only when he moves them);
     NULL takes Diwan's default (platform_settings 'order_archive'). */
  ALTER TABLE store_orders ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;
  ALTER TABLE store_orders ADD COLUMN IF NOT EXISTS board_at TIMESTAMPTZ;
  ALTER TABLE shops ADD COLUMN IF NOT EXISTS archive_hours INTEGER CHECK (archive_hours IS NULL OR archive_hours BETWEEN 0 AND 8760);

  /* The Discounts page (13 Dec 2026): the discounts an order got, [{ id, code, name, dtype, amount }] (its code, if any,
     is also in "coupon" as before), so a cancel gives each one's use back; and fingerprints of the customer's mobile and
     email (server/crypto.ts blind), so a discount for new or returning customers, or once per customer, can find his
     earlier orders without opening every order. Orders placed before have none of these (NULL): their customers are
     found by opening those orders (server/storeOrders.ts customerHistory). */
  ALTER TABLE store_orders ADD COLUMN IF NOT EXISTS discounts JSONB;
  ALTER TABLE store_orders ADD COLUMN IF NOT EXISTS customer_phone_hash TEXT;
  ALTER TABLE store_orders ADD COLUMN IF NOT EXISTS customer_email_hash TEXT;
  CREATE INDEX IF NOT EXISTS store_orders_customer_phone ON store_orders (account_id, customer_phone_hash) WHERE customer_phone_hash IS NOT NULL;
  CREATE INDEX IF NOT EXISTS store_orders_customer_email ON store_orders (account_id, customer_email_hash) WHERE customer_email_hash IS NOT NULL;

  /* ---------- the store number (owner, 14 Dec 2026) ----------
     Added 2026-12-14. Each store has its own random 5-digit number (10000-99999), never shared with another store: the
     number on his Bastah Card, and the one he writes in his bank or CliQ transfer note so Bastah knows who paid (Diwan
     finds the store by it). It is not the store's id: links and everything inside still use account_id.
     give_store_number(account): gives the store a free number if it has none yet, and returns its number (NULL when
     there is no such store). A number picked by another store at the same moment is caught and another one is tried;
     run inside a transaction it only undoes its own try, never the caller's work. server/storeNumber.ts calls it each
     time a shop row is made; the line after it gives one to every store made before, the first time this runs. */
  ALTER TABLE shops ADD COLUMN IF NOT EXISTS store_number INTEGER;
  DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'shops_store_number_check') THEN
      ALTER TABLE shops ADD CONSTRAINT shops_store_number_check CHECK (store_number IS NULL OR store_number BETWEEN 10000 AND 99999);
    END IF;
  END $$;
  CREATE UNIQUE INDEX IF NOT EXISTS shops_store_number ON shops (store_number) WHERE store_number IS NOT NULL;
  CREATE OR REPLACE FUNCTION give_store_number(acct BIGINT) RETURNS INTEGER AS $f$
  DECLARE
    n INTEGER;
  BEGIN
    SELECT store_number INTO n FROM shops WHERE account_id = acct;
    IF NOT FOUND OR n IS NOT NULL THEN RETURN n; END IF;
    FOR i IN 1..100 LOOP
      n := 10000 + floor(random() * 90000)::int;
      CONTINUE WHEN EXISTS (SELECT 1 FROM shops WHERE store_number = n);
      BEGIN
        UPDATE shops SET store_number = n WHERE account_id = acct AND store_number IS NULL;
        SELECT store_number INTO n FROM shops WHERE account_id = acct;
        RETURN n;
      EXCEPTION WHEN unique_violation THEN
        NULL; /* another store took this number at the same moment: try another */
      END;
    END LOOP;
    RAISE EXCEPTION 'no free store number found for account %', acct;
  END $f$ LANGUAGE plpgsql;
  SELECT give_store_number(account_id) FROM shops WHERE store_number IS NULL;

  /* ---------- a store closed after its setup until its merchant opens it (owner, 15 Dec 2026) ----------
     Added 2026-12-15. Finishing the setup no longer opens the store (unless Diwan's setup_auto_open is on): it waits,
     "ready", until the merchant opens it himself (app/api/store PUT).
     opened_at: the first time the store was open to customers (published and not paused), set by server/shops.ts
     syncShop and never cleared. Published, paused and never opened is Diwan's «جاهز، لم يُفتح بعد» / "Ready, not
     opened yet" (shops.ts STATUS_SQL 'ready').
     open_greeted_at: when the merchant was shown the «مبروك! متجرك مفتوح الآن» pop-up (app/api/shop/opened), so it
     shows once per store, on whichever device he is on.
     Added once, inside the check: every store published before this change went live with its first save, so it
     counts as opened (since it was published) and as greeted, and none of them gets the pop-up or the "ready" state. */
  DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'shops' AND column_name = 'opened_at') THEN
      ALTER TABLE shops ADD COLUMN opened_at TIMESTAMPTZ;
      ALTER TABLE shops ADD COLUMN open_greeted_at TIMESTAMPTZ;
      UPDATE shops SET opened_at = COALESCE(published_at, now()), open_greeted_at = now() WHERE published;
    END IF;
  END $$;
  ALTER TABLE shops ADD COLUMN IF NOT EXISTS open_greeted_at TIMESTAMPTZ;

  /* ---------- «كيف سمعت عن بسطة؟» / "How did you hear about Bastah?" (owner, 15 Dec 2026) ----------
     Added 2026-12-15. A new merchant is asked once, right after he is signed in (components/HeardAbout.tsx,
     app/api/account/heard-about); answered or skipped, he is never asked again, on any device.
     heard_about_at: when he answered or skipped; NULL: still to be asked.
     heard_about: what he picked: the id of one of Diwan's choices (platform setting heard_about), 'other', or 'skip';
       NULL with heard_about_at set: never asked (the account was made before the question existed).
     heard_about_note: his own words with 'other' (at most 120 letters), sealed like the account's other details.
     Added once, inside the check: every account made before this change counts as asked, so none of them gets it. */
  DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'accounts' AND column_name = 'heard_about_at') THEN
      ALTER TABLE accounts ADD COLUMN heard_about_at TIMESTAMPTZ;
      UPDATE accounts SET heard_about_at = now();
    END IF;
  END $$;
  ALTER TABLE accounts ADD COLUMN IF NOT EXISTS heard_about TEXT;
  ALTER TABLE accounts ADD COLUMN IF NOT EXISTS heard_about_note TEXT;

  /* ---------- the welcome guide «جولة تعريفية» / "Welcome tour" (owner, 24 Dec 2026) ----------
     Added 2026-12-24. Nine cards that show a new merchant his dashboard's pages (components/welcomeGuideState.ts,
     app/api/account/welcome-guide); finished or skipped, it never opens by itself again, on any device.
     guide_ended_at: when it ended; NULL: still to open by itself.
     guide_end: 'done' or 'skip'; NULL with guide_ended_at set: the account was made before the guide existed.
     guide_step: the furthest step reached, from 1.
     Added once, inside the check: every account made before this change counts as ended, so none of them gets it. */
  DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'accounts' AND column_name = 'guide_ended_at') THEN
      ALTER TABLE accounts ADD COLUMN guide_ended_at TIMESTAMPTZ;
      UPDATE accounts SET guide_ended_at = now();
    END IF;
  END $$;
  ALTER TABLE accounts ADD COLUMN IF NOT EXISTS guide_end TEXT;
  ALTER TABLE accounts ADD COLUMN IF NOT EXISTS guide_step SMALLINT;

  /* ---------- «استيراد من إنستغرام» / "Import from Instagram" (owner, 15 Dec 2026) ----------
     Added 2026-12-15. A merchant connects his Instagram business or creator account by pasting an access token
     (components/InstagramImport.tsx, app/api/instagram) and adds his posts as hidden products (server/instagram.ts).
     instagram_links: one per account. token: his access token, sealed (server/crypto.ts), never sent back to a page;
       ig_user_id and username: the account it reads, as Instagram gave them when it was checked; refreshed_at: when the
       token was last renewed with Instagram (a long-lived token lasts 60 days and is renewed now and then on use).
       Disconnecting deletes the row.
     instagram_imports: every post made into a product, so the same post is never imported twice (also after he
       disconnects and connects again, or deletes the product): media_id is Instagram's id of the post, product_id the
       product's id in his products ("seen-products"). */
  CREATE TABLE IF NOT EXISTS instagram_links (
    account_id   BIGINT PRIMARY KEY REFERENCES accounts (id) ON DELETE CASCADE,
    token        TEXT NOT NULL,
    ig_user_id   TEXT NOT NULL,
    username     TEXT NOT NULL,
    connected_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    refreshed_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE TABLE IF NOT EXISTS instagram_imports (
    account_id BIGINT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    media_id   TEXT NOT NULL,
    product_id BIGINT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (account_id, media_id)
  );

  /* ---------- «اربط نطاقك الخاص» / "Connect your own domain" (owner, 16 Dec 2026) ----------
     Added 2026-12-16. A merchant points a domain he already owns at Bastah (components/CustomDomainCard.tsx,
     app/api/shop/domain, server/customDomains.ts): his root domain (example.com) with an A record for "@" and a CNAME
     for www, or a sub-name (shop.example.com) with one CNAME. One domain per store for now: one row per account;
     removing the domain deletes the row. Not the old "domains" table (dropped above on every start).
     domain: punycode, lower case, no dot at the end (components/customDomain.ts cleanDomain). A root domain is kept
       without www; its www name is worked out from it (domainHosts), never a row of its own, so www.example.com and
       example.com can't belong to two stores.
     status: pending (no record found yet), found (the record points at Bastah; the certificate waits for the server),
       active (the domain opens the store: set only by the server's own setup, server/customDomains.ts setDomainActive),
       error (problem says what: elsewhere, other-server, taken, or www: the root is right, its www name is not).
     points_to: what his CNAME names instead, with "elsewhere" (shown to him so he can fix it).
     www_state, www_points_to: a root domain's www name at the last check (found, none, elsewhere, other-server; NULL
       for a sub-name or before a check) and what its CNAME names instead with "elsewhere". Added 2026-12-16.
     checked_at: the last DNS check; verified_at: when a check found his record (a root's A record) pointing at Bastah. A claim counts as his
       only once verified: two stores may type the same domain, and the first one verified keeps it (the unique index
       below); a check that later finds the record gone takes verified_at away again. */
  CREATE TABLE IF NOT EXISTS store_domains (
    account_id  BIGINT PRIMARY KEY REFERENCES accounts (id) ON DELETE CASCADE,
    domain      TEXT NOT NULL CHECK (domain = lower(domain) AND length(domain) BETWEEN 4 AND 253),
    status      TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'found', 'active', 'error')),
    problem     TEXT CHECK (problem IS NULL OR problem IN ('elsewhere', 'other-server', 'taken', 'www')),
    points_to   TEXT,
    checked_at  TIMESTAMPTZ,
    verified_at TIMESTAMPTZ,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE UNIQUE INDEX IF NOT EXISTS store_domains_verified ON store_domains (domain) WHERE verified_at IS NOT NULL;
  CREATE INDEX IF NOT EXISTS store_domains_domain ON store_domains (domain);
  ALTER TABLE store_domains ADD COLUMN IF NOT EXISTS www_state TEXT CHECK (www_state IS NULL OR www_state IN ('found', 'none', 'elsewhere', 'other-server'));
  ALTER TABLE store_domains ADD COLUMN IF NOT EXISTS www_points_to TEXT;
  /* the 'www' problem (a root domain whose www name is wrong): a table made earlier on 16 Dec allows it too */
  DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'store_domains_problem_check' AND pg_get_constraintdef(oid) NOT LIKE '%''www''%') THEN
      ALTER TABLE store_domains DROP CONSTRAINT store_domains_problem_check;
      ALTER TABLE store_domains ADD CONSTRAINT store_domains_problem_check CHECK (problem IS NULL OR problem IN ('elsewhere', 'other-server', 'taken', 'www'));
    END IF;
  END $$;

  /* ---------- notes for the Bastah Ship courier (owner, 16 Dec 2026) ----------
     courier_note: the merchant's standing note for Bastah Ship's courier at pickup (Delivery options «ملاحظات لمندوب
       التوصيل»: which door, call before arriving), from his setup (server/shops.ts syncShop); '' when none or not
       Bastah Ship. Sealed (server/encryptData.ts). Diwan > Bastah Ship shows it on each of the store's pickups.
     delivery_note: the customer's delivery note typed at checkout («ملاحظات التوصيل», a delivered order only), apart
       from the note to the store (notes). Sealed like the other customer details; NULL when none. */
  ALTER TABLE shops ADD COLUMN IF NOT EXISTS courier_note TEXT NOT NULL DEFAULT '';
  ALTER TABLE store_orders ADD COLUMN IF NOT EXISTS delivery_note TEXT;

  /* ---------- next-order codes (owner, decision #37, 17 Dec 2026): server/nextOrderCodes.ts ----------
     store_next_codes: the unique code a customer gets once his order is delivered, from the next-order coupon that ran
     when he placed it (seen-coupons, type 3: its prefix and what it takes off), for his next order only. coupon_id: that
     coupon; order_number: the order it came with (one code per order); phone_hash, email_hash: that customer's
     fingerprints at the store (only he can use it); starts, ends: the day it was made and the last day it works (the
     coupon's days, the day its email goes counted as the first: nextOrderCodes.ts codeEnds); used_order: the order that used it (NULL: not used). It works only while the order it
     came with is delivered (read from the order itself). */
  CREATE TABLE IF NOT EXISTS store_next_codes (
    account_id   BIGINT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    code         TEXT NOT NULL,
    coupon_id    TEXT NOT NULL,
    order_number INTEGER NOT NULL,
    phone_hash   TEXT,
    email_hash   TEXT,
    starts       DATE NOT NULL,
    ends         DATE NOT NULL,
    used_order   INTEGER,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (account_id, code)
  );
  CREATE INDEX IF NOT EXISTS store_next_codes_order ON store_next_codes (account_id, order_number);
  /* the code's own email (server/nextCodeEmails.ts; 17 Dec 2026, its record moved here from store_order_notices_sent's
     "next-code" rows): email_state NULL not sent yet, 'sending' claimed by a sweep (or its outcome unknown), 'done' sent
     or it can never go; email_at: for NULL, when it is looked at again (a code turned down for now steps aside), for
     'sending', its last try; email_key_at: the first try under its Resend Idempotency-Key, which Resend keeps 24 hours */
  ALTER TABLE store_next_codes ADD COLUMN IF NOT EXISTS email_state TEXT CHECK (email_state IN ('sending', 'done'));
  ALTER TABLE store_next_codes ADD COLUMN IF NOT EXISTS email_at TIMESTAMPTZ;
  ALTER TABLE store_next_codes ADD COLUMN IF NOT EXISTS email_key_at TIMESTAMPTZ;
  UPDATE store_next_codes n SET email_state = 'done'
    FROM store_orders o JOIN store_order_notices_sent s ON s.order_id = o.id AND s.step = 'next-code'
   WHERE o.account_id = n.account_id AND o.number = n.order_number AND n.email_state IS NULL;
  DELETE FROM store_order_notices_sent WHERE step = 'next-code';
  /* the codes whose email is not done: what the code emails' sweep reads every minute */
  DROP INDEX IF EXISTS store_next_codes_unused;
  CREATE INDEX IF NOT EXISTS store_next_codes_unsent ON store_next_codes (created_at)
    WHERE used_order IS NULL AND (email_state IS NULL OR email_state = 'sending');
  /* (made on delivery now, owner 17 Dec 2026 later: whether a code works is read from its order, so the old "off" mark
     of a cancelled order is gone) */
  ALTER TABLE store_next_codes DROP COLUMN IF EXISTS off;
  /* next_coupon: the id of the next-order coupon that ran when the order was placed (server/nextOrderCodes.ts
     runningNextCoupon): its code is made from that coupon once the order is delivered (giveNextCode); NULL: none ran */
  ALTER TABLE store_orders ADD COLUMN IF NOT EXISTS next_coupon TEXT;

  /* ---------- what the reports need, kept when it happens (owner's report rebuild, step 1, 19 Dec 2026) ----------
     Only new tables and columns: no existing row is changed (accounts are reset at launch, so older rows are not filled
     in; whatever reads these copes with NULL / no rows). Written by server/reportData.ts; the rules in
     components/reportFacts.ts. No customer's name, mobile, email or address is in any of them.

     delivery_waived: the delivery fee the order would have paid when a free delivery discount (a coupon, an automatic
     one or the "free delivery over X" offer) made it free: what the merchant pays the courier for it. NULL: no fee was
     waived. Who delivers it is ship_by, kept with the order when it was placed: 'dukkan' (Bastah Ship's price from
     Diwan: exact) or 'own' (his own courier's fee as he set it: his estimate). */
  ALTER TABLE store_orders ADD COLUMN IF NOT EXISTS delivery_waived NUMERIC(12, 3);
  /* tax_number: the store's sales tax number as it was when the order was placed (R33, components/reportFacts.ts
     taxNumberAtSale), '' when the store was not registered for sales tax then; its invoice prints this one, never a number
     typed later. NULL on orders placed before (their invoice falls back to the number in the settings now:
     components/sheetVat.ts invoiceTax). The orders he keeps himself keep it in their saved list (store_data "seen-orders"). */
  ALTER TABLE store_orders ADD COLUMN IF NOT EXISTS tax_number TEXT;

  /* Every status change of an order, in the order it happened, never changed or removed after (only with its store
     order, or its account). A store order's rows carry its id; one he keeps himself (added by hand or from his store
     preview, store_data "seen-orders") has none and is found by its number (numbers are never given twice in a store:
     components/orderNumbers.ts). field 'status': from_value -> to_value of the order's status (from_value NULL: the
     order was made); field 'payment': a store order's payment_status ('test'/'unpaid' -> 'paid' and back). actor: who
     changed it: the customer (placing it), the merchant, Bastah Ship's courier (Diwan's marks) or the system. changed_at
     is the server's time of the change (for his own orders: when his browser's save reached the server). */
  CREATE TABLE IF NOT EXISTS order_status_history (
    id             BIGSERIAL PRIMARY KEY,
    account_id     BIGINT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    order_no       INTEGER NOT NULL,
    store_order_id BIGINT REFERENCES store_orders (id) ON DELETE CASCADE,
    source         TEXT NOT NULL CHECK (source IN ('store', 'hand')),
    field          TEXT NOT NULL DEFAULT 'status' CHECK (field IN ('status', 'payment')),
    from_value     TEXT,
    to_value       TEXT NOT NULL,
    actor          TEXT NOT NULL CHECK (actor IN ('merchant', 'system', 'courier', 'customer')),
    changed_at     TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS order_status_history_order ON order_status_history (account_id, order_no, id);
  CREATE INDEX IF NOT EXISTS order_status_history_at ON order_status_history (account_id, changed_at);
  /* a page of store orders reads only its own orders' rows (server/reportData.ts orderFactsFor) */
  CREATE INDEX IF NOT EXISTS order_status_history_store ON order_status_history (store_order_id) WHERE store_order_id IS NOT NULL;
  /* Diwan's sales across every store go by the time of each change (server/orderSql.ts SALE_MOVES_SQL) */
  CREATE INDEX IF NOT EXISTS order_status_history_time ON order_status_history (changed_at) WHERE source = 'store';
  /* the status "Awaiting review" is gone (see store_orders above): its rows say New */
  UPDATE order_status_history SET from_value = 'pending' WHERE field = 'status' AND from_value = 'review';
  UPDATE order_status_history SET to_value = 'pending' WHERE field = 'status' AND to_value = 'review';

  /* Refunds: one row per refund, with its amount. lines NULL: the whole order (what was left of it), written when an
     order becomes refunded. lines [{ i, q, b, n }]: some of its products came back through a return request (order_returns):
     the line's place, how many, how many went back to the stock, and what of its net sales was given back (whole fils). undone_at: the order left refunded again (his undo, or he changed its status back): the refund did not stand;
     a report counts a row only while it is not undone (or was undone after the period it reports). reason: why (sealed,
     server/crypto.ts, when the pages come to ask for it; NULL today). */
  CREATE TABLE IF NOT EXISTS order_refunds (
    id             BIGSERIAL PRIMARY KEY,
    account_id     BIGINT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    order_no       INTEGER NOT NULL,
    store_order_id BIGINT REFERENCES store_orders (id) ON DELETE CASCADE,
    source         TEXT NOT NULL CHECK (source IN ('store', 'hand')),
    amount         NUMERIC(12, 3) NOT NULL CHECK (amount >= 0),
    lines          JSONB,
    reason         TEXT,
    actor          TEXT NOT NULL CHECK (actor IN ('merchant', 'system', 'courier', 'customer')),
    refunded_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    undone_at      TIMESTAMPTZ
  );
  CREATE INDEX IF NOT EXISTS order_refunds_account ON order_refunds (account_id, refunded_at);
  CREATE INDEX IF NOT EXISTS order_refunds_order ON order_refunds (account_id, order_no) WHERE undone_at IS NULL;
  CREATE INDEX IF NOT EXISTS order_refunds_store ON order_refunds (store_order_id) WHERE store_order_id IS NOT NULL;
  CREATE INDEX IF NOT EXISTS order_refunds_time ON order_refunds (refunded_at) WHERE lines IS NOT NULL;

  /* Return requests («طلبات الإرجاع», server/returns.ts; the rules: components/returnRules.ts). One row per request.
     source / store_order_id / order_no: the order, as in order_refunds. opened_by: the customer, or the merchant from the
     order's panel. status: requested -> accepted (or refused) -> received (the products came back) -> refunded (he gave the
     money back); closed: the order was cancelled, refunded or moved back meanwhile. lines: [{ i, q, stock? }] (the line's
     place in the order, how many, and once received whether they went back to the stock). note, refuse_reason: sealed.
     amount, pay: what he gave back and how. full_return: with it every piece of the order came back. One open request per
     order (order_returns_open), so a double press or two tabs never make two. */
  CREATE TABLE IF NOT EXISTS order_returns (
    id             BIGSERIAL PRIMARY KEY,
    account_id     BIGINT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    order_no       INTEGER NOT NULL,
    store_order_id BIGINT REFERENCES store_orders (id) ON DELETE CASCADE,
    source         TEXT NOT NULL CHECK (source IN ('store', 'hand')),
    opened_by      TEXT NOT NULL CHECK (opened_by IN ('customer', 'merchant')),
    status         TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'accepted', 'refused', 'received', 'refunded', 'closed')),
    lines          JSONB NOT NULL,
    reason         TEXT NOT NULL,
    note           TEXT,
    refuse_reason  TEXT,
    amount         NUMERIC(12, 3) CHECK (amount >= 0),
    pay            TEXT CHECK (pay IN ('cash', 'cliq')),
    full_return    BOOLEAN NOT NULL DEFAULT false,
    refund_id      BIGINT REFERENCES order_refunds (id) ON DELETE SET NULL,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    answered_at    TIMESTAMPTZ,
    received_at    TIMESTAMPTZ,
    refunded_at    TIMESTAMPTZ,
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS order_returns_account ON order_returns (account_id, id DESC);
  CREATE INDEX IF NOT EXISTS order_returns_full ON order_returns (account_id, order_no) WHERE full_return;
  CREATE UNIQUE INDEX IF NOT EXISTS order_returns_open ON order_returns (account_id, source, order_no) WHERE status IN ('requested', 'accepted', 'received');
  /* A request's photos (at most RETURN_PHOTOS): checked like a product photo, their hidden data taken out, and sealed:
     only the store's merchant is ever served them (app/api/returns/photos/[id]). */
  CREATE TABLE IF NOT EXISTS order_return_photos (
    id         TEXT PRIMARY KEY,
    return_id  BIGINT NOT NULL REFERENCES order_returns (id) ON DELETE CASCADE,
    mime       TEXT NOT NULL,
    data       BYTEA NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS order_return_photos_return ON order_return_photos (return_id);
  /* The private links that open one order's return page: the one in its "delivered" email, and the short one given after
     the emailed code. Only the token's SHA-256 is kept. */
  CREATE TABLE IF NOT EXISTS order_return_links (
    token_hash     TEXT PRIMARY KEY,
    account_id     BIGINT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    store_order_id BIGINT NOT NULL REFERENCES store_orders (id) ON DELETE CASCADE,
    expires_at     TIMESTAMPTZ NOT NULL,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS order_return_links_order ON order_return_links (store_order_id);
  /* The merchant's own choices (no row: Diwan's defaults, platform_settings 'order_returns'): whether customers may ask,
     the days after delivery, the products that can't be returned (their ids), and digital products and services. */
  CREATE TABLE IF NOT EXISTS store_returns (
    account_id BIGINT PRIMARY KEY REFERENCES accounts (id) ON DELETE CASCADE,
    enabled    BOOLEAN NOT NULL,
    days       INTEGER NOT NULL CHECK (days BETWEEN 1 AND 60),
    except_ids BIGINT[] NOT NULL DEFAULT '{}',
    digital    BOOLEAN NOT NULL DEFAULT false,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );

  /* Every change of a counted stock: a product, its size ('' none: the size's name as saved) and its colour ('' none: the
     colour's id), by how many (change: the new count less the old, unlimited counted as 0) and the count after it
     (stock_after; NULL: unlimited from then). reason: 'sale' (an order took it), 'cancel' / 'refund' (an order gave it
     back), 'back' (an order moved back to waiting gave it back), 'edit' (the merchant's save of his products: his own
     changes, and what his own and preview orders moved in his browser), 'new' (a product, size or colour added) or
     'import' (Instagram import). The stock at any moment is the last stock_after before it. */
  CREATE TABLE IF NOT EXISTS stock_history (
    id             BIGSERIAL PRIMARY KEY,
    account_id     BIGINT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    product_id     BIGINT NOT NULL,
    size           TEXT NOT NULL DEFAULT '',
    colour         TEXT NOT NULL DEFAULT '',
    change         INTEGER NOT NULL,
    stock_after    INTEGER,
    reason         TEXT NOT NULL CHECK (reason IN ('sale', 'cancel', 'refund', 'back', 'edit', 'new', 'import')),
    order_no       INTEGER,
    store_order_id BIGINT REFERENCES store_orders (id) ON DELETE SET NULL,
    changed_at     TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS stock_history_at ON stock_history (account_id, changed_at);
  CREATE INDEX IF NOT EXISTS stock_history_product ON stock_history (account_id, product_id, id);
  /* deleting an order (ON DELETE SET NULL) looks for its rows here: without it the whole table is read */
  CREATE INDEX IF NOT EXISTS stock_history_store ON stock_history (store_order_id) WHERE store_order_id IS NOT NULL;
  /* the stock was unlimited before this change (a count given to a product that had no limit): its stock then was
     "No limit", not 0 (server/reportData.ts stockAt). Older rows are false and keep the count rule. */
  ALTER TABLE stock_history ADD COLUMN IF NOT EXISTS from_unlimited BOOLEAN NOT NULL DEFAULT false;

  /* Closed months (owner, 20 Dec 2026): a store's month that has ended (Jordan time), worked out ONCE and kept as it was
     when it closed, never worked out again (server/closedMonths.ts, components/closedMonths.ts closeMonth): its Reports
     figures and every report file with every column. month: 'YYYY-MM'; closed_at: when
     it was worked out (the first request that needed it after it ended: there is no timer); data: the saved JSON, sealed
     (server/crypto.ts: it holds customers' names), so TEXT, not JSONB. One row per store and month: two requests closing
     the same month at once save it once (INSERT … ON CONFLICT DO NOTHING). */
  CREATE TABLE IF NOT EXISTS closed_months (
    account_id  BIGINT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    month       TEXT NOT NULL CHECK (month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
    closed_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    data        TEXT NOT NULL,
    UNIQUE (account_id, month)
  );
  /* marks: what the closing saw (components/closedMonths.ts MonthMarks, JSON: the highest ids of the store's status
     changes and refunds, and the refunds undone in the month): a change it did not see counts in a later month (markedAt), never in none and never in two. Only ids,
     nothing private, so not sealed. A new column only: no row is changed. */
  ALTER TABLE closed_months ADD COLUMN IF NOT EXISTS marks TEXT;
  /* A closed month's report files, each in a row of its own so one is read without the others (server/closedMonthRows.ts):
     part: the file's language and section ('ar:7'), with 'quarter:' or 'year:' before it for the end of the period the
     month ends; data: the saved JSON, sealed. Saved with their month, in one transaction. */
  CREATE TABLE IF NOT EXISTS closed_month_files (
    account_id  BIGINT NOT NULL,
    month       TEXT NOT NULL,
    part        TEXT NOT NULL,
    data        TEXT NOT NULL,
    PRIMARY KEY (account_id, month, part),
    FOREIGN KEY (account_id, month) REFERENCES closed_months (account_id, month) ON DELETE CASCADE
  );

  /* The answers of requests that made or sent something, for a day, so the same request sent again (its first answer was
     lost) is answered and never done twice (server/onceKey.ts). id: a hash of who asked, what for and the request's key;
     body: the answer, sealed (server/crypto.ts). */
  CREATE TABLE IF NOT EXISTS request_answers (
    id      TEXT PRIMARY KEY,
    status  INTEGER NOT NULL,
    body    TEXT NOT NULL,
    made_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS request_answers_at ON request_answers (made_at);

  /* How many times a store's saved values were changed (server/store/values.ts bumpRev): every answer carries it, so a
     page never puts an older answer over a newer one. */
  CREATE TABLE IF NOT EXISTS store_rev (
    account_id BIGINT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
    rev        BIGINT NOT NULL
  );

  /* ---------- shoppers' accounts across Bastah stores (owner, 16 Dec 2026): server/shopperSchema.ts ---------- */
${SHOPPER_SCHEMA}
`;
