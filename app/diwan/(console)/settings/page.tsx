"use client";

import { useEffect, useRef, useState } from "react";
import { DISCOUNT_FEATURES, LEGAL_PAGES, LIMITS, okLevels, okSupportEmail, wholeIn, okSupportNumber, PAY_METHODS, THEME_CHECKOUT_CHARGES, type Bi, type DiscountFeature, type PayMethod, type PlatformSettings, type SettingKey, type SupportContact } from "@/components/diwan/platformSettings";
import { replyWithin, supportLinks } from "@/components/platformPublic";
import { ARCHIVE_HOURS } from "@/components/orderArchive";
import { boardCopy } from "@/components/ordersContent";
import { RETURN_DAYS_MAX } from "@/components/returnRules";
import { latin } from "@/components/digits";
import { typedCount, typedMoney } from "@/components/records";
import Link from "next/link";
import { cleanPlans, FEATURE_NAMES, FIXED_FEATURES, GRACE_DAYS_MAX, PLAN_IDS, PLAN_NAMES, type FixedFeature, type PlanId, type PlanNumber, type PlansSetting } from "@/components/plans";
import { askConfirm, Dialog } from "@/components/diwan/dialogs";
import { MethodBadge, Select } from "@/components/diwan/shopBits";
import { arCount } from "@/components/arCount";
import { Badge, Btn, SaveBtn, card, field, Loaded, PageHead, send, useApi, useFmt, useT } from "@/components/diwan/ui";
import { useSaveState, type SaveState } from "@/components/StatefulButton";
import { SettingsSkeleton } from "@/components/diwan/skeletons";
import { ChangedMeanwhile } from "@/components/diwan/ChangedMeanwhile";
import { NotSaved, saveFail, type SaveFail } from "@/components/diwan/saveFail";
import { useLeaveCheck } from "@/components/leaveGuard";
import MediaTakedown from "@/components/diwan/MediaTakedown";

/* Platform settings (owners): the ways to pay, how merchants reach Bastah support, the policy templates (the text of every automated policy; locked: see LegalTemplates), the info pages editor's switches and the
   starter template (edited in the store designer). Each setting has its own form and its own Save, checked again by the
   server, and every save is written to the activity log with what it was before. Bastah Ship has its own page
   (/diwan/ship); the free themes and the search engine defaults are set in the code (components/platformDefaults.ts).
   The merchant pages and the stores read them (components/platformPublic.ts; the server re-checks prices and ways to pay),
   so a save here reaches them: open pages pick it up within a minute or when their tab comes back into view. */

type Entry<K extends SettingKey> = { value: PlatformSettings[K]; saved: boolean; updatedAt: string | null; by: string | null };
type Data = {
  settings: { [K in SettingKey]: Entry<K> };
  template: { updatedAt: string; by: string | null; version: string } | null;
  /* whether the signed-in staff member could unlock the legal pages: an owner, with a password of his own */
  legal: { owner: boolean; hasPassword: boolean };
};

export default function SettingsPage() {
  const t = useT();
  const s = useApi<Data>("/api/diwan/settings");
  return (
    <div>
      <PageHead title={t("Platform settings", "إعدادات المنصة")} sub={t("What every store on Bastah starts with and can choose from.", "ما تبدأ به كل المتاجر في بسطة وما تستطيع الاختيار منه.")} />
      <Loaded s={s} skeleton={<SettingsSkeleton />}>
        {(d) => (
          <div className="grid items-start gap-6 xl:grid-cols-2">
            {/* the ways to pay take the whole width: three cards side by side, each with room for its two notes */}
            <div className="xl:col-span-2">
              <Payments e={d.settings.payment_methods} />
            </div>
            <TemplateCard info={d.template} onChange={s.reload} />
            {/* how merchants reach support and how soon it answers, one above the other */}
            <div className="grid items-start gap-6">
              <Support e={d.settings.support_contact} />
              <ReplyTime e={d.settings.support_reply_hours} />
              {/* the merchants' order archive: on or off, and the time delivered orders leave the board by default */}
              <OrderArchive e={d.settings.order_archive} />
              <OrderReturnsCard e={d.settings.order_returns} />
              <InvoicePrinting e={d.settings.invoice_printing} />
              <InvoiceMarks e={d.settings.invoice_marks} />
              <InvoiceEmails e={d.settings.invoice_emails} />
              <NewOrderPopup e={d.settings.new_order_popup} />
              <EmailCheckout e={d.settings.email_checkout} />
              <ProductAlerts e={d.settings.product_alerts} />
              <StoreQr e={d.settings.store_qr} />
              <SetupAutoOpen e={d.settings.setup_auto_open} />
              <TwoStepPhone e={d.settings.two_step_phone} />
              <SmsDailyCap e={d.settings.sms_daily_cap} />
              <InstagramImport e={d.settings.instagram_import} />
              <CustomDomains e={d.settings.custom_domains} />
              <StoreEnglish e={d.settings.store_english} />
              <ProductColours e={d.settings.product_colours} />
              <MegaMenuSetting e={d.settings.mega_menu} />
              <BestSellingSetting e={d.settings.best_selling} />
              <InfoPagesEditor e={d.settings.info_pages} />
              <CampaignOpens e={d.settings.merchant_campaign_opens} />
              <HeardAboutCard e={d.settings.heard_about} />
            </div>
            {/* the delivered orders each Bastah Card needs, the same for every store */}
            <BastahCards e={d.settings.bastah_card} />
            {/* what the merchant's home page offers on top of its figures: his own goal colour, the change badges */}
            <HomeOptions e={d.settings.home_options} />
            {/* the emails a store's customer gets after each step of his order, and whether campaigns count opens and
                clicks: each its own switch, for every store (merchants see only what is on here) */}
            <OrderNotices e={d.settings.order_notices} />
            <CampaignTracking e={d.settings.campaign_tracking} />
            {/* how many campaigns a store can start in a day, and the days between two to the same customer */}
            {/* the three plans: their prices and limits, the free start and what happens after "paid until" */}
            <div id="plans" className="min-w-0 scroll-mt-24 xl:col-span-2">
              <PlansCard e={d.settings.plans} />
            </div>
            <CampaignLimitsCard e={d.settings.campaign_limits} />
            {/* the sales tax rates merchants registered for sales tax choose for their products, and the standard one */}
            <SalesTaxCard e={d.settings.sales_tax} />
            {/* the merchant Reports page's newer parts, each on or off for every store */}
            <ReportsSwitches e={d.settings.reports_features} />
            {/* the Discounts page's kinds and options, each on or off for every store */}
            <div className="xl:col-span-2">
              <DiscountSwitches e={d.settings.discount_features} />
            </div>
            <div className="xl:col-span-2">
              <LegalTemplates e={d.settings.store_legal_templates} legal={d.legal} />
            </div>
            {/* whether merchants can email reminders of abandoned carts, and the page's «remind all» button */}
            <CartReminders e={d.settings.cart_reminders} />
            {/* how many wrong discount codes a visitor can try before he is blocked for a while */}
            <CouponGuesses e={d.settings.coupon_guesses} />
            {/* one store file taken down for good (an ID card uploaded by mistake): components/diwan/MediaTakedown.tsx */}
            <MediaTakedown />
          </div>
        )}
      </Loaded>
    </div>
  );
}

/* ---------------- one setting's card ---------------- */

