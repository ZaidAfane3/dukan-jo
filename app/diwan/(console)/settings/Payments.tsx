"use client";

import { useState } from "react";
import { LIMITS, PAY_METHODS, THEME_CHECKOUT_CHARGES, type Bi, type PayMethod } from "@/components/diwan/platformSettings";
import { MethodBadge } from "@/components/diwan/shopBits";
import { Badge, field, useApi, useFmt, useT } from "@/components/diwan/ui";
import { PAY_WORDS } from "@/components/orderWords";
import { type Entry, Section, Switch, useSaver } from "./parts";

/* The ways to pay: which are on, their notes and how much each was used */

/* what a note could say, in each language */
const NOTE_EXAMPLES: Partial<Record<PayMethod, Bi>> = {
  cliq: { en: "e.g. CliQ alias: bastah", ar: "مثال: اسم كليك: bastah" },
  cod: { en: "e.g. Cash or card to the courier", ar: "مثال: نقدًا أو بالبطاقة للمندوب" },
};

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

export function Payments({ e }: { e: Entry<"payment_methods"> }) {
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
    <Section title={t("Payment methods", "طرق الدفع")} sub={t("Switch a way to pay on or off; the checkouts offer only the ones on, with the note you write under each.", "شغّل طريقة دفع أو أوقفها؛ صفحات الدفع تعرض المفعّلة فقط، مع الملاحظة التي تكتبها لكل منها.")} s={s} onSave={() => s.save()}>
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
          const name = ((w) => t(w.en, w.ar))(PAY_WORDS[m === "cod" ? "cash" : m]);
          return (
            <div key={m} className={`rounded-2xl p-4 ring-1 transition ${on ? "bg-card ring-primary/40" : "bg-soft/60 ring-fg/10"}`}>
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className={on ? undefined : "opacity-50 grayscale"}><MethodBadge method={m} size={26} className="text-base" /></p>
                  <p className={`text-xs font-semibold ${on ? "text-success" : "text-muted"}`}>{on ? t("On", "مفعّلة") : t("Off", "متوقفة")}</p>
                </div>
                <Switch on={on} label={name} onFlip={() => set(m, { on: !on })} />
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
