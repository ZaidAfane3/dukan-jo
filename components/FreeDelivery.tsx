"use client";

import { useEffect, useState } from "react";
import { brandName, content } from "./content";
import { DashboardBar } from "./DashboardBar";
import { money, typedMoney } from "./records";
import { loadFreeDelivery, saveFreeDelivery } from "./freeDeliveryStore";
import { jod, usePublicSettings } from "./platformPublic";
import { usePrefs } from "./Prefs";
import { RequiredMark } from "./Required";
import { dropUndos, offerUndo, valueUndo } from "./undo";
import type { FreeDelivery as Offer } from "./freeDeliveryStore";
import { usePageTitle } from "./pageTitle";
import { sendNow } from "./serverSync";
import { StatefulButton, useSaveState } from "./StatefulButton";

const copy = {
  en: {
    title: "Free delivery",
    sub: "Give customers free delivery automatically when their order reaches an amount you choose. It encourages bigger baskets.",
    on: "Turn on free delivery",
    min: "Free delivery for orders above",
    cur: "JOD",
    hint: "The amount is counted after any coupon discount. Orders below it pay the normal delivery price.",
    preview: (n: string) => `Customers will see: "Free delivery on orders above ${n} JOD", and a reminder of how much is left to add.`,
    off: "It is off. Customers always pay the normal delivery price.",
    save: "Save",
    saved: "Saved",
    err: "Enter an amount above zero.",
    /* fee: Dukkan Ship's price per order, as Dukkan's staff set it in Diwan */
    shipNote: (fee: string) => `If you deliver with Dukkan Ship, the delivery fee (${fee}) of each free-delivery order is paid by you: it is deducted from the order amount that is paid out to you. The customer pays nothing for delivery.`,
    /* the same note while Dukkan Ship costs nothing (its price set to 0 in Diwan) */
    shipFreeNote: "Dukkan Ship is free right now, so a free-delivery order costs you nothing for delivery either.",
    /* the undo note at the bottom (UndoToast.tsx) */
    undoOn: "Free delivery turned on",
    undoOff: "Free delivery turned off",
    undoMin: (n: string) => `Free delivery minimum changed to ${n} JOD`,
  },
  ar: {
    title: "التوصيل المجاني",
    sub: "امنح عملاءك توصيلًا مجانيًا تلقائيًا عندما يبلغ طلبهم مبلغًا تحدّده. وهذا يشجّعهم على شراء المزيد.",
    on: "تفعيل التوصيل المجاني",
    min: "توصيل مجاني للطلبات التي تزيد عن",
    cur: "د.أ",
    hint: "يُحسب المبلغ بعد خصم الكوبون إن وُجد. الطلبات الأقل منه تدفع سعر التوصيل المعتاد.",
    preview: (n: string) => `سيرى العملاء: «توصيل مجاني للطلبات فوق ${n} د.أ»، مع تذكير بالمبلغ المتبقي للوصول إليه.`,
    off: "الخيار متوقف. يدفع العملاء دائمًا سعر التوصيل المعتاد.",
    save: "حفظ",
    saved: "تم الحفظ",
    err: "أدخل مبلغًا أكبر من صفر.",
    shipNote: (fee: string) => `إذا كنت توصّل عبر شحن دكان، فإن رسوم التوصيل (${fee}) لكل طلب مشمول بالتوصيل المجاني يتحمّلها المتجر: تُخصم من مبلغ الطلب المستحق لك، ولا يدفع العميل أي رسوم توصيل.`,
    shipFreeNote: "شحن دكان مجاني حاليًا، لذلك لا يكلّفك الطلب المشمول بالتوصيل المجاني أي رسوم توصيل أيضًا.",
    undoOn: "فُعّل التوصيل المجاني",
    undoOff: "أُوقف التوصيل المجاني",
    undoMin: (n: string) => `تغيّر الحد الأدنى للتوصيل المجاني إلى ${n} د.أ`,
  },
};

const card = "rounded-2xl bg-card shadow-sm ring-1 ring-fg/10";
const field =
  "w-full rounded-xl border border-fg/15 bg-card px-4 text-sm outline-none transition placeholder:text-muted/70 focus:border-primary focus:ring-2 focus:ring-primary/25";