function useSaver<K extends SettingKey>(key: K, e: Entry<K>) {
  const t = useT();
  const [value, setValue] = useState<PlatformSettings[K]>(e.value);
  const [info, setInfo] = useState({ updatedAt: e.updatedAt, by: e.by });
  const [state, setState] = useState<"idle" | "busy" | "saved" | SaveFail | "all-off" | "changed">("idle");
  /* the saved value this card started from, sent with a save (`was`): the server refuses it when another was saved since */
  const was = useRef(e.value);
  const [newer, setNewer] = useState<{ value: PlatformSettings[K]; updatedAt: string | null; by: string | null } | null>(null);
  /* the last saved value put into the card, for its boxes (useBox): `after`: by a save made here */
  const [fill, setFill] = useState({ value: e.value, after: false });
  /* grows as a save starts: what is typed from then on is newer than what is being saved */
  const [saves, setSaves] = useState(0);
  const atSave = useRef(e.value);
  const shown = useRef(value);
  useEffect(() => {
    shown.current = value;
  }, [value]);
  /* saved, but something was typed while the save was running: it stays, and the card says it is not saved yet */
  const [unsaved, setUnsaved] = useState(false);
  /* the card's own boxes: whether each holds something typed */
  const boxes = useRef(new Set<() => boolean>());
  /* the card's Save shows the save reaching the server (StatefulButton.tsx); `state` keeps why it was not kept */
  const button = useSaveState();
  const put = (v: PlatformSettings[K], after: boolean) => {
    was.current = v;
    setNewer(null);
    setUnsaved(false);
    if (after && !same(shown.current, atSave.current)) setUnsaved(true);
    else setValue(v);
    setFill({ value: v, after });
  };
  /* leaving the page asks while the card holds something not saved */
  useLeaveCheck(() => !same(shown.current, was.current) || [...boxes.current].some((typed) => typed()), state === "busy");
  /* the page loaded the settings again: nothing changes unless this one did, and what is typed is never replaced */
  useEffect(() => {
    if (same(e.value, was.current)) return;
    if (!same(shown.current, was.current) || [...boxes.current].some((typed) => typed())) {
      setNewer({ value: e.value, updatedAt: e.updatedAt, by: e.by });
      return setState("changed");
    }
    put(e.value, false);
    setInfo({ updatedAt: e.updatedAt, by: e.by });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [e.value]);
  const load = () => {
    if (!newer) return;
    put(newer.value, false);
    setInfo({ updatedAt: newer.updatedAt, by: newer.by });
    setState("idle");
  };
  /* the server's answers to a save */
  const kept = (v: PlatformSettings[K]) => {
    put(v, true);
    setState("idle");
    setInfo({ updatedAt: new Date().toISOString(), by: null });
  };
  const refused = (d: { value: PlatformSettings[K]; updatedAt?: string | null; by?: string | null }) => {
    setNewer({ value: d.value, updatedAt: d.updatedAt ?? null, by: d.by ?? null });
    setState("changed");
  };
  const starts = () => {
    atSave.current = value;
    setSaves((n) => n + 1);
    setUnsaved(false);
  };
  const save = async (v: PlatformSettings[K] = value, confirm = false) => {
    setState("busy");
    button.start();
    /* sent again after a question: still the same save */
    if (!confirm) starts();
    const r = await send("/api/diwan/settings", "PUT", { key, value: v, was: was.current, ...(confirm ? { confirm: true } : {}) });
    /* asked about first, with how many stores: the ways to pay (a change leaving published stores with no way to pay) */
    if (r.status === 409 && r.data?.result === "confirm" && typeof r.data.stores === "number") {
      setState("idle");
      button.reset();
      const n = r.data.stores as number;
      const yes = await askConfirm({
        title: t("Leave stores with no way to pay?", "ترك متاجر بلا طريقة دفع؟"),
        body: t(
          `${n === 1 ? "1 published store" : `${n} published stores`} would have no way to pay left, so customers couldn't complete an order there. Their merchants will be told in their notifications.`,
          `سيبقى ${arCount(n, { one: "متجر منشور واحد", two: "متجران منشوران", few: "متاجر منشورة", many: "متجرًا منشورًا" })} بلا طريقة دفع، فلن يستطيع العملاء إتمام أي طلب. سيُبلَّغ التجار في إشعاراتهم.`,
        ),
        confirm: t("Save anyway", "احفظ على أي حال"),
        danger: true,
      });
      if (yes) return save(v, true);
      return;
    }
    if (r.ok) {
      kept(r.data.value);
      setState("saved");
      button.finish(true);
      setTimeout(() => setState((x) => (x === "saved" ? "idle" : x)), 2500);
    } else {
      if (r.status === 409 && r.data?.result === "changed") refused(r.data);
      else setState(r.status === 400 && r.data?.result === "all-off" ? "all-off" : saveFail(r));
      button.finish(false);
    }
  };
  return { value, setValue, save, state, button: button.state, info, load, was, fill, saves, starts, kept, refused, unsaved, setUnsaved, boxes };
}
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** A box (or boxes) of a card that keeps what is typed, even half written, until Save. It takes the saved value when the
    card does, but never over something typed while the save was running. */
function useBox<V, T>(s: { was: { current: V }; fill: { value: V; after: boolean }; saves: number; setUnsaved: (v: boolean) => void; boxes: { current: Set<() => boolean> } }, make: (v: V) => T) {
  const [box, setBox] = useState<T>(() => make(s.fill.value));
  const shown = useRef(box);
  useEffect(() => {
    shown.current = box;
  }, [box]);
  const atSave = useRef(box);
  useEffect(() => {
    atSave.current = shown.current;
  }, [s.saves]);
  const filled = useRef(s.fill);
  useEffect(() => {
    if (filled.current === s.fill) return;
    filled.current = s.fill;
    if (s.fill.after && !same(shown.current, atSave.current)) return s.setUnsaved(true);
    setBox(make(s.fill.value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.fill]);
  useEffect(() => {
    const all = s.boxes.current;
    const typed = () => !same(shown.current, make(s.was.current));
    all.add(typed);
    return () => void all.delete(typed);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return [box, setBox] as const;
}

function Section({ title, sub, info, state, button, unsaved, onSave, onLoad, children }: {
  title: string; sub?: string; info: { updatedAt: string | null; by: string | null }; state: string; button: SaveState; unsaved: boolean; onSave: () => void; onLoad: () => void; children: React.ReactNode;
}) {
  const t = useT();
  const f = useFmt();
  return (
    <section className={card}>
      <h2 className="text-base font-bold">{title}</h2>
      {sub && <p className="mt-0.5 text-sm text-muted">{sub}</p>}
      <div className="mt-4 space-y-3">{children}</div>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <SaveBtn onClick={onSave} state={button}>{t("Save", "حفظ")}</SaveBtn>
        <NotSaved state={state} />
        {unsaved && <span role="status" className="text-sm font-semibold text-amber-800">{t("What you typed during the save isn't saved yet.", "ما كتبته أثناء الحفظ لم يُحفظ بعد.")}</span>}
        {state === "changed" && <ChangedMeanwhile onLoad={onLoad} />}
        {state === "all-off" && <span role="alert" className="text-sm text-red-600">{t("Not saved: keep at least one way to pay on.", "لم يُحفظ: أبقِ طريقة دفع واحدة على الأقل مفعّلة.")}</span>}
        <span className="ms-auto text-xs text-muted">
          {info.updatedAt ? t(`Changed ${f.dateTime(info.updatedAt)}${info.by ? ` by ${info.by}` : ""}`, `عُدّل ${f.dateTime(info.updatedAt)}${info.by ? ` بواسطة ${info.by}` : ""}`) : t("Never changed: the starting value", "لم يُعدّل: القيمة الأولى")}
        </span>
      </div>
    </section>
  );
}


/* ---------------- the settings ---------------- */

/* what a note could say, in each language */
const NOTE_EXAMPLES: Partial<Record<PayMethod, Bi>> = {
  cliq: { en: "e.g. CliQ alias: bastah", ar: "مثال: اسم كليك: bastah" },
  cod: { en: "e.g. Cash or card to the courier", ar: "مثال: نقدًا أو بالبطاقة للمندوب" },
};

const PAY_NAMES = { cod: ["Cash on delivery", "الدفع عند الاستلام"], cliq: ["CliQ", "كليك"], card: ["Card", "البطاقة"] } as const;

/* How each way to pay is shown: its logo (cash has none, so a drawn note), and where Bastah offers it. A store's checkout
   (components/storefront/Cart.tsx) offers cash, CliQ and card; buying a theme (components/ThemeStore.tsx) offers card
   and CliQ. */
const PAY_LOOK: Record<PayMethod, { store: boolean; themes: boolean }> = {
  cod: { store: true, themes: false },
  cliq: { store: true, themes: true },
  card: { store: true, themes: true },
};

/* a number still loading: the console's pulsing bar, not "…" */
function NumBar() {
  const t = useT();
  return (
    <span role="status" className="inline-flex h-5 items-center">
      <span aria-hidden className="inline-block h-3.5 w-32 animate-pulse rounded-full bg-fg/10 motion-reduce:animate-none" />
      <span className="sr-only">{t("Loading…", "جارٍ التحميل…")}</span>
    </span>
  );
}

type PayUse = { orders: number; ordersTotal: number; testOrders?: number; stores: number; themes: number; themesTotal: number; buyers: number };
const PERIODS = [["30", "Last 30 days", "آخر 30 يومًا"], ["90", "Last 90 days", "آخر 90 يومًا"], ["365", "Last year", "آخر سنة"], ["all", "All time", "كل الوقت"]] as const;

function Payments({ e }: { e: Entry<"payment_methods"> }) {
  const t = useT();
  const f = useFmt();
  const s = useSaver("payment_methods", e);
  /* how much each way to pay was used (app/api/diwan/payment-methods): orders in the stores and themes bought */
  const [days, setDays] = useState<(typeof PERIODS)[number][0]>("30");
  const stats = useApi<{ use: Record<PayMethod, PayUse> }>(`/api/diwan/payment-methods?days=${days}`);
  const jod = (n: number) => f.jod(n);
  const set = (m: PayMethod, part: Partial<{ on: boolean; note: Bi }>) => s.setValue({ ...s.value, [m]: { ...s.value[m], ...part } });
  /* a checkout with every way to pay switched off takes no orders: said before saving, not discovered by a merchant */
  const storeOff = PAY_METHODS.every((m) => !PAY_LOOK[m].store || !s.value[m].on);
  const themesOff = PAY_METHODS.every((m) => !PAY_LOOK[m].themes || !s.value[m].on);
  return (
    <Section title={t("Payment methods", "طرق الدفع")} sub={t("Switch a way to pay on or off; the checkouts offer only the ones on, with the note you write under each.", "شغّل طريقة دفع أو أوقفها؛ صفحات الدفع تعرض المفعّلة فقط، مع الملاحظة التي تكتبها لكل منها.")} info={s.info} state={s.state} button={s.button} unsaved={s.unsaved} onLoad={s.load} onSave={() => s.save()}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold">{t("Use and money processed", "الاستخدام والمبالغ المدفوعة")}</p>
        <select aria-label={t("Period", "الفترة")} className={`${field} !h-9 w-auto`} value={days} onChange={(x) => setDays(x.target.value as typeof days)}>
          {PERIODS.map(([v, en, ar]) => <option key={v} value={v}>{t(en, ar)}</option>)}
        </select>
      </div>
      {stats.error && (
        <p role="alert" className="flex flex-wrap items-center gap-2 text-sm text-red-600">
          {t("The numbers couldn't be loaded.", "تعذّر تحميل الأرقام.")}
          <button type="button" onClick={stats.reload} className="font-semibold underline">{t("Try again", "حاول مجددًا")}</button>
        </p>
      )}
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {PAY_METHODS.map((m) => {
          const on = s.value[m].on;
          /* the numbers only for the period shown: none while the new period loads */
          const u = stats.loading ? undefined : stats.data?.use[m];
          const look = PAY_LOOK[m];
          const name = t(PAY_NAMES[m][0], PAY_NAMES[m][1]);
          return (
            <div key={m} className={`rounded-2xl p-4 ring-1 transition ${on ? "bg-card ring-primary/40" : "bg-soft/60 ring-fg/10"}`}>
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className={on ? undefined : "opacity-50 grayscale"}><MethodBadge method={m} size={26} className="text-base" /></p>
                  <p className={`text-xs font-semibold ${on ? "text-success" : "text-muted"}`}>{on ? t("On", "مفعّلة") : t("Off", "متوقفة")}</p>
                </div>
                {/* a switch, read by screen readers as one */}
                <button
                  type="button"
                  role="switch"
                  aria-checked={on}
                  aria-label={name}
                  onClick={() => set(m, { on: !on })}
                  className={`relative h-6 w-11 shrink-0 rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${on ? "bg-ink" : "bg-fg/20"}`}
                >
                  <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "start-[1.375rem]" : "start-0.5"}`} />
                </button>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {look.store && <Badge tone={on ? "green" : "grey"}>{t("Store checkout", "الدفع في المتاجر")}</Badge>}
                {look.themes && <Badge tone={on ? "green" : "grey"}>{t("Buying themes", "شراء الثيمات")}</Badge>}
              </div>
              {/* the numbers for this way to pay, in the chosen period */}
              <dl className="mt-3 grid gap-2 rounded-xl bg-soft/70 p-3 text-sm">
                {look.store && (
                  <div>
                    <dt className="text-xs text-muted">{t("Orders in stores", "طلبات المتاجر")}</dt>
                    <dd className="font-bold tabular-nums">
                      {/* card and CliQ orders count once the merchant marked their payment received; the others are test orders, counted apart */}
                      {stats.loading ? <NumBar /> : u ? <>{jod(u.ordersTotal)} {!!u.testOrders && <span className="font-normal text-amber-700">{t(`(+ ${f.count(u.testOrders, ["test order", "test orders"], { one: "طلب تجريبي واحد", two: "طلبان تجريبيان", few: "طلبات تجريبية", many: "طلبًا تجريبيًا" })}, nothing charged)`, `(+ ${f.count(u.testOrders, ["test order", "test orders"], { one: "طلب تجريبي واحد", two: "طلبان تجريبيان", few: "طلبات تجريبية", many: "طلبًا تجريبيًا" })}، لم يُخصم أي مبلغ)`)}</span>} <span className="font-normal text-muted">· {f.count(u.orders, ["order", "orders"], { one: "طلب واحد", two: "طلبان", few: "طلبات", many: "طلبًا" })} · {f.count(u.stores, ["store", "stores"], { one: "متجر واحد", two: "متجران", few: "متاجر", many: "متجرًا" })}</span></> : "-"}
                    </dd>
                  </div>
                )}
                {look.themes && (
                  <div>
                    <dt className="text-xs text-muted">{t("Themes bought", "ثيمات مشتراة")}</dt>
                    <dd className="font-bold tabular-nums">
                      {/* the theme checkout takes no money yet (THEME_CHECKOUT_CHARGES): its total is the listed prices, not money received */}
                      {stats.loading ? <NumBar /> : u ? <>{jod(u.themesTotal)} {!THEME_CHECKOUT_CHARGES && <span className="font-normal text-amber-700">{t("(listed prices, nothing charged)", "(بالسعر المعروض، لم يُخصم أي مبلغ)")}</span>} <span className="font-normal text-muted">· {f.count(u.themes, ["purchase", "purchases"], { one: "عملية شراء واحدة", two: "عمليتا شراء", few: "عمليات شراء", many: "عملية شراء" })} · {f.count(u.buyers, ["store", "stores"], { one: "متجر واحد", two: "متجران", few: "متاجر", many: "متجرًا" })}</span></> : "-"}
                    </dd>
                  </div>
                )}
              </dl>
              {/* the note in both languages: a checkout in Arabic shows the Arabic one, and the other one when it is empty */}
              <p className="mt-3 text-xs font-semibold text-muted">{t("Note shown under it (optional)", "ملاحظة تظهر تحتها (اختيارية)")}</p>
              <div className="mt-1 grid gap-2">
                {(["en", "ar"] as const).map((l) => (
                  <div key={l}>
                    <label htmlFor={`pay-note-${m}-${l}`} className="mb-1 block text-xs text-muted">{l === "en" ? t("English", "بالإنجليزية") : t("Arabic", "بالعربية")}</label>
                    <input
                      id={`pay-note-${m}-${l}`}
                      dir={l === "en" ? "ltr" : "rtl"}
                      className={field}
                      maxLength={LIMITS.note}
                      disabled={!on}
                      placeholder={NOTE_EXAMPLES[m]?.[l] ?? ""}
                      value={s.value[m].note[l]}
                      onChange={(x) => set(m, { note: { ...s.value[m].note, [l]: x.target.value } })}
                    />
                  </div>
                ))}
              </div>
              {/* one box written and the other empty (a note saved before notes had two languages comes in this way):
                  customers of the other language read it as it is */}
              {!s.value[m].note.en.trim() !== !s.value[m].note.ar.trim() && (
                <p className="mt-1.5 text-xs text-amber-700">
                  {t("Only one language saved so far: customers of the other language see this text as it is.", "حُفظت لغة واحدة فقط حتى الآن: يرى عملاء اللغة الأخرى هذا النص كما هو.")}
                </p>
              )}
            </div>
          );
        })}
      </div>
      {/* all three off is refused by the server (and by Save): said before saving */}
      {(storeOff || themesOff) && (
        <p role="alert" className="rounded-xl bg-amber-500/10 px-3 py-2 text-sm text-amber-800 ring-1 ring-amber-500/30">
          {storeOff && themesOff
            ? t("Every way to pay is off: stores can't take orders and nobody can buy a theme.", "كل طرق الدفع متوقفة: لن تستقبل المتاجر طلبات ولن يستطيع أحد شراء ثيم.")
            : storeOff
              ? t("No way to pay is on for store checkouts: stores can't take orders.", "لا توجد طريقة دفع مفعّلة للدفع في المتاجر: لن تستقبل المتاجر طلبات.")
              : t("No way to pay is on for buying themes: nobody can buy a theme.", "لا توجد طريقة دفع مفعّلة لشراء الثيمات: لن يستطيع أحد شراء ثيم.")}
        </p>
      )}
    </Section>
  );
}

/* Bastah support's phone, WhatsApp and email: the one copy the suspended-store page and the website's contact lines show
   (they read it from /api/platform/settings on each visit). An empty field hides that way everywhere; the preview below
   is what a suspended merchant sees with what is typed now. */
function Support({ e }: { e: Entry<"support_contact"> }) {
  const t = useT();
  const s = useSaver("support_contact", e);
  const set = (part: Partial<SupportContact>) => s.setValue({ ...s.value, ...part });
  const bad = { phone: !okSupportNumber(s.value.phone), whatsapp: !okSupportNumber(s.value.whatsapp), email: !okSupportEmail(s.value.email) };
  /* only what would pass the server's check is previewed */
  const v = s.value;
  const shown = supportLinks({ support_contact: { phone: bad.phone ? "" : v.phone, whatsapp: bad.whatsapp ? "" : v.whatsapp, email: bad.email ? "" : v.email.trim() } });
  const fields = [
    ["phone", t("Phone", "الهاتف"), "+962 6 500 0000", t("8 to 15 digits; spaces and + are fine.", "من 8 إلى 15 رقمًا؛ يمكن استخدام المسافات و+.")],
    ["whatsapp", t("WhatsApp", "واتساب"), "+962 79 000 0000", t("8 to 15 digits; spaces and + are fine.", "من 8 إلى 15 رقمًا؛ يمكن استخدام المسافات و+.")],
    ["email", t("Email", "البريد الإلكتروني"), "support@example.com", t("That is not an email address.", "هذا ليس عنوان بريد إلكتروني.")],
  ] as const;
  const chip = "inline-flex h-9 items-center rounded-lg px-3 text-xs font-semibold";
  return (
    <Section
      title={t("Support contact", "التواصل مع الدعم")}
      sub={t("How merchants reach Bastah's team: on the suspended-store page and in the website's contact lines. Leave one empty to hide it.", "كيف يصل التجار إلى فريق بسطة: في صفحة المتجر الموقوف وفي بيانات التواصل على الموقع. اترك أيًّا منها فارغًا لإخفائه.")}
      info={s.info}
      state={s.state}
      button={s.button} unsaved={s.unsaved} onLoad={s.load}
      onSave={() => s.save()}
    >
      {fields.map(([k, label, example, problem]) => (
        <div key={k}>
          <label htmlFor={`support-${k}`} className="mb-1 block text-xs font-semibold text-muted">{label}</label>
          <input
            id={`support-${k}`}
            dir="ltr"
            type={k === "email" ? "email" : "tel"}
            inputMode={k === "email" ? "email" : "tel"}
            className={field}
            maxLength={k === "email" ? LIMITS.supportEmail : LIMITS.supportNumber}
            placeholder={example}
            value={s.value[k]}
            aria-invalid={bad[k]}
            aria-describedby={bad[k] ? `support-${k}-bad` : undefined}
            onChange={(x) => set({ [k]: x.target.value })}
          />
          {bad[k] && <p id={`support-${k}-bad`} className="mt-1 text-xs text-red-600">{problem}</p>}
        </div>
      ))}
      {/* what the suspended-store page shows with these values */}
      <div className="rounded-xl bg-soft/70 p-3">
        <p className="text-xs font-semibold text-muted">{t("A suspended merchant sees", "يرى التاجر الموقوف متجره")}</p>
        {shown.tel || shown.whatsapp || shown.mailto ? (
          <div className="mt-2 flex flex-wrap gap-2">
            {shown.tel && <span className={`${chip} bg-ink text-onink`}>{t("Call", "اتصال")}&nbsp;<span dir="ltr">{shown.phone}</span></span>}
            {/* WhatsApp's own green #25D366 (a third-party colour, owner 16 Dec 2026) with Dark words: 8.5:1, where white would be 2:1 */}
            {shown.whatsapp && <span className={`${chip} bg-[#25D366] text-fg`}>{t("WhatsApp", "واتساب")}</span>}
            {shown.mailto && <span className={`${chip} ring-1 ring-fg/15`} dir="ltr">{shown.email}</span>}
          </div>
        ) : (
          <p className="mt-1 text-sm">{t("No way to reach support: only “To sort this out, contact Bastah's support team.”", "لا توجد طريقة للتواصل مع الدعم: تظهر فقط عبارة «لحلّ الأمر تواصل مع فريق دعم بسطة.»")}</p>
        )}
      </div>
    </Section>
  );
}

/* How soon Bastah's support usually answers a ticket, in hours: the merchant Support page says "We usually reply within N
   hours." (components/platformPublic.ts replyWithin, previewed here with the same words). The server refuses anything
   but a whole number from 1 to 168. */
function ReplyTime({ e }: { e: Entry<"support_reply_hours"> }) {
  const t = useT();
  const s = useSaver("support_reply_hours", e);
  /* the box keeps what is typed (even half written); the saved value changes only on Save */
  const [text, setText] = useBox(s, String);
  const typed = latin(text).trim();
  const n = /^\d{1,3}$/.test(typed) ? Number(typed) : NaN;
  const ok = Number.isInteger(n) && n >= LIMITS.replyHoursMin && n <= LIMITS.replyHoursMax;
  return (
    <Section
      title={t("Support reply time", "مدة الرد على الدعم")}
      sub={t("How soon Bastah's team usually answers a ticket. Merchants see it at the top of their Support page.", "المدة التي يرد خلالها فريق بسطة عادةً على التذكرة. يراها التاجر أعلى صفحة الدعم.")}
      info={s.info}
      state={s.state}
      button={s.button} unsaved={s.unsaved} onLoad={s.load}
      /* a value that fails the rules is still sent (NaN goes as null), so the server refuses it and the card says so */
      onSave={() => void s.save(ok ? n : NaN)}
    >
      <div>
        <label htmlFor="support-reply-hours" className="mb-1 block text-xs font-semibold text-muted">{t("Hours", "الساعات")}</label>
        <input
          id="support-reply-hours"
          dir="ltr"
          type="text"
          inputMode="numeric"
          maxLength={3}
          className={`${field} w-32`}
          value={text}
          aria-invalid={!ok}
          aria-describedby={ok ? undefined : "support-reply-hours-bad"}
          onChange={(x) => setText(x.target.value)}
        />
        {!ok && <p id="support-reply-hours-bad" className="mt-1 text-xs text-red-600">{t("A whole number of hours from 1 to 168 (one week).", "عدد ساعات صحيح من 1 إلى 168 (أسبوع).")}</p>}
      </div>
      <div className="rounded-xl bg-soft/70 p-3">
        <p className="text-xs font-semibold text-muted">{t("Merchants see", "يرى التاجر")}</p>
        <p className="mt-1 text-sm" dir="ltr">{replyWithin(ok ? n : s.value, "en")}</p>
        <p className="mt-0.5 text-sm" dir="rtl">{replyWithin(ok ? n : s.value, "ar")}</p>
      </div>
    </Section>
  );
}

/* Automatic reminders of abandoned carts (Marketing > Automatic reminders; owner, 16 Dec 2026: automatic only, no button
   that sends to all): whether any store's reminders go out, and the limits every store's keep. The numbers are samples,
   not decided. The sweep that sends them reads these each time (server/storeCarts.ts); the merchant's page offers only
   the steps they allow. */
function CartReminders({ e }: { e: Entry<"cart_reminders"> }) {
  const t = useT();
  const s = useSaver("cart_reminders", e);
  const v = s.value;
  const name = t("Automatic cart reminders", "التذكيرات التلقائية للسلات");
  /* the boxes keep what is typed; the saved values change only on Save */
  type K = "max" | "gapHours" | "storeDay" | "addressDay";
  const [typed, setTyped] = useBox(s, (x): Record<K, string> => ({ max: String(x.max), gapHours: String(x.gapHours), storeDay: String(x.storeDay), addressDay: String(x.addressDay) }));
  const range: Record<K, [number, number]> = { max: [1, LIMITS.cartRemindMax], gapHours: [LIMITS.cartGapHoursMin, LIMITS.cartGapHoursMax], storeDay: [1, LIMITS.cartStoreDayMax], addressDay: [1, LIMITS.cartAddressDayMax] };
  const num = (k: K) => wholeIn(typed[k], range[k][0], range[k][1]);
  const rows: { k: K; label: string }[] = [
    { k: "max", label: t("Most reminders a cart gets", "أكثر عدد من التذكيرات تحصل عليه السلة") },
    { k: "gapHours", label: t("Least hours between two reminders of a cart", "أقل عدد ساعات بين تذكيرين للسلة نفسها") },
    { k: "storeDay", label: t("Most reminders a store sends in 24 hours", "أكثر عدد من التذكيرات يرسله المتجر في 24 ساعة") },
    { k: "addressDay", label: t("Most reminders one email address gets in 24 hours, from all stores", "أكثر عدد من التذكيرات يصل بريدًا واحدًا في 24 ساعة، من كل المتاجر") },
  ];
  return (
    <Section
      title={name}
      sub={t(
        "Each store turns its own automatic reminders on and picks when they go and what they say (Marketing > Automatic reminders). Off: no reminder goes out from any store, and the merchant's page says they are off.",
        "يشغّل كل متجر تذكيراته التلقائية بنفسه ويختار موعدها ومحتواها (التسويق > التذكيرات التلقائية). عند الإيقاف لا يُرسل أي تذكير من أي متجر، وتقول صفحة التاجر إنها متوقفة.",
      )}
      info={s.info}
      state={s.state}
      button={s.button} unsaved={s.unsaved} onLoad={s.load}
      /* a number that fails the rules is still sent (NaN goes as null), so the server refuses it and the card says so */
      onSave={() => void s.save({ on: v.on, max: num("max") ?? NaN, gapHours: num("gapHours") ?? NaN, storeDay: num("storeDay") ?? NaN, addressDay: num("addressDay") ?? NaN })}
    >
      <div className="flex items-center gap-3">
        <p className="flex-1 text-sm font-semibold">{v.on ? t("On", "مفعّل") : t("Off", "متوقف")}</p>
        {/* PARITY: use <GlassSwitch> (the same switch as the cards around it, until the shared one lands) */}
        <button
          type="button"
          role="switch"
          aria-checked={v.on}
          aria-label={name}
          onClick={() => s.setValue({ ...v, on: !v.on })}
          className={`relative h-6 w-11 shrink-0 rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${v.on ? "bg-ink" : "bg-fg/20"}`}
        >
          <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${v.on ? "start-[1.375rem]" : "start-0.5"}`} />
        </button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {rows.map((r) => {
          const bad = num(r.k) === null;
          return (
            <div key={r.k}>
              <label htmlFor={`cart-rem-${r.k}`} className="mb-1 block text-xs font-semibold text-muted">{r.label}</label>
              <input
                id={`cart-rem-${r.k}`}
                dir="ltr"
                type="text"
                inputMode="numeric"
                maxLength={6}
                className={`${field} w-32`}
                value={typed[r.k]}
                aria-invalid={bad}
                aria-describedby={bad ? `cart-rem-${r.k}-bad` : undefined}
                onChange={(x) => setTyped((o) => ({ ...o, [r.k]: latin(x.target.value) }))}
              />
              {bad && <p id={`cart-rem-${r.k}-bad`} className="mt-1 text-xs text-red-600">{t(`A whole number from ${range[r.k][0]} to ${range[r.k][1].toLocaleString("en")}.`, `عدد صحيح من ${range[r.k][0]} إلى ${range[r.k][1].toLocaleString("en")}.`)}</p>}
            </div>
          );
        })}
      </div>
      <p className="text-xs text-muted">{t("Sample values, not decided yet.", "قيم مبدئية، لم تُحسم بعد.")}</p>
    </Section>
  );
}

/* The plans (owner, 22 Dec 2026; components/plans.ts): each one's price and limits, the first plan with each feature, the
   free start (how many orders are free, the days to choose a plan after them, and which plan's features it has) and what
   happens when "paid until" passes. A 0 takes campaigns or reminders out of that plan. The only place they are changed:
   Diwan's Plans page (the stores by plan) links here. */
const PLAN_ROWS: { k: PlanNumber; en: string; ar: string }[] = [
  { k: "price", en: "Price a month (JOD)", ar: "السعر في الشهر (د.أ)" },
  { k: "products", en: "Products", ar: "المنتجات" },
  { k: "pictureMb", en: "Room for pictures (MB)", ar: "مساحة الصور (MB)" },
  { k: "campaignEmails", en: "Campaign emails a month (0: none)", ar: "رسائل الحملات في الشهر (0: بدون)" },
  { k: "cartReminders", en: "Reminders for each cart, 0 to 3", ar: "التذكيرات لكل سلة، من 0 إلى 3" },
  { k: "reportMonths", en: "Months of reports (0: all)", ar: "أشهر التقارير (0: كلها)" },
];
type PlansTyped = { plans: Record<PlanId, Record<PlanNumber, string>>; features: Record<FixedFeature, PlanId>; freeOrders: string; chooseDays: string; fallback: PlanId; overdue: PlansSetting["overdue"]; warnDays: string; graceDays: string };
const typedPlans = (v: PlansSetting): PlansTyped => ({
  plans: Object.fromEntries(PLAN_IDS.map((p) => [p, Object.fromEntries(PLAN_ROWS.map((r) => [r.k, String(v.plans[p][r.k])]))])) as PlansTyped["plans"],
  features: v.features,
  freeOrders: String(v.freeOrders),
  chooseDays: String(v.chooseDays),
  fallback: v.fallback,
  overdue: v.overdue,
  warnDays: String(v.warnDays),
  graceDays: String(v.graceDays),
});
/* an empty box is not a 0 */
const numberIn = (s: string) => (/^\d+(\.\d+)?$/.test(s.trim()) ? Number(s.trim()) : NaN);
const graceOk = (s: string) => Number.isInteger(numberIn(s)) && numberIn(s) <= GRACE_DAYS_MAX;

function PlansCard({ e }: { e: Entry<"plans"> }) {
  const t = useT();
  const s = useSaver("plans", e);
  /* the Plans page's link (#plans): the card is drawn after the settings load, too late for the browser's own jump */
  useEffect(() => {
    if (window.location.hash === "#plans") document.getElementById("plans")?.scrollIntoView();
  }, []);
  /* the boxes keep what is typed; the saved value changes only on Save */
  const [v, setV] = useBox(s, typedPlans);
  const next = {
    plans: Object.fromEntries(PLAN_IDS.map((p) => [p, Object.fromEntries(PLAN_ROWS.map((r) => [r.k, numberIn(v.plans[p][r.k])]))])) as PlansSetting["plans"],
    features: v.features,
    freeOrders: numberIn(v.freeOrders),
    chooseDays: numberIn(v.chooseDays),
    fallback: v.fallback,
    overdue: v.overdue,
    warnDays: numberIn(v.warnDays),
    /* its box shows only while the store pauses: hidden, a number typed wrong in it never refuses the save */
    graceDays: v.overdue !== "pause" && !graceOk(v.graceDays) ? s.fill.value.graceDays : numberIn(v.graceDays),
  };
  const bad = cleanPlans(next) === null;
  const name = (p: PlanId) => t(PLAN_NAMES[p].en, PLAN_NAMES[p].ar);
  return (
    <Section
      title={t("Plans", "الباقات")}
      sub={t(
        "Each plan's price and limits. They count at once for every store. Going over a limit never deletes anything: it only stops adding more. Change the pricing page's text too when a price changes.",
        "سعر كل باقة وحدودها. تسري فورًا على كل المتاجر. تجاوز الحد لا يحذف شيئًا أبدًا: يمنع إضافة المزيد فقط. غيّر نص صفحة الأسعار أيضًا إن تغيّر سعر.",
      )}
      info={s.info}
      state={s.state}
      button={s.button} unsaved={s.unsaved} onLoad={s.load}
      /* a number that fails the rules is still sent, so the server refuses it and the card says so */
      onSave={() => void s.save(next)}
    >
      <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] text-sm">
          <thead>
            <tr>
              <th className="py-1.5" />
              {PLAN_IDS.map((p) => (
                <th key={p} className="px-1.5 py-1.5 text-start text-xs font-semibold text-muted">{name(p)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {PLAN_ROWS.map((r) => (
              <tr key={r.k}>
                <th scope="row" className="py-1.5 pe-2 text-start text-xs font-semibold text-muted">{t(r.en, r.ar)}</th>
                {PLAN_IDS.map((p) => (
                  <td key={p} className="px-1.5 py-1.5">
                    <input
                      dir="ltr"
                      type="text"
                      inputMode={r.k === "price" ? "decimal" : "numeric"}
                      className={`${field} w-full`}
                      aria-label={`${name(p)}: ${t(r.en, r.ar)}`}
                      value={v.plans[p][r.k]}
                      onChange={(x) => setV((o) => ({ ...o, plans: { ...o.plans, [p]: { ...o.plans[p], [r.k]: r.k === "price" ? typedMoney(x.target.value) : typedCount(x.target.value).slice(0, 9) } } }))}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div>
        <p className="mb-2 text-xs font-semibold text-muted">{t("Each feature starts from", "كل ميزة تبدأ من")}</p>
        <div className="grid gap-x-4 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
          {FIXED_FEATURES.map((x) => (
            <label key={x} className="flex items-center justify-between gap-3 text-sm">
              <span className="min-w-0">{t(FEATURE_NAMES[x].en, FEATURE_NAMES[x].ar)}</span>
              <Select
                label={t(FEATURE_NAMES[x].en, FEATURE_NAMES[x].ar)}
                value={v.features[x]}
                onChange={(p) => setV((o) => ({ ...o, features: { ...o.features, [x]: p as PlanId } }))}
                options={PLAN_IDS.map((p) => ({ value: p, label: name(p) }))}
              />
            </label>
          ))}
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-muted">{t("Free orders for a new store", "الطلبات المجانية للمتجر الجديد")}</span>
          <input dir="ltr" type="text" inputMode="numeric" maxLength={4} className={`${field} w-full`} value={v.freeOrders} onChange={(x) => setV((o) => ({ ...o, freeOrders: latin(x.target.value) }))} />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-muted">{t("Days to choose a plan after them", "أيام اختيار باقة بعدها")}</span>
          <input dir="ltr" type="text" inputMode="numeric" maxLength={3} className={`${field} w-full`} value={v.chooseDays} onChange={(x) => setV((o) => ({ ...o, chooseDays: latin(x.target.value) }))} />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-muted">{t("A store with no plan has the features of", "المتجر بلا باقة له مزايا")}</span>
          <Select label={t("A store with no plan has the features of", "المتجر بلا باقة له مزايا")} className="w-full" value={v.fallback} onChange={(x) => setV((o) => ({ ...o, fallback: x as PlanId }))} options={PLAN_IDS.map((p) => ({ value: p, label: name(p) }))} />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-muted">{t("When “paid until” has passed", "عند انتهاء المدة المدفوعة")}</span>
          <Select
            label={t("When “paid until” has passed", "عند انتهاء المدة المدفوعة")}
            className="w-full"
            value={v.overdue}
            onChange={(x) => setV((o) => ({ ...o, overdue: x as PlansSetting["overdue"] }))}
            options={[
              { value: "pause", label: t("Pause new orders after some days", "إيقاف الطلبات الجديدة بعد أيام") },
              { value: "notice", label: t("Lock nothing, only a notice", "لا يُقفل شيء، تنبيه فقط") },
              { value: "basic", label: t("Basic's limits until he pays", "حدود الأساسية حتى يدفع") },
            ]}
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-muted">{t("Days of daily reminders before the plan ends", "أيام التذكير اليومي قبل انتهاء الباقة")}</span>
          <input dir="ltr" type="text" inputMode="numeric" maxLength={2} className={`${field} w-full`} value={v.warnDays} onChange={(x) => setV((o) => ({ ...o, warnDays: latin(x.target.value) }))} />
        </label>
        {v.overdue === "pause" && (
        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-muted">{t("Days the store keeps selling after it ends", "أيام يبيع فيها المتجر بعد انتهائها")}</span>
          <input dir="ltr" type="text" inputMode="numeric" maxLength={2} className={`${field} w-full`} value={v.graceDays} onChange={(x) => setV((o) => ({ ...o, graceDays: latin(x.target.value) }))} />
        </label>
        )}
      </div>
      {bad && (
        <p className="text-xs text-red-600">
          {t("Check the numbers: whole ones (a price can have fils), and no plan with less than the one before it.", "تحقّق من الأرقام: أعداد صحيحة (السعر يقبل الفلسات)، ولا باقة أقل من التي قبلها.")}
        </p>
      )}
      <p className="text-xs text-muted">
        {t("When those days end with no plan, new customer orders pause until you give the store one.", "عند انتهاء هذه الأيام بلا باقة، تتوقف طلبات العملاء الجديدة مؤقتًا حتى تعطي المتجر باقة.")}{" "}
        <Link href="/diwan/plans" className="font-semibold text-primary hover:underline">{t("See the stores by plan", "عرض المتاجر حسب الباقة")}</Link>
      </p>
    </Section>
  );
}

/* How often a store may send campaigns (server/campaigns.ts): one campaign in this many days. 3 is the owner's number
   (22 Dec 2026). */
function CampaignLimitsCard({ e }: { e: Entry<"campaign_limits"> }) {
  const t = useT();
  const s = useSaver("campaign_limits", e);
  /* the box keeps what is typed; the saved value changes only on Save */
  const [typed, setTyped] = useBox(s, (x) => String(x.gapDays));
  const days = wholeIn(typed, 1, LIMITS.campaignGapDaysMax);
  return (
    <Section
      title={t("Store campaigns: how often", "حملات المتاجر: كم مرة")}
      sub={t(
        "Stops stores spamming their customers: a store can start one campaign, then the next only after the days set here. The merchant sees when.",
        "يمنع المتاجر من إغراق عملائها بالرسائل: يبدأ المتجر حملة واحدة، ثم التالية بعد عدد الأيام المحدد هنا فقط. ويرى التاجر موعدها.",
      )}
      info={s.info}
      state={s.state}
      button={s.button} unsaved={s.unsaved} onLoad={s.load}
      /* a number that fails the rules is still sent (NaN goes as null), so the server refuses it and the card says so */
      onSave={() => void s.save({ gapDays: days ?? NaN })}
    >
      <div>
        <label htmlFor="campaign-limit-days" className="mb-1 block text-xs font-semibold text-muted">{t("Days between two campaigns of the same store", "عدد الأيام بين حملتين للمتجر نفسه")}</label>
        <input
          id="campaign-limit-days"
          dir="ltr"
          type="text"
          inputMode="numeric"
          maxLength={3}
          className={`${field} w-32`}
          value={typed}
          aria-invalid={days === null}
          aria-describedby={days === null ? "campaign-limit-days-bad" : undefined}
          onChange={(x) => setTyped(latin(x.target.value))}
        />
        {days === null && <p id="campaign-limit-days-bad" className="mt-1 text-xs text-red-600">{t(`A whole number from 1 to ${LIMITS.campaignGapDaysMax}.`, `عدد صحيح من 1 إلى ${LIMITS.campaignGapDaysMax}.`)}</p>}
      </div>
      <p className="text-xs text-muted">{t("3 days is the owner's number.", "3 أيام رقم المالك.")}</p>
    </Section>
  );
}

/* Sales tax (VAT) rates (owner, 19 Dec 2026; components/reportFacts.ts): the rates a merchant registered for sales tax
   can choose for a product, and the standard one a product has while he chose none. Each order line keeps its rate when
   it is sold, so a change here reaches only lines sold after it. Sample values: the owner confirms them with an
   accountant. */
function SalesTaxCard({ e }: { e: Entry<"sales_tax"> }) {
  const t = useT();
  const s = useSaver("sales_tax", e);
  /* rates are typed as percents ("16, 8, 0"), kept in hundredths of a percent */
  const pct = (bp: number) => String(bp / 100);
  const bpOf = (x: string): number | null => {
    const m = latin(x).trim();
    if (!/^\d{1,3}(\.\d{1,2})?$/.test(m)) return null;
    const bp = Math.round(Number(m) * 100);
    return bp <= 10_000 ? bp : null;
  };
  const asText = (x: typeof s.value) => ({ rates: x.rates.map(pct).join(", "), standard: pct(x.standard) });
  const [typed, setTyped] = useBox(s, asText);
  const parts = typed.rates.split(/[,،]/).map((x) => x.trim()).filter(Boolean);
  const rates = parts.map(bpOf);
  const ratesBad = !parts.length || parts.length > LIMITS.taxRates || rates.some((r) => r === null) || new Set(rates).size !== rates.length;
  const standard = bpOf(typed.standard);
  const standardBad = standard === null || (!ratesBad && !rates.includes(standard));
  return (
    <Section
      title={t("Sales tax (VAT) rates", "نسب ضريبة المبيعات")}
      sub={t(
        "Only stores registered for sales tax (a tax number in their invoice settings) use these. Prices include the tax. Each product can have one of the rates; a product with none chosen has the standard rate. An order line keeps its rate when it is sold, so a change here only reaches what is sold after it.",
        "تستخدمها فقط المتاجر المسجّلة في ضريبة المبيعات (رقم ضريبي في إعدادات فواتيرها). الأسعار شاملة الضريبة. لكل منتج نسبة من هذه النسب، والمنتج الذي لم تُختر له نسبة يأخذ النسبة الأساسية. يحفظ كل سطر في الطلب نسبته عند البيع، فلا يصل التغيير هنا إلا إلى ما يُباع بعده.",
      )}
      info={s.info}
      state={s.state}
      button={s.button} unsaved={s.unsaved} onLoad={s.load}
      /* a value that fails the rules is still sent, so the server refuses it and the card says so */
      onSave={() => void s.save({ rates: rates.map((r) => r ?? NaN), standard: standard ?? NaN })}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="sales-tax-rates" className="mb-1 block text-xs font-semibold text-muted">{t("Rates (%), separated by commas", "النسب (%)، تفصل بينها فواصل")}</label>
          <input
            id="sales-tax-rates"
            dir="ltr"
            type="text"
            inputMode="decimal"
            maxLength={80}
            className={`${field} w-full`}
            value={typed.rates}
            aria-invalid={ratesBad}
            aria-describedby={ratesBad ? "sales-tax-rates-bad" : undefined}
            onChange={(x) => setTyped((o) => ({ ...o, rates: latin(x.target.value) }))}
          />
          {ratesBad && <p id="sales-tax-rates-bad" className="mt-1 text-xs text-red-600">{t(`1 to ${LIMITS.taxRates} different percents from 0 to 100, up to two decimals.`, `من 1 إلى ${LIMITS.taxRates} نسبة مختلفة من 0 إلى 100، حتى منزلتين عشريتين.`)}</p>}
        </div>
        <div>
          <label htmlFor="sales-tax-standard" className="mb-1 block text-xs font-semibold text-muted">{t("Standard rate (%)", "النسبة الأساسية (%)")}</label>
          <input
            id="sales-tax-standard"
            dir="ltr"
            type="text"
            inputMode="decimal"
            className={`${field} w-32`}
            value={typed.standard}
            aria-invalid={standardBad}
            aria-describedby={standardBad ? "sales-tax-standard-bad" : undefined}
            onChange={(x) => setTyped((o) => ({ ...o, standard: typedMoney(x.target.value, 2) }))}
          />
          {standardBad && <p id="sales-tax-standard-bad" className="mt-1 text-xs text-red-600">{t("One of the rates above.", "إحدى النسب أعلاه.")}</p>}
        </div>
      </div>
      <p className="text-xs text-muted">{t("Sample rates (16% standard): confirm them with an accountant.", "نسب للتجربة (16% أساسية): تأكد منها مع محاسب.")}</p>
    </Section>
  );
}

/* The limit on guessing stores' discount codes (owner, decision #36, 17 Dec 2026; server/couponGuesses.ts): only wrong
   codes count and a right code is never refused for others' guesses. 10 wrong codes and 2 hours are the owner's numbers;
   the store ceiling is a sample. Wrong codes are counted per visitor at each store, never across all stores (owner, 17 Dec
   2026). */
function CouponGuesses({ e }: { e: Entry<"coupon_guesses"> }) {
  const t = useT();
  const s = useSaver("coupon_guesses", e);
  /* the boxes keep what is typed; the saved values change only on Save */
  type K = "visitor" | "visitorStore" | "blockHours" | "store";
  const asText = (x: typeof s.value): Record<K, string> => ({ visitor: String(x.visitor), visitorStore: String(x.visitorStore), blockHours: String(x.blockHours), store: String(x.store) });
  const [typed, setTyped] = useBox(s, asText);
  const range: Record<K, number> = { visitor: LIMITS.couponWrongMax, visitorStore: LIMITS.couponWrongMax, blockHours: LIMITS.couponBlockHoursMax, store: LIMITS.couponStoreMax };
  const num = (k: K) => wholeIn(typed[k], 1, range[k]);
  /* no box for `visitor` (wrong codes at all stores together): counted per store only since 17 Dec 2026 (owner: "count
     per stores"; mobile carriers put many customers behind one address); its saved number is sent back unchanged */
  const rows: { k: K; label: string }[] = [
    { k: "visitorStore", label: t("Wrong codes one visitor can try at one store", "عدد الأكواد الخاطئة التي يجرّبها الزائر الواحد في متجر واحد") },
    { k: "blockHours", label: t("Hours he can't try a code after that", "عدد الساعات التي لا يستطيع فيها تجربة كود بعد ذلك") },
    { k: "store", label: t("Wrong codes at one store from all visitors in 15 minutes", "عدد الأكواد الخاطئة في متجر واحد من كل الزوار خلال 15 دقيقة") },
  ];
  return (
    <Section
      title={t("Wrong discount codes", "أكواد الخصم الخاطئة")}
      sub={t(
        "Stops people guessing a store's discount codes. Only wrong codes count, and a right code always works. Wrong codes are counted for each store on its own: a visitor who types too many wrong codes at a store can't try any code there for a while, and other stores are not affected. Past the store's own number, each visitor's next wrong code there blocks him at that store at once.",
        "يمنع تخمين أكواد خصم المتاجر. تُحسب الأكواد الخاطئة فقط، والكود الصحيح يعمل دائمًا. تُحسب الأكواد الخاطئة لكل متجر وحده: الزائر الذي يكتب أكوادًا خاطئة كثيرة في متجر لا يستطيع تجربة أي كود فيه لفترة، ولا تتأثر المتاجر الأخرى. وبعد تجاوز رقم المتجر نفسه، يُوقَف كل زائر عن هذا المتجر فور أول كود خاطئ يكتبه فيه.",
      )}
      info={s.info}
      state={s.state}
      button={s.button} unsaved={s.unsaved} onLoad={s.load}
      /* a number that fails the rules is still sent (NaN goes as null), so the server refuses it and the card says so */
      onSave={() => void s.save({ visitor: s.value.visitor, visitorStore: num("visitorStore") ?? NaN, blockHours: num("blockHours") ?? NaN, store: num("store") ?? NaN })}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        {rows.map((r) => {
          const bad = num(r.k) === null;
          return (
            <div key={r.k}>
              <label htmlFor={`coupon-guess-${r.k}`} className="mb-1 block text-xs font-semibold text-muted">{r.label}</label>
              <input
                id={`coupon-guess-${r.k}`}
                dir="ltr"
                type="text"
                inputMode="numeric"
                maxLength={6}
                className={`${field} w-32`}
                value={typed[r.k]}
                aria-invalid={bad}
                aria-describedby={bad ? `coupon-guess-${r.k}-bad` : undefined}
                onChange={(x) => setTyped((o) => ({ ...o, [r.k]: latin(x.target.value) }))}
              />
              {bad && <p id={`coupon-guess-${r.k}-bad`} className="mt-1 text-xs text-red-600">{t(`A whole number from 1 to ${range[r.k].toLocaleString("en")}.`, `عدد صحيح من 1 إلى ${range[r.k].toLocaleString("en")}.`)}</p>}
            </div>
          );
        })}
      </div>
      <p className="text-xs text-muted">{t("10 wrong codes and 2 hours are the owner's numbers; the store number is a sample.", "10 أكواد خاطئة وساعتان أرقام المالك؛ رقم المتجر قيمة مبدئية.")}</p>
    </Section>
  );
}

/* The merchants' order archive (components/orderArchive.ts): whether the Orders page has one (off: every order stays on
   the board, the Archive page and its drop box go away and the server refuses to archive), and the time a delivered order
   leaves the board by itself until a merchant chooses his own on his Archive page. The time is a sample (owner, 13 Dec
   2026: not decided). Orders already archived come back to the board while it is off; nothing is deleted. */
function OrderArchive({ e }: { e: Entry<"order_archive"> }) {
  const t = useT();
  const s = useSaver("order_archive", e);
  const on = s.value.on;
  /* the same words the merchant reads on his Archive page */
  const when = (h: number) => t(boardCopy.en.archiveWhen(h), boardCopy.ar.archiveWhen(h));
  return (
    <Section
      title={t("Order archive", "أرشيف الطلبات")}
      sub={t("Delivered orders leave the merchant's order board for the archive: when he drags them there, or by themselves after a time. Off: there is no archive and every order stays on the board.", "تنتقل الطلبات المسلَّمة من لوحة طلبات التاجر إلى الأرشيف: عندما يسحبها إليه، أو وحدها بعد مدة. عند الإيقاف: لا يوجد أرشيف وتبقى كل الطلبات على اللوحة.")}
      info={s.info}
      state={s.state}
      button={s.button} unsaved={s.unsaved} onLoad={s.load}
      onSave={() => s.save()}
    >
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold">{t("The archive", "الأرشيف")}</p>
          <p className={`text-xs font-semibold ${on ? "text-success" : "text-muted"}`}>{on ? t("On", "مفعّل") : t("Off", "متوقف")}</p>
        </div>
        {/* PARITY: use <GlassSwitch> (the shared glass switch, build-shared branch) */}
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label={t("The archive", "الأرشيف")}
          onClick={() => s.setValue({ ...s.value, on: !on })}
          className={`relative h-6 w-11 shrink-0 rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${on ? "bg-ink" : "bg-fg/20"}`}
        >
          <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "start-[1.375rem]" : "start-0.5"}`} />
        </button>
      </div>
      <div>
        <label htmlFor="order-archive-hours" className="mb-1 block text-xs font-semibold text-muted">{t("A store starts with (sample)", "يبدأ المتجر بـ (قيمة مبدئية)")}</label>
        <select id="order-archive-hours" className={`${field} w-auto`} disabled={!on} value={s.value.hours} onChange={(x) => s.setValue({ ...s.value, hours: Number(x.target.value) })}>
          {ARCHIVE_HOURS.map((h) => <option key={h} value={h}>{when(h)}</option>)}
        </select>
        <p className="mt-1 text-xs text-muted">{t("A merchant can choose his own time on his Archive page; this is used until he does.", "يستطيع التاجر اختيار مدته من صفحة الأرشيف؛ وتُستخدم هذه حتى يختار.")}</p>
      </div>
    </Section>
  );
}

/* Return requests («طلبات الإرجاع», server/returns.ts): the whole feature on or off, and what a store starts with until its
   merchant chooses on his own page: whether customers may ask, and for how many days after delivery (7: the owner's
   number, 22 Dec 2026). Off: the server refuses every request and step; nothing is deleted. */
function OrderReturnsCard({ e }: { e: Entry<"order_returns"> }) {
  const t = useT();
  const s = useSaver("order_returns", e);
  const { on, ask, days } = s.value;
  return (
    <Section
      title={t("Return requests", "طلبات الإرجاع")}
      sub={t("Customers ask to return products of a delivered order, and the merchant answers. Off: no store takes or handles return requests, and the ones already sent stay as they are.", "يطلب العملاء إرجاع منتجات من طلب وصلهم، ويرد التاجر. عند الإيقاف: لا يستقبل أي متجر طلبات إرجاع ولا يعالجها، وتبقى الطلبات المرسلة كما هي.")}
      info={s.info}
      state={s.state}
      button={s.button} unsaved={s.unsaved} onLoad={s.load}
      onSave={() => s.save()}
    >
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold">{t("Return requests", "طلبات الإرجاع")}</p>
          <p className={`text-xs font-semibold ${on ? "text-success" : "text-muted"}`}>{on ? t("On", "مفعّل") : t("Off", "متوقف")}</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label={t("Return requests", "طلبات الإرجاع")}
          onClick={() => s.setValue({ ...s.value, on: !on })}
          className={`relative h-6 w-11 shrink-0 rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-50 ${on ? "bg-ink" : "bg-fg/20"}`}
        >
          <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "start-[1.375rem]" : "start-0.5"}`} />
        </button>
      </div>
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold">{t("A new store starts with customers able to ask", "يبدأ المتجر الجديد بالسماح للعملاء بالطلب")}</p>
          <p className={`text-xs font-semibold ${ask ? "text-success" : "text-muted"}`}>{ask ? t("On", "مفعّل") : t("Off", "متوقف")}</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={ask}
          aria-label={t("A new store starts with customers able to ask", "يبدأ المتجر الجديد بالسماح للعملاء بالطلب")}
          disabled={!on}
          onClick={() => s.setValue({ ...s.value, ask: !ask })}
          className={`relative h-6 w-11 shrink-0 rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-50 ${ask ? "bg-ink" : "bg-fg/20"}`}
        >
          <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${ask ? "start-[1.375rem]" : "start-0.5"}`} />
        </button>
      </div>
      <div>
        <label htmlFor="order-returns-days" className="mb-1 block text-xs font-semibold text-muted">{t("Days after delivery a store starts with", "عدد الأيام بعد التوصيل الذي يبدأ به المتجر")}</label>
        <input id="order-returns-days" type="number" inputMode="numeric" min={1} max={RETURN_DAYS_MAX} disabled={!on} className={`${field} w-28`} value={days || ""} onChange={(x) => s.setValue({ ...s.value, days: Math.min(RETURN_DAYS_MAX, Math.max(0, Math.floor(Number(x.target.value) || 0))) })} />
        <p className="mt-1 text-xs text-muted">{t("A merchant can choose his own on his return requests page; this is used until he does.", "يستطيع التاجر اختيار مدته من صفحة طلبات الإرجاع، وتُستخدم هذه حتى يختار.")}</p>
      </div>
    </Section>
  );
}

/* Whether merchants can open and print an order's A4 invoice («الفاتورة» on an order). Off: the button is gone from every
   store's Orders page and an invoice already open closes without printing (components/InvoiceSheet.tsx OrderInvoice).
   Owner's rule (13 Dec 2026): every option the merchant has can be switched on and off here. */
function InvoicePrinting({ e }: { e: Entry<"invoice_printing"> }) {
  const t = useT();
  return (
    <OnOffSetting
      k="invoice_printing"
      e={e}
      name={t("Invoice printing", "طباعة الفاتورة")}
      sub={t("Merchants open an order's A4 invoice from the order and print it, drawn with their invoice settings.", "يفتح التاجر فاتورة الطلب بحجم A4 من صفحة الطلب ويطبعها، بإعدادات فاتورته.")}
    />
  );
}

/* Whether merchants' invoices carry their watermark and stamp (the two pictures of «تخصيص الفواتير»). Off: the boxes are
   gone from the merchant's invoice settings, no invoice draws them, and a save keeps the pictures the server already has
   (server/invoiceMarks.ts). Owner's rule: every new feature has its switch here. */
function InvoiceMarks({ e }: { e: Entry<"invoice_marks"> }) {
  const t = useT();
  return (
    <OnOffSetting
      k="invoice_marks"
      e={e}
      name={t("Invoice watermark and stamp", "العلامة المائية والختم في الفاتورة")}
      sub={t("Merchants upload a watermark and a stamp in their invoice settings, and both are printed on their A4 invoices.", "يرفع التاجر علامة مائية وختمًا من إعدادات الفاتورة، ويُطبعان على فواتيره بحجم A4.")}
    />
  );
}

/* Whether a store's invoice is emailed to its customer at the order status the merchant chose («متى تُرسل الفاتورة»), as
   a link to the invoice's page (server/invoiceEmails.ts). Off: the choice is gone from the merchant's invoice settings,
   nothing is sent, and invoice links already sent open no invoice. Owner's rule: every new feature has its switch here.
   Under the switch: how many days a link keeps opening its invoice (1 to 365), counted from when its email was sent. */
function InvoiceEmails({ e }: { e: Entry<"invoice_emails"> }) {
  const t = useT();
  const s = useSaver("invoice_emails", e);
  const v = s.value;
  const name = t("Invoice emails", "إرسال الفواتير بالبريد");
  /* the box keeps what is typed; the saved value changes only on Save */
  const [days, setDays] = useBox(s, (x) => String(x.days));
  const n = wholeIn(days, 1, LIMITS.invoiceLinkDaysMax);
  return (
    <Section
      title={name}
      sub={t("When an order reaches the status the merchant chose, the customer gets an email from the store with a link to view and print the invoice (only if they gave an email).", "عندما يصل الطلب إلى الحالة التي اختارها التاجر، يصل الزبون بريد من المتجر فيه رابط لعرض الفاتورة وطباعتها (إن كتب بريده).")}
      info={s.info}
      state={s.state}
      button={s.button} unsaved={s.unsaved} onLoad={s.load}
      /* a number that fails the rules is still sent (NaN goes as null), so the server refuses it and the card says so */
      onSave={() => void s.save({ on: v.on, days: n ?? NaN })}
    >
      <div className="flex items-center gap-3">
        <p className="flex-1 text-sm font-semibold">{v.on ? t("On", "مفعّلة") : t("Off", "متوقفة")}</p>
        {/* a switch, read by screen readers as one */}
        <button
          type="button"
          role="switch"
          aria-checked={v.on}
          aria-label={name}
          onClick={() => s.setValue({ ...v, on: !v.on })}
          className={`relative h-6 w-11 shrink-0 rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${v.on ? "bg-ink" : "bg-fg/20"}`}
        >
          <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${v.on ? "start-[1.375rem]" : "start-0.5"}`} />
        </button>
      </div>
      <div>
        <label htmlFor="invoice-link-days" className="mb-1 block text-xs font-semibold text-muted">
          {t("How long an invoice link works (days)", "مدة صلاحية رابط الفاتورة (أيام)")}
        </label>
        <input
          id="invoice-link-days"
          dir="ltr"
          type="text"
          inputMode="numeric"
          maxLength={3}
          className={`${field} w-32`}
          value={days}
          aria-invalid={n === null}
          aria-describedby={n === null ? "invoice-link-days-bad" : undefined}
          onChange={(x) => setDays(latin(x.target.value))}
        />
        {n === null && <p id="invoice-link-days-bad" className="mt-1 text-xs text-red-600">{t(`A whole number of days from 1 to ${LIMITS.invoiceLinkDaysMax}.`, `عدد أيام صحيح من 1 إلى ${LIMITS.invoiceLinkDaysMax}.`)}</p>}
        <p className="mt-1 text-xs text-muted">{t("Counted from when the email was sent. After it, the link shows that it has expired; a change here applies to links already sent too.", "تُحسب من وقت إرسال البريد. بعدها يُظهر الرابط أن صلاحيته انتهت، والتغيير هنا يسري على الروابط المرسلة أيضًا.")}</p>
      </div>
    </Section>
  );
}

/* Whether a merchant's dashboard pops up «طلب جديد #n» in the corner when a customer's order arrives while it is open
   (components/dash/Toast.tsx). Off: the order still reaches his bell and his Orders page, with no pop-up. */
function NewOrderPopup({ e }: { e: Entry<"new_order_popup"> }) {
  const t = useT();
  return (
    <OnOffSetting
      k="new_order_popup"
      e={e}
      name={t("New order pop-up", "نافذة الطلب الجديد")}
      sub={t("While a merchant's dashboard is open, a new order pops up in the corner with the customer, the city and the total.", "أثناء فتح لوحة التاجر، يظهر الطلب الجديد في زاوية الشاشة مع اسم الزبون والمدينة والمجموع.")}
    />
  );
}

/* Whether a store opens to customers by itself when its merchant finishes the setup (the designer's first save). Off
   (owner, 15 Dec 2026): it is saved closed and waits for him to open it (his home page's «افتح متجرك», or the account
   menu's switch); the server keeps it closed on that save (app/api/store PUT). */
function SetupAutoOpen({ e }: { e: Entry<"setup_auto_open"> }) {
  const t = useT();
  return (
    <OnOffSetting
      k="setup_auto_open"
      e={e}
      name={t("Open stores after setup", "فتح المتجر بعد الإعداد")}
      sub={t("On: a store opens to customers as soon as its merchant finishes the setup. Off: it stays closed until the merchant opens it himself from his dashboard.", "عند التفعيل: يُفتح المتجر للعملاء فور إنهاء التاجر للإعداد. عند الإيقاف: يبقى مغلقًا حتى يفتحه التاجر بنفسه من لوحة التحكم.")}
    />
  );
}

/* Whether a store's customer may give only his email at checkout, no phone, for an order nobody delivers (pickup,
   codes, services). On (owner, 15 Dec 2026). A delivered order always needs a phone for the courier; the server checks
   both (server/storeOrders.ts, components/safeOrder.ts checkCheckout). */
function EmailCheckout({ e }: { e: Entry<"email_checkout"> }) {
  const t = useT();
  return (
    <OnOffSetting
      k="email_checkout"
      e={e}
      name={t("Checkout with email only", "إتمام الطلب بالبريد الإلكتروني فقط")}
      sub={t("On: for pickup and for orders with nothing to deliver, the customer can give his email instead of a phone number. Delivered orders always need a phone, for the courier. Off: every order needs a phone number.", "عند التفعيل: في الاستلام من المتجر والطلبات التي لا تحتاج توصيلًا، يمكن للعميل أن يكتب بريده الإلكتروني بدل رقم الهاتف. طلبات التوصيل تحتاج رقم الهاتف دائمًا لشركة التوصيل. عند الإيقاف: كل طلب يحتاج رقم الهاتف.")}
    />
  );
}

/* Whether merchants may get their 2-step sign-in code by WhatsApp to a phone they verified, besides email (owner,
   15 Dec 2026). Off until WhatsApp is set up on the server; without it, the phone is not offered whatever this says
   (server/whatsapp.ts). Off: accounts that chose the phone get their codes by email (server/twoStep.ts). */
function TwoStepPhone({ e }: { e: Entry<"two_step_phone"> }) {
  const t = useT();
  return (
    <OnOffSetting
      k="two_step_phone"
      e={e}
      name={t("2-step codes by WhatsApp", "رمز التحقق بخطوتين عبر واتساب")}
      sub={t("On: merchants can choose to get their 2-step sign-in code on WhatsApp, on a mobile they verify, instead of by email. It needs WhatsApp set up on the server (Meta's WhatsApp Business account and an approved code template): without it, WhatsApp is not offered even when this is on. Off: codes come by email only, also for merchants who chose WhatsApp.", "عند التفعيل: يستطيع التاجر أن يختار استلام رمز التحقق بخطوتين عبر واتساب على جوال يؤكّده، بدل البريد الإلكتروني. يحتاج ذلك إلى إعداد واتساب على الخادم (حساب واتساب للأعمال من Meta وقالب رمز معتمد): بدونه لا يظهر خيار واتساب حتى لو كان هذا مفعّلًا. عند الإيقاف: يصل الرمز بالبريد الإلكتروني فقط، حتى لمن اختار واتساب.")}
    />
  );
}

/* The most WhatsApp messages Bastah sends in a day, all stores and accounts together (server/whatsapp.ts counts every
   one), so nobody can spend the WhatsApp credit by asking for code after code. Its setting keeps its first key,
   sms_daily_cap. Past it, a 2-step code goes to the account's email
   instead (server/twoStep.ts). A sample number, not decided. */
function SmsDailyCap({ e }: { e: Entry<"sms_daily_cap"> }) {
  const t = useT();
  const s = useSaver("sms_daily_cap", e);
  /* the box keeps what is typed; the saved value changes only on Save */
  const [text, setText] = useBox(s, (x) => String(x.perDay));
  const typed = latin(text).trim();
  const n = /^\d{1,6}$/.test(typed) ? Number(typed) : NaN;
  const ok = Number.isInteger(n) && n >= 1 && n <= LIMITS.smsPerDayMax;
  return (
    <Section
      title={t("WhatsApp messages a day", "رسائل واتساب في اليوم")}
      sub={t(
        "The most WhatsApp messages Bastah sends in a day, for all stores together, so nobody can run up the WhatsApp bill by asking for code after code. Past it, no WhatsApp message goes out that day: a 2-step code goes to the merchant's email instead.",
        "أكثر عدد من رسائل واتساب ترسله بسطة في اليوم لكل المتاجر معًا، حتى لا يستطيع أحد رفع تكلفة واتساب بطلب رمز بعد رمز. بعده لا تُرسل أي رسالة واتساب في ذلك اليوم: يصل رمز التحقق بخطوتين إلى البريد الإلكتروني للتاجر بدلها.",
      )}
      info={s.info}
      state={s.state}
      button={s.button} unsaved={s.unsaved} onLoad={s.load}
      /* a number that fails the rules is still sent (NaN goes as null), so the server refuses it and the card says so */
      onSave={() => void s.save({ perDay: ok ? n : NaN })}
    >
      <div>
        <label htmlFor="sms-per-day" className="mb-1 block text-xs font-semibold text-muted">{t("Most WhatsApp messages in a day", "أكثر عدد من رسائل واتساب في اليوم")}</label>
        <input
          id="sms-per-day"
          dir="ltr"
          type="text"
          inputMode="numeric"
          maxLength={6}
          className={`${field} w-32`}
          value={text}
          aria-invalid={!ok}
          aria-describedby={ok ? undefined : "sms-per-day-bad"}
          onChange={(x) => setText(x.target.value)}
        />
        {!ok && <p id="sms-per-day-bad" className="mt-1 text-xs text-red-600">{t(`A whole number from 1 to ${LIMITS.smsPerDayMax.toLocaleString("en")}.`, `عدد صحيح من 1 إلى ${LIMITS.smsPerDayMax.toLocaleString("en")}.`)}</p>}
        <p className="mt-1 text-xs text-muted">{t("A sample value, not decided yet.", "قيمة مبدئية، لم تُحسم بعد.")}</p>
      </div>
    </Section>
  );
}

/* The Products page's «استيراد من إنستغرام» / "Import from Instagram" (owner, 15 Dec 2026; components/InstagramImport.tsx):
   on or off for every store (off: the button is gone and app/api/instagram refuses every call), and the most posts read
   from a merchant's account to pick from, which is also the most one import adds. A sample number, not decided. */
function InstagramImport({ e }: { e: Entry<"instagram_import"> }) {
  const t = useT();
  const s = useSaver("instagram_import", e);
  const v = s.value;
  const name = t("Import from Instagram", "الاستيراد من إنستغرام");
  /* the box keeps what is typed; the saved value changes only on Save */
  const [posts, setPosts] = useBox(s, (x) => String(x.maxPosts));
  const n = wholeIn(posts, 1, LIMITS.instagramPostsMax);
  return (
    <Section
      title={name}
      sub={t(
        "Merchants connect their Instagram business or creator account with an access token, pick from their posts and add them as hidden products in one go: the caption's first line becomes the name, the rest the description, the post's pictures the product's pictures.",
        "يربط التاجر حساب إنستغرام التجاري أو حساب صانع المحتوى برمز وصول، ويختار من منشوراته ويضيفها منتجات مخفية دفعة واحدة: السطر الأول من الوصف يصبح اسم المنتج، والباقي وصفه، وصور المنشور صور المنتج.",
      )}
      info={s.info}
      state={s.state}
      button={s.button} unsaved={s.unsaved} onLoad={s.load}
      /* a number that fails the rules is still sent (NaN goes as null), so the server refuses it and the card says so */
      onSave={() => void s.save({ on: v.on, maxPosts: n ?? NaN })}
    >
      <div className="flex items-center gap-3">
        <p className="flex-1 text-sm font-semibold">{v.on ? t("On", "مفعّل") : t("Off", "متوقف")}</p>
        {/* a switch, read by screen readers as one */}
        <button
          type="button"
          role="switch"
          aria-checked={v.on}
          aria-label={name}
          onClick={() => s.setValue({ ...v, on: !v.on })}
          className={`relative h-6 w-11 shrink-0 rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${v.on ? "bg-ink" : "bg-fg/20"}`}
        >
          <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${v.on ? "start-[1.375rem]" : "start-0.5"}`} />
        </button>
      </div>
      <div>
        <label htmlFor="instagram-max-posts" className="mb-1 block text-xs font-semibold text-muted">
          {t("Most posts shown and imported at a time", "أكثر عدد من المنشورات يُعرض ويُستورد في المرة الواحدة")}
        </label>
        <input
          id="instagram-max-posts"
          dir="ltr"
          type="text"
          inputMode="numeric"
          maxLength={5}
          className={`${field} w-32`}
          value={posts}
          aria-invalid={n === null}
          aria-describedby={n === null ? "instagram-max-posts-bad" : undefined}
          onChange={(x) => setPosts(latin(x.target.value))}
        />
        {n === null && <p id="instagram-max-posts-bad" className="mt-1 text-xs text-red-600">{t(`A whole number from 1 to ${LIMITS.instagramPostsMax.toLocaleString("en")}.`, `عدد صحيح من 1 إلى ${LIMITS.instagramPostsMax.toLocaleString("en")}.`)}</p>}
        <p className="mt-1 text-xs text-muted">{t("The newest posts first. A sample value, not decided yet.", "الأحدث أولًا. قيمة مبدئية، لم تُحسم بعد.")}</p>
      </div>
    </Section>
  );
}

/* The Store link page's «اربط نطاقك الخاص» / "Connect your own domain" (owner, 16 Dec 2026; components/CustomDomainCard.tsx):
   on or off for every store (off: the card is gone and app/api/shop/domain refuses every call; domains already connected
   keep their rows). On as a sample, not decided. Serving a store at its domain needs the server's own setup
   (docs/ON-LAUNCH.md "Custom domains"). */
function CustomDomains({ e }: { e: Entry<"custom_domains"> }) {
  const t = useT();
  return (
    <OnOffSetting
      k="custom_domains"
      e={e}
      name={t("Connect your own domain", "ربط نطاق خاص")}
      sub={t(
        "On: merchants can connect a domain they already own (like example.com, which opens at www.example.com too, or a sub-name like shop.example.com) from their Store link page, with DNS records that Bastah checks (an A record for the domain itself, a CNAME for www or the sub-name). Off: the card is hidden and nothing can be connected or checked. A domain only opens a store once the server's custom domain setup is done.",
        "عند التفعيل: يستطيع التاجر ربط نطاق يملكه (مثل example.com، ويفتح على www.example.com أيضًا، أو اسم فرعي مثل shop.example.com) من صفحة رابط المتجر، بسجلات DNS تتحقق منها بسطة (سجل A للنطاق نفسه، وسجل CNAME لـ www أو للاسم الفرعي). عند الإيقاف: تختفي البطاقة ولا يمكن ربط أي نطاق أو التحقق منه. لا يفتح النطاق المتجر إلا بعد إكمال إعداد النطاقات الخاصة على الخادم.",
      )}
    />
  );
}

/* A store's «لغة المتجر» / "Store language" (owner, 16 and 18 Dec 2026; components/storeEnglish.ts): on, each store is in
   the language its merchant chose (Arabic, English or both; a new store starts in Arabic), in the setup's Store identity
   step or the designer, and his forms ask his words in it only; off, the choice is hidden and every store is in both
   languages, as before. The store's page, its checkout and its emails follow it on the server (app/[slug],
   server/storeEnglish.ts). */
function StoreEnglish({ e }: { e: Entry<"store_english"> }) {
  const t = useT();
  return (
    <OnOffSetting
      k="store_english"
      e={e}
      name={t("Store language", "لغة المتجر")}
      sub={t(
        "On: each merchant picks his store's language (Arabic, English, or Arabic and English) in the setup's Store identity step or the designer; a new store starts in Arabic. A store in one language shows only that language to every visitor, with no language button, and its forms ask the texts in that language only. With both, a language button shows and he is told to write every text in both languages. Off: the choice is hidden and every store shows in both languages, in the visitor's language, as before.",
        "عند التفعيل: يختار كل تاجر «لغة المتجر» (العربية أو الإنجليزية أو العربية والإنجليزية) من خطوة «هوية المتجر» في الإعداد أو من المصمم، ويبدأ كل متجر جديد بالعربية. المتجر بلغة واحدة يظهر بها فقط لكل زائر دون زر لتغيير اللغة، وتطلب نماذجه النصوص بهذه اللغة فقط. ومع اللغتين يظهر زر اللغة ويُنبَّه التاجر إلى أن يكتب كل نص باللغتين. عند الإيقاف: يختفي هذا الخيار ويظهر كل متجر باللغتين بلغة الزائر كما كان سابقًا.",
      )}
    />
  );
}

/* Product colours (owner, 16 Dec 2026): on, a merchant can give a product colours (each with its swatch, its own pictures
   and its own stock) and customers pick one; off, the form hides them and every store sells its products as having no
   colours (server-enforced), while the colours already saved stay as they are for when it is back on. */
function ProductColours({ e }: { e: Entry<"product_colours"> }) {
  const t = useT();
  return (
    <OnOffSetting
      k="product_colours"
      e={e}
      name={t("Product colours", "ألوان المنتجات")}
      sub={t(
        "On: merchants can add colours inside a product (a swatch, an optional picture and stock for each colour, per size for clothing and shoes), and customers choose a colour in the store. Off: the product form hides colours and every store sells its products without colours. Colours already saved are kept for when it is back on.",
        "عند التفعيل: يستطيع التاجر إضافة ألوان داخل المنتج الواحد (لون وصورة اختيارية ومخزون لكل لون، ولكل مقاس في الملابس والأحذية)، ويختار العميل اللون في المتجر. عند الإيقاف: تختفي الألوان من نموذج المنتج وتبيع المتاجر منتجاتها بلا ألوان، وتبقى الألوان المحفوظة كما هي لحين إعادة التفعيل.",
      )}
    />
  );
}

/* «القائمة الكبيرة والروابط للتصنيفات» / "Mega menu and category links" (owner, 16 Dec 2026; components/storefront/categoryLinks.ts):
   on, a header link can be a dropdown and any link can lead to a category; off, the designer hides both and every store
   draws such links as plain ones (server/publicStore.ts), while what merchants saved stays for when it is back on. */
function MegaMenuSetting({ e }: { e: Entry<"mega_menu"> }) {
  const t = useT();
  return (
    <OnOffSetting
      k="mega_menu"
      e={e}
      name={t("Mega menu and category links", "القائمة الكبيرة والروابط للتصنيفات")}
      sub={t(
        "On: in the designer a header link can be a dropdown menu (all the store's categories with pictures, or links the merchant picks), and any link can lead to a category of the store. Off: these choices are hidden and every store shows such links as plain links to its products. What merchants saved is kept for when it is back on.",
        "عند التفعيل: يستطيع التاجر في المصمم جعل رابط في رأس المتجر قائمة منسدلة (كل تصنيفات المتجر بصورها، أو روابط يختارها)، وأن يجعل أي رابط يؤدي إلى تصنيف من تصنيفات متجره. عند الإيقاف: تختفي هذه الخيارات وتظهر هذه الروابط في كل المتجر روابطَ عادية إلى المنتجات. ويبقى ما حفظه التجار كما هو لحين إعادة التفعيل.",
      )}
    />
  );
}

/* «الأكثر مبيعًا» / "Best selling" (owner, decision #24, 17 Dec 2026; server/publicStore.ts): on, a store's category pages and
   search results can be sorted by what sells most; the server sends each product only its place in the store's sales,
   never how many sold. Off: no places are sent and the sort is not offered. */
function BestSellingSetting({ e }: { e: Entry<"best_selling"> }) {
  const t = useT();
  return (
    <OnOffSetting
      k="best_selling"
      e={e}
      name={t("“Best selling” sort in stores", "ترتيب «الأكثر مبيعًا» في المتاجر")}
      sub={t(
        "On: shoppers can sort a store's category pages and search results by “Best selling”, once the store has sold something online. Each product's place in the order comes from the store's online sales; how many were sold is never shown or sent, but the order itself shows what sells most. Off: the choice is gone from every store.",
        "عند التفعيل: يستطيع العملاء ترتيب صفحات التصنيفات ونتائج البحث في المتجر حسب «الأكثر مبيعًا»، بعد أن يبيع المتجر شيئًا عبر الإنترنت. يأتي ترتيب كل منتج من مبيعات المتجر عبر الإنترنت، ولا يُعرض عدد المبيعات ولا يُرسل أبدًا، لكن الترتيب نفسه يكشف الأكثر مبيعًا. عند الإيقاف: يختفي هذا الخيار من كل المتاجر.",
      )}
    />
  );
}

/* One platform switch with its own save button and audit line (the same save pattern as the other settings) */
function OnOffSetting<K extends "invoice_printing" | "invoice_marks" | "new_order_popup" | "setup_auto_open" | "email_checkout" | "two_step_phone" | "custom_domains" | "store_english" | "product_colours" | "mega_menu" | "best_selling">({ k, e, name, sub }: { k: K; e: Entry<K>; name: string; sub: string }) {
  const t = useT();
  const s = useSaver(k, e);
  const on = s.value.on;
  return (
    <Section
      title={name}
      sub={sub}
      info={s.info}
      state={s.state}
      button={s.button} unsaved={s.unsaved} onLoad={s.load}
      onSave={() => void s.save()}
    >
      <div className="flex items-center gap-3">
        <p className="flex-1 text-sm font-semibold">{on ? t("On", "مفعّلة") : t("Off", "متوقفة")}</p>
        {/* a switch, read by screen readers as one */}
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label={name}
          onClick={() => s.setValue({ on: !on } as PlatformSettings[K])}
          className={`relative h-6 w-11 shrink-0 rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${on ? "bg-ink" : "bg-fg/20"}`}
        >
          <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "start-[1.375rem]" : "start-0.5"}`} />
        </button>
      </div>
    </Section>
  );
}

/* The product editor's Alerts section (Products.tsx): on, merchants set when they are warned of low stock and how
   customers hear it is back; off, the section is gone and the server keeps the alert values each product already has
   (server/productAlerts.ts). Owner's rule (13 Dec 2026): every new option has a switch here. */
function ProductAlerts({ e }: { e: Entry<"product_alerts"> }) {
  const t = useT();
  const s = useSaver("product_alerts", e);
  const on = s.value.on;
  const name = t("Product alerts", "إشعارات المنتجات");
  return (
    <Section
      title={name}
      sub={t("The «Alerts» section of the merchant's product editor: the low-stock warning and the back-in-stock notice to customers.", "قسم «الإشعارات» في محرّر المنتج لدى التاجر: تنبيه قرب نفاد الكمية وإشعار العملاء عند توفرها.")}
      info={s.info}
      state={s.state}
      button={s.button} unsaved={s.unsaved} onLoad={s.load}
      onSave={() => void s.save()}
    >
      <div className="flex items-center gap-3">
        <p className="flex-1 text-sm font-semibold">{on ? t("On", "مفعّلة") : t("Off", "متوقفة")}</p>
        {/* PARITY: use GlassSwitch. A switch, read by screen readers as one */}
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label={name}
          onClick={() => s.setValue({ on: !on })}
          className={`relative h-6 w-11 shrink-0 rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${on ? "bg-ink" : "bg-fg/20"}`}
        >
          <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "start-[1.375rem]" : "start-0.5"}`} />
        </button>
      </div>
    </Section>
  );
}

/* Whether merchants have the QR code card on their Store link page (their logo in the middle, black or purple, PNG or SVG
   download: components/StoreQrCard.tsx). Off: the card is gone from every store's Store link page, and a save of the
   card's choices is left out by the server (app/api/store, key "seen-store-qr"). Owner's rule (13 Dec 2026): every new
   option can be switched on and off here. */
function StoreQr({ e }: { e: Entry<"store_qr"> }) {
  const t = useT();
  const s = useSaver("store_qr", e);
  const on = s.value.on;
  const name = t("Store QR code", "رمز QR للمتجر");
  return (
    <Section
      title={name}
      sub={t("Merchants get their store link's QR code on the Store link page: their logo in the middle or not, black or purple, as PNG or SVG.", "يجد التاجر رمز QR لرابط متجره في صفحة «رابط المتجر»: بشعاره في الوسط أو بدونه، أسود أو بنفسجي، بصيغة PNG أو SVG.")}
      info={s.info}
      state={s.state}
      button={s.button} unsaved={s.unsaved} onLoad={s.load}
      onSave={() => void s.save()}
    >
      <div className="flex items-center gap-3">
        <p className="flex-1 text-sm font-semibold">{on ? t("On", "مفعّل") : t("Off", "متوقف")}</p>
        {/* a switch, read by screen readers as one */}
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label={name}
          onClick={() => s.setValue({ on: !on })}
          className={`relative h-6 w-11 shrink-0 rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${on ? "bg-ink" : "bg-fg/20"}`}
        >
          <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "start-[1.375rem]" : "start-0.5"}`} />
        </button>
      </div>
    </Section>
  );
}

/* The merchant's info pages editor («السياسات» / «الصفحات», components/InfoPages.tsx), one switch per part (owner's rule,
   13 Dec 2026: every new option can be switched off here). Each is kept by the server too (server/infoPages.ts on a save,
   platformSettings.ts pagesForShow when a store shows its pages), so switching one off takes it away everywhere at once:
   - the formatting bar: off, merchants write plain text and every store page shows its plain text
   - «استخدم السياسة التلقائية»: off, the switch is gone and each policy shows the text it has saved
   - «+ سياسة جديدة»: off, the button is gone and a policy of his own is listed as an ordinary page */
function InfoPagesEditor({ e }: { e: Entry<"info_pages"> }) {
  const t = useT();
  const s = useSaver("info_pages", e);
  const rows: { k: keyof PlatformSettings["info_pages"]; name: string; sub: string }[] = [
    { k: "rich", name: t("Formatting bar", "شريط التنسيق"), sub: t("Headings, bold, links and lists in a page's text.", "العناوين والخط العريض والروابط والقوائم في نص الصفحة.") },
    { k: "auto", name: t("Use automated policy", "استخدم السياسة التلقائية"), sub: t("The return, terms and privacy policies can follow the templates below.", "تتبع سياسات الاسترجاع والشروط والخصوصية القوالب أدناه.") },
    { k: "ownPolicies", name: t("New policy", "سياسة جديدة"), sub: t("Merchants add policies of their own beside the three.", "يضيف التاجر سياسات خاصة به بجانب السياسات الثلاث.") },
  ];
  return (
    <Section
      title={t("Info pages editor", "محرر الصفحات التعريفية")}
      sub={t("What merchants can use when they write their policies and pages.", "ما يستطيع التاجر استخدامه عندما يكتب سياساته وصفحاته.")}
      info={s.info}
      state={s.state}
      button={s.button} unsaved={s.unsaved} onLoad={s.load}
      onSave={() => void s.save()}
    >
      <div className="divide-y divide-fg/10">
        {rows.map((r) => {
          const on = s.value[r.k];
          return (
            <div key={r.k} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">{r.name}</p>
                <p className="text-xs text-muted">{r.sub}</p>
              </div>
              {/* PARITY: use <GlassSwitch> (built on build-shared-2026-12-13); the same switch as invoice printing above */}
              <button
                type="button"
                role="switch"
                aria-checked={on}
                aria-label={r.name}
                onClick={() => s.setValue({ ...s.value, [r.k]: !on })}
                className={`relative h-6 w-11 shrink-0 rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${on ? "bg-ink" : "bg-fg/20"}`}
              >
                <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "start-[1.375rem]" : "start-0.5"}`} />
              </button>
            </div>
          );
        })}
      </div>
    </Section>
  );
}

