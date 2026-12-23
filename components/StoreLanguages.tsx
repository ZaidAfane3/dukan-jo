"use client";

import { useId, useState } from "react";
import { createPortal } from "react-dom";
import type { Lang } from "./content";
import { DashModal } from "./DashModal";
import { DkIcon } from "./dash/Icon";
import { toast } from "./dash/Toast";
import { demoOffText, useDemo } from "./demoSandbox";
import { usePublicSettings } from "./platformPublic";
import { sendNow } from "./serverSync";
import type { StoreLanguage } from "./storeEnglish";
import { saveMyStoreLanguage, useStoreLanguage } from "./storefront/storeLanguageNow";

const words = {
  ar: {
    row: "تفعيل لغات المتجر",
    askTitle: { en: "هل تريد تفعيل الإنجليزية لمتجرك؟", ar: "هل تريد تفعيل العربية لمتجرك؟" } as Record<Lang, string>,
    askBody: {
      en: "سيظهر في متجرك زر لتغيير اللغة، وتكتب نصوصك بالإنجليزية أيضًا. ما لم تكتبه بعد، نضع عليه علامة في لوحة التحكم. نحن لا نترجم تلقائيًا.",
      ar: "سيظهر في متجرك زر لتغيير اللغة، وتكتب نصوصك بالعربية أيضًا. ما لم تكتبه بعد، نضع عليه علامة في لوحة التحكم. نحن لا نترجم تلقائيًا.",
    } as Record<Lang, string>,
    yes: { en: "نعم، فعّل الإنجليزية", ar: "نعم، فعّل العربية" } as Record<Lang, string>,
    no: "ليس الآن",
    offTitle: "متجرك بلغتين. أي لغة تُبقي؟",
    offBody: "تختفي اللغة الأخرى عن عملائك، ويبقى كل ما كتبته بها محفوظًا إن فعّلتها من جديد.",
    keep: { ar: "العربية فقط", en: "الإنجليزية فقط" } as Record<Lang, string>,
    both: "أبقِ اللغتين",
    done: { ar: "متجرك الآن بالعربية فقط", en: "متجرك الآن بالإنجليزية فقط", both: "متجرك الآن بالعربية والإنجليزية" } as Record<StoreLanguage, string>,
    failed: "لم تُحفظ اللغة. حاول مرة أخرى.",
    close: "إغلاق",
  },
  en: {
    row: "Store languages",
    askTitle: { en: "Turn on English for your store?", ar: "Turn on Arabic for your store?" } as Record<Lang, string>,
    askBody: {
      en: "Your store gets a button to change the language, and you write your texts in English too. The dashboard marks what is not written yet. We don't translate automatically.",
      ar: "Your store gets a button to change the language, and you write your texts in Arabic too. The dashboard marks what is not written yet. We don't translate automatically.",
    } as Record<Lang, string>,
    yes: { en: "Yes, turn on English", ar: "Yes, turn on Arabic" } as Record<Lang, string>,
    no: "Not now",
    offTitle: "Your store is in two languages. Which one stays?",
    offBody: "Customers stop seeing the other one. Everything you wrote in it is kept in case you turn it on again.",
    keep: { ar: "Arabic only", en: "English only" } as Record<Lang, string>,
    both: "Keep both",
    done: { ar: "Your store is now in Arabic only", en: "Your store is now in English only", both: "Your store is now in Arabic and English" } as Record<StoreLanguage, string>,
    failed: "The language was not saved. Try again.",
    close: "Close",
  },
};

/** The account menu's «تفعيل لغات المتجر» / "Store languages" row (owner, 22 Dec 2026): a switch that asks before it turns
    on the language his store does not have yet, English for an Arabic store and Arabic for an English one. On (both
    languages), it asks which one stays. The same choice as «لغة المتجر» in the setup and the designer (storeEnglish.ts).
    `row` goes in the menu; `dialog` outside it, since the menu closes. No row while Diwan has the choice off. */
export function useStoreLanguagesRow(lang: Lang, closeMenu: () => void): { row: React.ReactNode; dialog: React.ReactNode } {
  const w = words[lang];
  const id = useId();
  const tour = useDemo();
  const allowed = usePublicSettings().store_english.on;
  const now = useStoreLanguage();
  const [asking, setAsking] = useState(false);
  const on = now === "both";
  const next: Lang = now === "en" ? "ar" : "en";

  const choose = (l: StoreLanguage) => {
    setAsking(false);
    if (!saveMyStoreLanguage(l)) {
      toast({ title: w.failed, key: "store-languages" });
      return;
    }
    /* a send that did not go through is said by SaveNotice.tsx */
    void sendNow({ linkAside: true }).then((r) => r === "ok" && toast({ title: w.done[l], key: "store-languages" }));
  };

  const row = allowed ? (
    <button
      type="button"
      role="menuitemcheckbox"
      aria-checked={on}
      disabled={tour}
      title={tour ? demoOffText(lang) : undefined}
      className={`dk-row dk-lang ${tour ? "is-off" : ""}`}
      onClick={() => {
        closeMenu();
        setAsking(true);
      }}
    >
      <span>
        <DkIcon name="store" size={20} />
        {w.row}
      </span>
      <i aria-hidden dir="ltr" className={`flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition ${on ? "justify-end bg-ink" : "justify-start bg-fg/20"}`}>
        <i className="h-4 w-4 rounded-full bg-white shadow" />
      </i>
    </button>
  ) : null;

  const main = "min-h-11 rounded-full bg-ink px-5 text-sm font-bold text-onink transition hover:bg-deep";
  const quiet = "min-h-11 rounded-full border border-fg/20 px-5 text-sm font-semibold transition hover:bg-soft";
  const dialog =
    asking && typeof document !== "undefined"
      ? createPortal(
          <DashModal
            title={on ? w.offTitle : w.askTitle[next]}
            labelId={`${id}-title`}
            closeLabel={w.close}
            onClose={() => setAsking(false)}
            footer={
              on ? (
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => choose("ar")} className={quiet}>{w.keep.ar}</button>
                  <button type="button" onClick={() => choose("en")} className={quiet}>{w.keep.en}</button>
                  <button type="button" onClick={() => setAsking(false)} className={main}>{w.both}</button>
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => choose("both")} className={main}>{w.yes[next]}</button>
                  <button type="button" onClick={() => setAsking(false)} className={quiet}>{w.no}</button>
                </div>
              )
            }
          >
            <p className="text-sm leading-relaxed text-muted">{on ? w.offBody : w.askBody[next]}</p>
          </DashModal>,
          document.body,
        )
      : null;
  return { row, dialog };
}