export function FreeDelivery() {
  const { lang } = usePrefs();
  const c = copy[lang];
  const ship = usePublicSettings().dukkan_ship;
  const [on, setOn] = useState(false);
  const [min, setMin] = useState("25");
  /* the Save button shows the save reaching the server (StatefulButton.tsx) */
  const saving = useSaveState();
  const [error, setError] = useState(false);

  usePageTitle(`${brandName(lang)} | ${c.title}`);

  useEffect(() => {
    const v = loadFreeDelivery();
    setOn(v.on);
    setMin(String(v.min));
  }, []);
  /* only this page shows the offer: its undo goes when it closes */
  useEffect(() => () => dropUndos("free-delivery"), []);

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    /* The amount is needed only while the offer is on; switched off, the last good amount is kept */
    const n = money(min);
    const good = n !== null && n > 0;
    if (on && !good) return setError(true);
    setError(false);
    const before = loadFreeDelivery();
    const after: Offer = { on, min: good ? n : before.min };
    /* not even kept in this browser (its storage is full): the button says so */
    if (!saveFreeDelivery(after)) saving.finish(false);
    else {
      void saving.run(async () => (await sendNow()) === "ok");
      /* an Undo puts the offer back as it was, unless it was saved again since (another tab) */
      const undo = valueUndo({
        before,
        after: loadFreeDelivery(),
        now: loadFreeDelivery,
        put: (v) => {
          if (!saveFreeDelivery(v)) return false;
          setOn(v.on);
          setMin(String(v.min));
          setError(false);
        },
      });
      if (undo) offerUndo({ scope: "free-delivery", label: (l) => (before.on !== after.on ? (after.on ? copy[l].undoOn : copy[l].undoOff) : copy[l].undoMin(String(after.min))), undo });
    }
  };

  return (
    <div className="dash min-h-screen bg-page">
      <DashboardBar active="marketing" subtabs={[c.title]} activeSub={0} />
      <main data-lang-fade className="mx-auto max-w-[1720px] space-y-5 px-5 py-8 md:px-10">
        <form onSubmit={save} noValidate className={`${card} max-w-2xl p-5 sm:p-7`}>
          <h1 className="text-lg font-extrabold">{c.title}</h1>
          <p className="mt-1 text-sm text-muted">{c.sub}</p>

          <label className="mt-6 flex cursor-pointer items-center justify-between gap-4">
            <span className="text-sm font-semibold">{c.on}</span>
            <input type="checkbox" role="switch" checked={on} onChange={(e) => setOn(e.target.checked)} className="peer sr-only" />
            <span aria-hidden dir="ltr" className="relative h-6 w-11 shrink-0 rounded-full bg-fg/20 transition-colors peer-checked:bg-primary peer-focus-visible:ring-2 peer-focus-visible:ring-primary/40 peer-checked:[&>span]:left-[22px]">
              <span className="absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all" />
            </span>
          </label>

          <div className={`mt-5 transition-opacity ${on ? "" : "pointer-events-none opacity-40"}`}>
            <label htmlFor="fd-min" className="mb-2 block text-sm font-semibold">{c.min} ({c.cur}){on && <RequiredMark />}</label>
            <input id="fd-min" dir="ltr" inputMode="decimal" value={min} onChange={(e) => { setMin(typedMoney(e.target.value, 3)); setError(false); }} maxLength={8} disabled={!on} className={`${field} h-11 max-w-[12rem] text-start`} />
            {error ? <p className="mt-1.5 text-xs text-rose-600">{c.err}</p> : <p className="mt-1.5 text-xs text-muted">{c.hint}</p>}
          </div>

          <p className="mt-5 rounded-xl bg-primary/10 px-4 py-3 text-sm text-deep dark:text-primary">{on && Number(min) > 0 ? c.preview(min) : c.off}</p>

          <p className="mt-3 rounded-xl border border-fg/10 px-4 py-3 text-xs leading-relaxed text-muted">{ship.price > 0 ? c.shipNote(jod(ship.price, lang)) : c.shipFreeNote}</p>

          <div className="mt-6 flex items-center gap-3">
            <StatefulButton type="submit" state={saving.state} successText={c.saved} className="h-11 rounded-xl bg-ink px-6 text-sm font-semibold text-onink transition hover:bg-deep">{c.save}</StatefulButton>
          </div>
        </form>
      </main>
    </div>
  );
}