/* The merchant's Discounts page («الخصومات»): its four kinds and its options, each one on or off for every store (owner's
   rule, 13 Dec 2026: every option the merchant has can be switched on and off here). Off: merchants don't see it on the
   page, and a discount that uses it is applied at no checkout, the server refusing it too (components/discounts.ts
   discountAllowed). Every one starts on (a sample value). */
const DISCOUNT_SWITCHES: Record<DiscountFeature, [en: string, ar: string, enSub: string, arSub: string]> = {
  prod: ["Amount off products", "خصم على منتجات", "A discount on chosen products or categories.", "خصم على منتجات أو أقسام محددة."],
  bxgy: ["Buy X get Y", "اشترِ X واحصل على Y", "Buy a set amount, get products at a discount or free.", "عند شراء كمية معيّنة، يحصل العميل على منتجات بخصم أو مجانًا."],
  order: ["Amount off the order", "خصم على الطلب", "A discount on the order total (next-order coupons too).", "خصم من إجمالي الطلب (وكوبونات الطلب القادم)."],
  ship: ["Free delivery", "توصيل مجاني", "Free delivery on the order (the old free delivery offer too).", "توصيل مجاني للطلب (وعرض التوصيل المجاني القديم)."],
  auto: ["Automatic discounts", "الخصومات التلقائية", "Applied by themselves, with no code to type.", "تُطبَّق وحدها، بلا كود يكتبه العميل."],
  who: ["Who can use it", "من يستطيع استخدامه", "Only new customers, or only returning ones.", "للعملاء الجدد فقط، أو للعائدين فقط."],
  oneEach: ["Once per customer", "مرة واحدة لكل عميل", "Known by the mobile number or email used at checkout.", "يُعرف برقم الجوال أو البريد المستخدم عند الدفع."],
  combine: ["Combining discounts", "الجمع مع خصومات أخرى", "Off: a cart gets one discount only (the code, or the best automatic one).", "متوقف: تحصل السلة على خصم واحد فقط (الكود، أو أفضل خصم تلقائي)."],
  cities: ["Free delivery to chosen cities", "توصيل مجاني لمدن محددة", "Free delivery limited to some cities.", "توصيل مجاني محصور في مدن معيّنة."],
  cap: ["Free delivery up to a fee", "توصيل مجاني حتى مبلغ معيّن", "Delivery fees over a set amount are not covered.", "لا يشمل رسوم التوصيل التي تزيد على مبلغ معيّن."],
  minQty: ["Minimum number of pieces", "حد أدنى لعدد القطع", "A minimum quantity of items instead of an amount.", "حد أدنى لعدد القطع بدل المبلغ."],
};
function DiscountSwitches({ e }: { e: Entry<"discount_features"> }) {
  const t = useT();
  const s = useSaver("discount_features", e);
  return (
    <Section
      title={t("Discounts", "الخصومات")}
      sub={t("The kinds and options merchants have on their Discounts page. Off: they don't see it, and no checkout applies a discount that uses it.", "الأنواع والخيارات المتاحة للتاجر في صفحة الخصومات. متوقف: لا يراه التاجر، ولا يُطبَّق عند الدفع أي خصم يستخدمه.")}
      info={s.info}
      state={s.state}
      button={s.button} unsaved={s.unsaved} onLoad={s.load}
      onSave={() => void s.save()}
    >
      <div className="grid gap-x-8 gap-y-3 md:grid-cols-2">
        {DISCOUNT_FEATURES.map((k) => {
          const on = s.value[k] !== false;
          const [en, ar, enSub, arSub] = DISCOUNT_SWITCHES[k];
          return (
            <div key={k} className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">{t(en, ar)}</p>
                <p className="text-xs text-muted">{t(enSub, arSub)}</p>
              </div>
              {/* a switch, read by screen readers as one */}
              <button
                type="button"
                role="switch"
                aria-checked={on}
                aria-label={t(en, ar)}
                onClick={() => s.setValue({ ...s.value, [k]: !on })}
                className={`relative h-6 w-11 shrink-0 rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${on ? "bg-ink" : "bg-fg/20"}`}
              >
                <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "start-[1.375rem]" : "start-0.5"}`} />
              </button>
            </div>
          );
        })}
      </div>
    </Section>
  );
}

/* Whether Bastah's campaigns to merchants count opens (Campaigns to merchants, the «فتح» column). On: each email of a
   campaign started from now carries a tiny picture that counts one open per merchant (counts only, never who). Off: new
   campaigns go without it and opens that come in are not counted (app/api/mc-open). Owner's rule (13 Dec 2026): every
   feature can be switched on and off here. */
function CampaignOpens({ e }: { e: Entry<"merchant_campaign_opens"> }) {
  const t = useT();
  const s = useSaver("merchant_campaign_opens", e);
  const on = s.value.on;
  const name = t("Count email opens", "عدّ فتح الإيميلات");
  return (
    <Section
      title={name}
      sub={t(
        "Campaigns to merchants show how many opened them. Counts only: Diwan never sees who opened one. Some mail apps open every email by themselves, so the share is a rough guide.",
        "تُظهر حملات التجار كم منهم فتحها. أعداد فقط: لا يرى الديوان من فتحها. بعض تطبيقات البريد تفتح كل رسالة وحدها، فالنسبة تقريبية.",
      )}
      info={s.info}
      state={s.state}
      button={s.button} unsaved={s.unsaved} onLoad={s.load}
      onSave={() => void s.save()}
    >
      <div className="flex items-center gap-3">
        <p className="flex-1 text-sm font-semibold">{on ? t("On", "مفعّل") : t("Off", "متوقف")}</p>
        {/* PARITY: use <GlassSwitch> */}
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label={name}
          onClick={() => s.setValue({ on: !on })}
          className={`relative h-6 w-11 shrink-0 rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${on ? "bg-ink" : "bg-fg/20"}`}
        >
          <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "start-[1.375rem]" : "start-0.5"}`} />
        </button>
      </div>
    </Section>
  );
}

/* The «كيف سمعت عن بسطة؟» / "How did you hear about Bastah?" pop-up a new merchant gets once after he is signed in
   (components/HeardAbout.tsx, owner 15 Dec 2026): on or off (the server refuses answers while off), the choices he can
   tap (each keeps its id, so answers stay counted under it when its words change; a removed choice's answers still count
   on the Funnel page, by id), and the «أخرى» choice with his own short line. The answers: Funnel page, and each store's
   page. */
function HeardAboutCard({ e }: { e: Entry<"heard_about"> }) {
  const t = useT();
  const s = useSaver("heard_about", e);
  const v = s.value;
  const name = t("“How did you hear about Bastah?”", "«كيف سمعت عن بسطة؟»");
  const set = (part: Partial<typeof v>) => s.setValue({ ...v, ...part });
  /* a new choice gets an id of its own now; empty rows are left out when saved */
  const add = () => set({ choices: [...v.choices, { id: `c-${Date.now().toString(36)}`, en: "", ar: "" }] });
  const save = () => void s.save({ ...v, choices: v.choices.filter((c) => c.en.trim() || c.ar.trim()) });
  const sw = (on: boolean, label: string, flip: () => void) => (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={flip}
      className={`relative h-6 w-11 shrink-0 rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${on ? "bg-ink" : "bg-fg/20"}`}
    >
      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "start-[1.375rem]" : "start-0.5"}`} />
    </button>
  );
  return (
    <Section
      title={name}
      sub={t(
        "A short question a new merchant gets once, right after signing in, before the 2-step sign-in ask. One tap answers, and he can skip it. Accounts made before it are never asked. The answers are on the Funnel page and each store's page.",
        "سؤال قصير يظهر للتاجر الجديد مرة واحدة بعد تسجيل دخوله، قبل طلب التحقق بخطوتين. يجيب بلمسة واحدة ويستطيع تخطيه. لا يُسأل أصحاب الحسابات الأقدم منه. الإجابات في صفحة مراحل البدء وفي صفحة كل متجر.",
      )}
      info={s.info}
      state={s.state}
      button={s.button} unsaved={s.unsaved} onLoad={s.load}
      onSave={save}
    >
      <div className="flex items-center gap-3">
        <p className="flex-1 text-sm font-semibold">{v.on ? t("On", "مفعّل") : t("Off", "متوقف")}</p>
        {sw(v.on, name, () => set({ on: !v.on }))}
      </div>
      <div>
        <p className="mb-1 text-xs text-muted">{t("The choices, in order (English, Arabic)", "الخيارات بالترتيب (إنجليزي، عربي)")}</p>
        <div className="space-y-2">
          {v.choices.map((c, i) => (
            <div key={c.id} className="flex items-center gap-2">
              <input aria-label={`${t("Choice", "خيار")} ${i + 1} (${t("English", "إنجليزي")})`} dir="ltr" className={field} maxLength={LIMITS.heardChoice} value={c.en} onChange={(x) => set({ choices: v.choices.map((y, j) => (j === i ? { ...y, en: x.target.value } : y)) })} />
              <input aria-label={`${t("Choice", "خيار")} ${i + 1} (${t("Arabic", "عربي")})`} dir="rtl" className={field} maxLength={LIMITS.heardChoice} value={c.ar} onChange={(x) => set({ choices: v.choices.map((y, j) => (j === i ? { ...y, ar: x.target.value } : y)) })} />
              {v.choices.length > 1 && (
                <button type="button" onClick={() => set({ choices: v.choices.filter((_, j) => j !== i) })} className="shrink-0 text-sm text-red-600 hover:underline">
                  {t("Remove", "حذف")}
                </button>
              )}
            </div>
          ))}
          {v.choices.length < LIMITS.heardChoices && (
            <button type="button" onClick={add} className="text-sm font-semibold text-primary hover:underline">
              {t("+ Add a choice", "+ إضافة خيار")}
            </button>
          )}
        </div>
      </div>
      <div className="flex items-center gap-3">
        <p className="flex-1 text-sm">
          <span className="font-semibold">{t("«Other» with his own words", "«أخرى» مع كتابة ما يريد")}</span>
          <span className="block text-xs text-muted">{t("Last in the list; the line he writes is optional.", "في آخر القائمة، وكتابة السطر اختيارية.")}</span>
        </p>
        {sw(v.other, t("«Other» with his own words", "«أخرى» مع كتابة ما يريد"), () => set({ other: !v.other }))}
      </div>
    </Section>
  );
}

/* English and Arabic of one line, side by side */
function BiInputs({ id, value, onChange, max, labels }: { id: string; value: Bi; onChange: (v: Bi) => void; max: number; labels: [string, string] }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <div>
        <label htmlFor={`${id}-en`} className="mb-1 block text-xs text-muted">{labels[0]}</label>
        <input id={`${id}-en`} dir="ltr" className={field} maxLength={max} value={value.en} onChange={(x) => onChange({ ...value, en: x.target.value })} />
      </div>
      <div>
        <label htmlFor={`${id}-ar`} className="mb-1 block text-xs text-muted">{labels[1]}</label>
        <input id={`${id}-ar`} dir="rtl" className={field} maxLength={max} value={value.ar} onChange={(x) => onChange({ ...value, ar: x.target.value })} />
      </div>
    </div>
  );
}

/* only for a page whose saved title is empty: the same names the starting pages have (platformSettings.ts LEGAL_DEFAULTS),
   so a page is never called two different things */
const LEGAL_NAMES = { returns: ["Return and exchange policy", "سياسة الاستبدال والاسترجاع"], terms: ["Terms and conditions", "الشروط والأحكام"], privacy: ["Privacy policy", "سياسة الخصوصية"] } as const;

const LockIcon = ({ open = false }: { open?: boolean }) => (
  <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="4.5" y="10.5" width="15" height="10" rx="2" />
    <path d={open ? "M8 10.5V7a4 4 0 0 1 7.6-1.7" : "M8 10.5V7a4 4 0 0 1 8 0v3.5"} />
  </svg>
);

/* What the server answered when unlocking or saving, in words */
type LockProblem = "wrong" | "no-password" | "slow-down" | "owner-only" | "no-session" | "locked" | "failed";
const SERVER_PROBLEMS = ["wrong", "no-password", "slow-down", "owner-only", "no-session"] as const;

/* The policy templates: the text of every store's return, terms and privacy policy while «استخدم السياسة التلقائية» is
   on (platformSettings.ts pagesForShow), and the filled copy a store live before 13 Dec 2026 started with
   (server/legalPages.ts). Locked by default: changing them changes what those policies say in every such store at once, so only an owner can unlock them, by typing his own password again (checked by the server, which remembers it
   on this sign-in for 10 minutes and refuses to save without it). Saving locks them again, and so does leaving the page. */
function LegalTemplates({ e, legal }: { e: Entry<"store_legal_templates">; legal: Data["legal"] }) {
  const t = useT();
  const f = useFmt();
  const s = useSaver("store_legal_templates", e);
  const [unlocked, setUnlocked] = useState(false);
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState<LockProblem | null>(null);
  const [state, setState] = useState<"idle" | "busy" | "saved" | SaveFail>("idle");
  /* "Save and lock" shows the save reaching the server (StatefulButton.tsx); the pages lock once it says so */
  const button = useSaveState();
  const info = s.info;
  /* the saved pages, to go back to when locking without saving */
  const kept = s.fill.value;

  /* leaving the page (or locking) forgets the unlock on the server too */
  useEffect(() => {
    if (!unlocked) return;
    const lock = () => void fetch("/api/diwan/settings/unlock", { method: "DELETE", credentials: "same-origin", keepalive: true }).catch(() => {});
    window.addEventListener("pagehide", lock);
    /* the server's unlock lasts 10 minutes: the page locks itself at the same time */
    const timer = setTimeout(() => {
      setUnlocked(false);
      setProblem("locked");
    }, 10 * 60_000);
    return () => {
      window.removeEventListener("pagehide", lock);
      clearTimeout(timer);
      lock();
    };
  }, [unlocked]);
  /* locked again without a save: the unsaved changes go */
  useEffect(() => {
    if (!unlocked) {
      s.setValue(kept);
      s.load();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unlocked]);

  const save = async () => {
    if (button.state === "success") return;
    setState("busy");
    button.start();
    s.starts();
    setProblem(null);
    const r = await send("/api/diwan/settings", "PUT", { key: "store_legal_templates", value: s.value, was: s.was.current });
    if (r.ok) {
      s.kept(r.data.value);
      setState("saved");
      button.finish(true);
      button.afterSaved(() => setUnlocked(false));
      setTimeout(() => setState((x) => (x === "saved" ? "idle" : x)), 3000);
      return;
    }
    button.finish(false);
    if (r.status === 409 && r.data?.result === "changed") {
      s.refused(r.data);
      return setState("idle");
    }
    setState(r.status === 403 ? "idle" : saveFail(r));
    if (r.status === 403) {
      /* the unlock ran out, or this staff member may not change them: locked again, the changes are not kept */
      setUnlocked(false);
      setProblem(r.data?.result === "owner-only" ? "owner-only" : "locked");
    }
  };

  const problemText = (p: LockProblem) =>
    ({
      wrong: t("That password is not right.", "كلمة المرور غير صحيحة."),
      "no-password": t("This account has no password, so it can't unlock these pages. Sign in with an owner account that has a password.", "هذا الحساب بلا كلمة مرور، لذلك لا يستطيع فتح قفل هذه الصفحات. سجّل الدخول بحساب مالك له كلمة مرور."),
      "slow-down": t("Too many tries. Wait 15 minutes, then try again.", "محاولات كثيرة. انتظر 15 دقيقة ثم حاول مجددًا."),
      "owner-only": t("Only an owner can change these.", "يستطيع المالك فقط تغيير هذه الصفحات."),
      "no-session": t("Your sign-in can't hold the unlock. Sign out, sign in again and try once more.", "جلستك لا تحتفظ بفتح القفل. سجّل الخروج ثم الدخول وحاول مرة أخرى."),
      locked: t("Locked again: an unlock lasts 10 minutes. Your changes were not saved; unlock to change them again.", "أُعيد القفل: فتح القفل يدوم 10 دقائق. لم تُحفظ تغييراتك؛ افتح القفل لتغييرها مجددًا."),
      failed: t("Couldn't unlock. Try again.", "تعذّر فتح القفل. حاول مجددًا."),
    })[p];

  return (
    <section className={card}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-base font-bold">
            <span className={unlocked ? "text-amber-700" : "text-muted"}><LockIcon open={unlocked} /></span>
            {t("Store legal pages", "الصفحات القانونية للمتاجر")}
          </h2>
          <p className="mt-0.5 text-sm text-muted">{t("The text of the return, terms and privacy policies in a store that turns on «Use automated policy»: a change here reaches those stores' policies at once. A policy the merchant writes himself keeps his text, and a store that went live before 13 Dec 2026 keeps the copy it started with.", "نص سياسات الاسترجاع والأحكام والخصوصية في المتجر الذي يشغّل «استخدم السياسة التلقائية»: يصل التغيير هنا إلى سياسات هذه المتاجر فورًا. السياسة التي يكتبها التاجر بنفسه تحتفظ بنصه، والمتجر المنشور قبل 13 ديسمبر 2026 يحتفظ بالنسخة التي بدأ بها.")}</p>
        </div>
        {!unlocked && legal.owner && (
          <Btn kind="ghost" onClick={() => { setProblem(null); setAsking(true); }}>
            <LockIcon open />
            {t("Unlock to edit", "فتح القفل للتعديل")}
          </Btn>
        )}
      </div>

      {unlocked ? (
        <p role="status" className="mt-4 rounded-xl bg-amber-500/10 px-3 py-2 text-sm text-amber-900 ring-1 ring-amber-500/30">
          {t("Unlocked for 10 minutes. Saving changes the policies of every store that uses «Use automated policy» at once, live stores too (a policy the merchant writes himself, and a store that went live before 13 Dec 2026, keep theirs), and locks them again.", "مفتوحة لمدة 10 دقائق. الحفظ يغيّر فورًا سياسات كل متجر يشغّل «استخدم السياسة التلقائية»، والمتاجر المنشورة أيضًا (السياسة التي يكتبها التاجر بنفسه، والمتجر المنشور قبل 13 ديسمبر 2026، يحتفظان بنصّيهما)، ويعيد قفلها.")}
        </p>
      ) : (
        <p className="mt-4 flex items-start gap-2 rounded-xl bg-soft px-3 py-2 text-sm ring-1 ring-fg/10">
          <span className="mt-0.5 shrink-0 text-muted"><LockIcon /></span>
          <span>
            {t("Locked: changing these changes the policies of every store that uses «Use automated policy» at once, live stores too.", "مقفلة: تغييرها يغيّر فورًا سياسات كل متجر يشغّل «استخدم السياسة التلقائية»، والمتاجر المنشورة أيضًا.")}
            {!legal.owner && <strong className="ms-1 font-semibold">{t("Only an owner can change these.", "يستطيع المالك فقط تغيير هذه الصفحات.")}</strong>}
          </span>
        </p>
      )}
      {problem && !asking && <p role="alert" className="mt-3 text-sm text-red-600">{problemText(problem)}</p>}

      <div className="mt-4 space-y-3">
        {LEGAL_PAGES.map((k) => {
          const page = s.value[k];
          /* the page's name, from one source: its saved title in the staff's language (the saved one, so it stays put
             while the title is being edited), or the starting name when that title is empty */
          const savedTitle = kept[k]?.title ?? page.title;
          const name = t(savedTitle.en.trim() || LEGAL_NAMES[k][0], savedTitle.ar.trim() || LEGAL_NAMES[k][1]);
          const set = (v: Partial<typeof page>) => s.setValue({ ...s.value, [k]: { ...page, ...v } });
          if (!unlocked)
            return (
              <div key={k} className="rounded-xl border border-fg/10 p-3">
                {/* the page's name once, as its heading. The other language's title shows above its text only when it is
                    neither the heading nor already the text's first line (the starting texts begin with their title). */}
                <h3 className="text-sm font-semibold">{name}</h3>
                <div className="mt-2 grid gap-3 sm:grid-cols-2">
                  {(["en", "ar"] as const).map((l) => (
                    <div key={l} dir={l === "ar" ? "rtl" : "ltr"} lang={l} className="min-w-0">
                      {(() => {
                        const own = page.title[l].trim();
                        const shown = own && own !== name && !page.body[l].trimStart().startsWith(own);
                        return shown ? <p className="text-xs font-medium text-muted">{own}</p> : null;
                      })()}
                      <p
                        tabIndex={0}
                        aria-label={`${name} (${l === "ar" ? t("Arabic", "عربي") : t("English", "إنجليزي")})`}
                        className="mt-1 max-h-40 overflow-y-auto whitespace-pre-line rounded-lg bg-soft/60 p-2.5 text-[13px] leading-relaxed text-fg/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      >
                        {page.body[l]}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            );
          return (
            /* the save locks these pages again, so nothing is typed into them while it runs */
            <fieldset key={k} disabled={state === "busy" || button.state === "success"} className="space-y-3 rounded-xl border border-fg/10 p-3">
              <legend className="px-1 text-sm font-semibold">{name}</legend>
              <BiInputs id={`legal-${k}`} value={page.title} onChange={(title) => set({ title })} max={LIMITS.legalTitle} labels={[t("Title (English)", "العنوان (إنجليزي)"), t("Title (Arabic)", "العنوان (عربي)")]} />
              <div className="grid gap-2 sm:grid-cols-2">
                <div>
                  <label htmlFor={`legal-${k}-ben`} className="mb-1 block text-xs text-muted">{t("Text (English)", "النص (إنجليزي)")}</label>
                  <textarea id={`legal-${k}-ben`} dir="ltr" rows={8} className={`${field} h-auto py-2`} maxLength={LIMITS.legalBody} value={page.body.en} onChange={(x) => set({ body: { ...page.body, en: x.target.value } })} />
                </div>
                <div>
                  <label htmlFor={`legal-${k}-bar`} className="mb-1 block text-xs text-muted">{t("Text (Arabic)", "النص (عربي)")}</label>
                  <textarea id={`legal-${k}-bar`} dir="rtl" rows={8} className={`${field} h-auto py-2`} maxLength={LIMITS.legalBody} value={page.body.ar} onChange={(x) => set({ body: { ...page.body, ar: x.target.value } })} />
                </div>
              </div>
            </fieldset>
          );
        })}
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        {unlocked && (
          <>
            <SaveBtn onClick={save} state={button.state} successText={t("Saved and locked", "حُفظت وقُفلت")}>{t("Save and lock", "حفظ وقفل")}</SaveBtn>
            <Btn kind="ghost" onClick={() => setUnlocked(false)} disabled={state === "busy" || button.state === "success"}>{t("Lock without saving", "قفل دون حفظ")}</Btn>
          </>
        )}
        <NotSaved state={state} />
        {s.state === "changed" && <ChangedMeanwhile onLoad={s.load} />}
        <span className="ms-auto text-xs text-muted">
          {info.updatedAt ? t(`Changed ${f.dateTime(info.updatedAt)}${info.by ? ` by ${info.by}` : ""}`, `عُدّل ${f.dateTime(info.updatedAt)}${info.by ? ` بواسطة ${info.by}` : ""}`) : t("Never changed: the starting value", "لم يُعدّل: القيمة الأولى")}
        </span>
      </div>

      {asking && (
        <UnlockDialog
          hasPassword={legal.hasPassword}
          problemText={problemText}
          onClose={() => setAsking(false)}
          onUnlocked={() => {
            setAsking(false);
            setProblem(null);
            setState("idle");
            setUnlocked(true);
          }}
        />
      )}
    </section>
  );
}

/* Asks the signed-in owner for his own password; the server checks it (POST /api/diwan/settings/unlock) */
function UnlockDialog({ hasPassword, problemText, onClose, onUnlocked }: {
  hasPassword: boolean; problemText: (p: LockProblem) => string; onClose: () => void; onUnlocked: () => void;
}) {
  const t = useT();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<LockProblem | null>(null);
  const submit = async () => {
    if (!hasPassword || !password || busy) return;
    setBusy(true);
    setProblem(null);
    const r = await send("/api/diwan/settings/unlock", "POST", { password }).catch(() => null);
    setBusy(false);
    setPassword("");
    if (r?.ok) return onUnlocked();
    const why = r?.data?.result;
    setProblem((SERVER_PROBLEMS as readonly string[]).includes(why) ? (why as LockProblem) : "failed");
  };
  return (
    <Dialog
      title={t("Unlock the store legal pages", "فتح قفل الصفحات القانونية للمتاجر")}
      body={
        hasPassword
          ? t("Type your own Diwan password. The pages stay unlocked for 10 minutes or until you save.", "اكتب كلمة مرورك في الديوان. تبقى الصفحات مفتوحة 10 دقائق أو حتى تحفظ.")
          : t("Unlocking needs your own Diwan password.", "فتح القفل يحتاج إلى كلمة مرورك في الديوان.")
      }
      onClose={onClose}
      onSubmit={submit}
      busy={busy}
      footer={
        hasPassword ? (
          <>
            <Btn type="button" kind="ghost" onClick={onClose} disabled={busy}>{t("Cancel", "إلغاء")}</Btn>
            <Btn type="submit" disabled={!password || busy}>{busy ? t("Checking…", "جارٍ التحقق…") : t("Unlock", "فتح القفل")}</Btn>
          </>
        ) : (
          <Btn type="button" onClick={onClose}>{t("Close", "إغلاق")}</Btn>
        )
      }
    >
      {hasPassword ? (
        <>
          <label htmlFor="legal-unlock-pw" className="mb-1 block text-sm font-medium">{t("Your password", "كلمة مرورك")}</label>
          <input
            id="legal-unlock-pw"
            data-autofocus
            type="password"
            autoComplete="current-password"
            maxLength={128}
            dir="ltr"
            className={field}
            value={password}
            onChange={(x) => setPassword(x.target.value)}
            aria-invalid={problem === "wrong"}
            aria-describedby={problem ? "legal-unlock-problem" : undefined}
          />
          {problem && <p id="legal-unlock-problem" role="alert" className="mt-2 text-sm text-red-600">{problemText(problem)}</p>}
        </>
      ) : (
        <p role="alert" className="rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-700 ring-1 ring-red-500/25">
          {problemText("no-password")}
        </p>
      )}
    </Dialog>
  );
}

function TemplateCard({ info, onChange }: { info: Data["template"]; onChange: () => void }) {
  const t = useT();
  const f = useFmt();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const reset = async () => {
    const yes = await askConfirm({
      title: t("Back to the original design", "العودة إلى التصميم الأصلي"),
      body: t("New stores will start from Bastah's original design again. Continue?", "ستبدأ المتاجر الجديدة من تصميم بسطة الأصلي مجددًا. متابعة؟"),
    });
    if (!yes) return;
    setBusy(true);
    setErr("");
    const r = await send("/api/diwan/settings/template", "DELETE", { was: info?.version });
    setBusy(false);
    if (!r.ok)
      setErr(
        r.data?.result === "changed"
          ? t("Not done: another staff member saved a newer starter template meanwhile.", "لم يتم ذلك: حفظ أحد أعضاء الفريق قالبًا أساسيًا أحدث في هذه الأثناء.")
          : t("That did not work. Try again.", "لم ينجح ذلك. حاول مجددًا."),
      );
    onChange();
  };
  return (
    <section className={card}>
      <h2 className="text-base font-bold">{t("Starter template", "القالب الأساسي")}</h2>
      <p className="mt-0.5 text-sm text-muted">{t("The design every new store begins with. It opens in the store designer, with sample products.", "التصميم الذي يبدأ به كل متجر جديد. يُفتح في مصمم المتجر مع منتجات تجريبية.")}</p>
      <p className="mt-3 text-sm">
        {info ? t(`Saved ${f.dateTime(info.updatedAt)}${info.by ? ` by ${info.by}` : ""}.`, `حُفظ ${f.dateTime(info.updatedAt)}${info.by ? ` بواسطة ${info.by}` : ""}.`) : t("Not made yet: new stores start from the original design.", "لم يُعدّ بعد: تبدأ المتاجر الجديدة من التصميم الأصلي.")}
      </p>
      <div className="mt-5 flex flex-wrap gap-2">
        <a href="/design?template=1" target="_blank" rel="noreferrer" className="inline-flex h-10 items-center justify-center rounded-xl bg-ink px-4 text-sm font-semibold text-onink transition hover:bg-deep">
          {t("Edit the starter template", "تعديل القالب الأساسي")}
        </a>
        {info && <Btn kind="ghost" disabled={busy} onClick={reset}>{t("Back to the original design", "العودة إلى التصميم الأصلي")}</Btn>}
        {err && <p role="alert" className="w-full text-sm text-red-600">{err}</p>}
      </div>
    </section>
  );
}

/* ---------------- the Bastah Cards ---------------- */

/* The delivered orders each Bastah Card needs, the same for every store
   (owner, 14 Dec 2026) */
function BastahCards({ e }: { e: Entry<"bastah_card"> }) {
  const t = useT();
  const s = useSaver("bastah_card", e);
  const asText = (v: typeof e.value) => ({ silver: String(v.silver), gold: String(v.gold), black: String(v.black) });
  const [text, setText] = useBox(s, asText);
  const silver = wholeIn(text.silver, 1, LIMITS.levelMax);
  const gold = wholeIn(text.gold, 1, LIMITS.levelMax);
  const black = wholeIn(text.black, 1, LIMITS.levelMax);
  const levelsOk = silver !== null && gold !== null && black !== null && okLevels(silver, gold, black);
  const box = (k: keyof typeof text, label: string, bad: boolean, hint: string) => (
    <div>
      <label htmlFor={`card-${k}`} className="mb-1 block text-xs font-semibold text-muted">{label}</label>
      <input
        id={`card-${k}`}
        dir="ltr"
        type="text"
        inputMode="numeric"
        maxLength={6}
        className={`${field} w-32`}
        value={text[k]}
        aria-invalid={bad}
        onChange={(x) => setText((o) => ({ ...o, [k]: latin(x.target.value) }))}
      />
      {bad && <p className="mt-1 text-xs text-red-600">{hint}</p>}
    </div>
  );
  return (
    <Section
      title={t("Bastah Cards", "بطاقات بسطة")}
      sub={t(
        "The delivered orders each Bastah Card needs, the same for every store.",
        "الطلبات المُسلَّمة التي تحتاجها كل بطاقة من بطاقات بسطة، وهي واحدة لكل المتاجر.",
      )}
      info={s.info}
      state={s.state}
      button={s.button} unsaved={s.unsaved} onLoad={s.load}
      /* numbers that fail the rules are still sent (NaN goes as null), so the server refuses them and the card says so */
      onSave={() => void s.save(levelsOk ? { silver, gold, black } : { silver: NaN, gold: NaN, black: NaN })}
    >
      <div className="flex flex-wrap gap-4">
        {box("silver", t("Silver card at", "البطاقة الفضية عند"), silver === null || !levelsOk, t("Silver below Gold below Royal.", "الفضية قبل الذهبية قبل الملكية."))}
        {box("gold", t("Gold card at", "البطاقة الذهبية عند"), gold === null, t("A whole number of orders.", "عدد طلبات صحيح."))}
        {box("black", t("Royal card at", "البطاقة الملكية عند"), black === null, t("A whole number of orders.", "عدد طلبات صحيح."))}
      </div>
      <p className="text-xs text-muted">
        {t(
          "The Purple card is the start. Perks soon.",
          "البطاقة البنفسجية هي البداية. مزايا قريبًا.",
        )}
      </p>
    </Section>
  );
}

/* The merchant home page's extras (components/Dashboard.tsx), each on or off: his own colour for the monthly goal's bar
   (off: no colour box, every bar Dark to Royal, and the server keeps no colour) and the change badges on the month's
   figures (off: no badges). */
function HomeOptions({ e }: { e: Entry<"home_options"> }) {
  const t = useT();
  const s = useSaver("home_options", e);
  const v = s.value;
  const rows: { k: keyof typeof v; title: string; sub: string }[] = [
    {
      k: "changeBadges",
      title: t("Change badges", "شارات التغيّر"),
      sub: t("Each figure of the month summary shows its rise or fall from the same days of last month.", "يُظهر كل رقم في ملخص الشهر ارتفاعه أو انخفاضه عن الأيام نفسها من الشهر الماضي."),
    },
  ];
  return (
    <Section
      title={t("Merchant home page", "الصفحة الرئيسية للتاجر")}
      sub={t("What a merchant's home page offers besides its figures.", "ما تقدّمه الصفحة الرئيسية للتاجر إلى جانب أرقامه.")}
      info={s.info}
      state={s.state}
      button={s.button} unsaved={s.unsaved} onLoad={s.load}
      onSave={() => void s.save(v)}
    >
      {rows.map((r) => (
        <div key={r.k} className="flex items-center justify-between gap-3 rounded-xl bg-soft/70 p-3">
          <span>
            <span className="block text-sm font-semibold">{r.title}</span>
            <span className="block text-xs text-muted">{r.sub}</span>
            <span className={`text-xs font-semibold ${v[r.k] ? "text-success" : "text-muted"}`}>{v[r.k] ? t("On", "مفعّل") : t("Off", "متوقف")}</span>
          </span>
          {/* PARITY: use <GlassSwitch> */}
          <button
            type="button"
            role="switch"
            aria-checked={v[r.k]}
            aria-label={r.title}
            /* from the value as it is now, so two quick clicks on the two switches both count */
            onClick={() => s.setValue((now) => ({ ...now, [r.k]: !now[r.k] }))}
            className={`relative h-6 w-11 shrink-0 rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${v[r.k] ? "bg-ink" : "bg-fg/20"}`}
          >
            <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${v[r.k] ? "start-[1.375rem]" : "start-0.5"}`} />
          </button>
        </div>
      ))}
    </Section>
  );
}

/* ---------------- what stores send their customers ---------------- */

/* one on/off switch with its name and a line under it, read by screen readers as a switch */
// PARITY: use GlassSwitch (the shared switch being built on build-shared-2026-12-13); this is the page's current switch
function SwitchRow({ id, on, onChange, title, sub }: { id: string; on: boolean; onChange: (v: boolean) => void; title: string; sub: string }) {
  const t = useT();
  return (
    <div className="flex items-start gap-3 rounded-xl bg-soft/60 p-3">
      <div className="min-w-0 flex-1">
        <p id={`${id}-name`} className="text-sm font-semibold">{title}</p>
        <p className="mt-0.5 text-xs text-muted">{sub}</p>
      </div>
      <span className={`mt-0.5 text-xs font-semibold ${on ? "text-success" : "text-muted"}`}>{on ? t("On", "مفعّل") : t("Off", "متوقف")}</span>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-labelledby={`${id}-name`}
        onClick={() => onChange(!on)}
        className={`relative h-6 w-11 shrink-0 rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${on ? "bg-ink" : "bg-fg/20"}`}
      >
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "start-[1.375rem]" : "start-0.5"}`} />
      </button>
    </div>
  );
}

/* The four order emails (components/orderNoticeRules.ts): a step switched off here disappears from every merchant's
   Customer notifications page and is never sent, whatever the store chose. perDay: the most one store sends in a day. */
const NOTICE_NAMES = {
  received: ["Order received", "وصلنا طلبك", "Sent the moment a customer places an order on the store's page, to the email he gave.", "يُرسل فور أن يطلب العميل من صفحة المتجر، إلى البريد الذي كتبه."],
  confirmed: ["Order confirmed", "تأكيد الطلب", "Sent when the merchant confirms an order (Processing).", "يُرسل حين يؤكّد التاجر الطلب (قيد التنفيذ)."],
  shipping: ["Out for delivery", "خرج للتوصيل", "Sent when an order goes out for delivery (not for pickup).", "يُرسل حين يخرج الطلب للتوصيل (ليس للاستلام من المتجر)."],
  delivered: ["Delivered + review", "تم التوصيل + تقييم", "Sent when an order is delivered, by the merchant or by Bastah Ship; asks how it went.", "يُرسل حين يُسلَّم الطلب، من التاجر أو من شحن بسطة، ويسأل العميل عن تجربته."],
  refund: ["Refund", "استرجاع المبلغ", "Sent when the merchant marks an order refunded.", "يُرسل حين يجعل التاجر الطلب مسترجعًا."],
} as const;

function OrderNotices({ e }: { e: Entry<"order_notices"> }) {
  const t = useT();
  const s = useSaver("order_notices", e);
  /* the box keeps what is typed; the saved value changes only on Save */
  const [text, setText] = useBox(s, (x) => String(x.perDay));
  const typed = latin(text).trim();
  const n = /^\d{1,6}$/.test(typed) ? Number(typed) : NaN;
  const ok = Number.isInteger(n) && n >= 1 && n <= LIMITS.noticesPerDayMax;
  return (
    <Section
      title={t("Customer notifications", "إشعارات العملاء")}
      sub={t(
        "The emails a store's customers get after each step of their order. Off here: merchants don't see it and it is never sent. On: each merchant still chooses for his own store.",
        "الرسائل التي تصل عملاء المتجر بعد كل خطوة في طلبهم. إن أوقفتها هنا: لا يراها التجار ولا تُرسل أبدًا. وإن فعّلتها: يختار كل تاجر لمتجره.",
      )}
      info={s.info}
      state={s.state}
      button={s.button} unsaved={s.unsaved} onLoad={s.load}
      /* a number that fails the rules is still sent (NaN goes as null), so the server refuses it and the card says so */
      onSave={() => void s.save({ ...s.value, perDay: ok ? n : NaN })}
    >
      {(Object.keys(NOTICE_NAMES) as (keyof typeof NOTICE_NAMES)[]).map((k) => (
        <SwitchRow key={k} id={`notice-${k}`} on={s.value[k]} onChange={(v) => s.setValue({ ...s.value, [k]: v })} title={t(NOTICE_NAMES[k][0], NOTICE_NAMES[k][1])} sub={t(NOTICE_NAMES[k][2], NOTICE_NAMES[k][3])} />
      ))}
      <div>
        <label htmlFor="notices-per-day" className="mb-1 block text-xs font-semibold text-muted">{t("Most emails one store sends in a day", "أكثر عدد من هذه الرسائل يرسله متجر واحد في اليوم")}</label>
        <input
          id="notices-per-day"
          dir="ltr"
          type="text"
          inputMode="numeric"
          maxLength={6}
          className={`${field} w-32`}
          value={text}
          aria-invalid={!ok}
          aria-describedby={ok ? undefined : "notices-per-day-bad"}
          onChange={(x) => setText(x.target.value)}
        />
        {!ok && <p id="notices-per-day-bad" className="mt-1 text-xs text-red-600">{t(`A whole number from 1 to ${LIMITS.noticesPerDayMax.toLocaleString("en")}.`, `عدد صحيح من 1 إلى ${LIMITS.noticesPerDayMax.toLocaleString("en")}.`)}</p>}
        <p className="mt-1 text-xs text-muted">{t("A sample value: past it, that day's order emails of the store aren't sent.", "قيمة مبدئية: بعدها لا تُرسل رسائل الطلبات لذلك المتجر في ذلك اليوم.")}</p>
      </div>
    </Section>
  );
}

/* Whether store campaigns count who opened them and who pressed their button (server/campaigns.ts) */
function CampaignTracking({ e }: { e: Entry<"campaign_tracking"> }) {
  const t = useT();
  const s = useSaver("campaign_tracking", e);
  return (
    <Section
      title={t("Campaign opens and clicks", "فتح الحملات والنقر عليها")}
      sub={t(
        "Store campaigns show how many readers opened them and pressed their button (counts only, never who). Off: campaigns started from now carry no counting, and merchants see no Opened / Clicked numbers.",
        "تُظهر حملات المتاجر كم قارئًا فتحها وضغط زرّها (أعداد فقط، دون أسماء). إن أوقفته: لا تحمل الحملات التي تبدأ بعدها أي عدّ، ولا يرى التجار أرقام الفتح والنقر.",
      )}
      info={s.info}
      state={s.state}
      button={s.button} unsaved={s.unsaved} onLoad={s.load}
      onSave={() => void s.save()}
    >
      <SwitchRow
        id="campaign-tracking"
        on={s.value.on}
        onChange={(v) => s.setValue({ on: v })}
        title={t("Count opens and clicks", "عدّ الفتح والنقر")}
        sub={t("Each campaign email carries an invisible picture and sends its button through Bastah.", "تحمل كل رسالة حملة صورة غير مرئية، ويمرّ زرّها عبر بسطة.")}
      />
    </Section>
  );
}

/* The merchant Reports page's newer parts (components/Reports.tsx), each on or off for every store. Off: the merchant
   doesn't see it, and the server refuses it (GET /api/visits leaves out the visits by hour; PUT /api/store keeps no
   saved report list) */
function ReportsSwitches({ e }: { e: Entry<"reports_features"> }) {
  const t = useT();
  const s = useSaver("reports_features", e);
  const rows: { k: keyof PlatformSettings["reports_features"]; name: string; sub: string }[] = [
    {
      k: "activity",
      name: t("Your store's activity", "نشاط متجرك"),
      sub: t("The calendar and busiest times of orders, sales and visits.", "تقويم الطلبات والمبيعات والزيارات وأوقات الذروة."),
    },
    {
      k: "files",
      name: t("Create and manage reports", "إنشاء التقارير وإدارتها"),
      sub: t("Reports the merchant downloads as Excel (CSV) or PDF, kept to download again.", "تقارير ينزّلها التاجر بصيغة Excel (CSV) أو PDF، وتُحفظ لتنزيلها مرة أخرى."),
    },
  ];
  return (
    <Section
      title={t("Merchant reports", "تقارير التاجر")}
      sub={t("Switch a part of the merchants' Reports page on or off for every store.", "شغّل جزءًا من صفحة تقارير التاجر أو أوقفه لكل المتاجر.")}
      info={s.info}
      state={s.state}
      button={s.button} unsaved={s.unsaved} onLoad={s.load}
      onSave={() => void s.save()}
    >
      {rows.map(({ k, name, sub }) => {
        const on = s.value[k];
        return (
          <div key={k} className={`flex items-center gap-3 rounded-2xl p-4 ring-1 transition ${on ? "bg-card ring-primary/40" : "bg-soft/60 ring-fg/10"}`}>
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{name}</p>
              <p className="text-xs text-muted">{sub}</p>
              <p className={`mt-1 text-xs font-semibold ${on ? "text-success" : "text-muted"}`}>{on ? t("On", "مفعّل") : t("Off", "متوقف")}</p>
            </div>
            {/* PARITY: use GlassSwitch */}
            <button
              type="button"
              role="switch"
              aria-checked={on}
              aria-label={name}
              onClick={() => s.setValue({ ...s.value, [k]: !on })}
              className={`relative h-6 w-11 shrink-0 rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${on ? "bg-ink" : "bg-fg/20"}`}
            >
              <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "start-[1.375rem]" : "start-0.5"}`} />
            </button>
          </div>
        );
      })}
    </Section>
  );
}
