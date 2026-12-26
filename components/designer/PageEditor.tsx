"use client";

import { useEffect, useRef, useState } from "react";
import type { Lang } from "../content";
import { editLocked } from "../demoSandbox";
import { load as loadPages, savePages } from "../infoPagesStore";
import { formattedIn, PAGE_TITLE_MAX, SAME_NAME_WORDS, sameNamePage, TITLE_SIGNS_WORDS, titleHasDroppedSigns, typedPageTitle, type InfoPage } from "../InfoPages";
import { legalOf } from "../diwan/platformSettings";
import { Field, input, Toggle } from "./controls";
import { pageLinksNote } from "./PageLink";

/* Editing a page of the store (an info page) inside the designer. What he types goes into the designer's draft (the
   designer's Save puts it on the store, like the rest of the design: infoPagesStore.ts setDesignerPages), and the preview
   shows the page as he writes it. */

const words = {
  en: { back: "Back to the home page", editing: "Editing the page", title: "Page title", noTitle: "Write a title: without one, English visitors don't see this page's link.", noTitleAr: "Write a title: without one, your customers don't see this page's link.", content: "Page text (Optional)", published: "Published", footer: "Show the page link in the footer", delete: "Delete this page", ask: "Delete this page? It leaves your store when you save.", yes: "Yes, delete", cancel: "Cancel", demo: "Pages cannot be changed in the demo", missing: "This page was deleted", rich: "This page's text was written in the Info pages editor (with its formatting bar), so it is edited there.", auto: "This policy follows Bastah's automated template, so its text is edited on the Info pages screen.", open: "Open in Info pages" },
  ar: { back: "العودة إلى الصفحة الرئيسية", editing: "تعديل الصفحة", title: "عنوان الصفحة", noTitle: "اكتب عنوانًا: بدونه لا يرى زوار المتجر بالعربية رابط هذه الصفحة.", noTitleAr: "اكتب عنوانًا: بدونه لا يرى عملاؤك رابط هذه الصفحة.", content: "نص الصفحة (اختياري)", published: "منشورة", footer: "عرض رابط الصفحة في التذييل", delete: "حذف هذه الصفحة", ask: "هل تريد حذف هذه الصفحة؟ تُحذف من متجرك عند الحفظ.", yes: "نعم، احذف", cancel: "إلغاء", demo: "لا يمكن تغيير الصفحات في النسخة التجريبية", missing: "تم حذف هذه الصفحة", rich: "كُتب نص هذه الصفحة في محرر الصفحات التعريفية (بشريط التنسيق)، لذلك يُعدَّل هناك.", auto: "هذه السياسة تتبع قالب بسطة التلقائي، لذلك يُعدَّل نصها في الصفحات التعريفية.", open: "فتح في الصفحات التعريفية" },
};

export function PageEditor({ lang, textLang: tl = lang, id, version, links, onBack, onChanged, onDelete }: { lang: Lang; /* the language of the texts the boxes write, when not the designer's (an Arabic-only store in the English designer: decision #10) */ textLang?: Lang; id: number; /* changes when the pages change (an edit, undo) */ version: number; /* the words of the links that lead to this page */ links: string[]; onBack: () => void; onChanged: () => void; onDelete: () => void }) {
  const w = words[lang];
  const [page, setPage] = useState<InfoPage | null>(null);
  const [asking, setAsking] = useState(false);
  const locked = editLocked();

  useEffect(() => {
    setPage(loadPages().find((p) => p.id === id) ?? null);
  }, [id, version]);
  useEffect(() => setAsking(false), [id]);
  /* the question opens at the end of the panel: brought fully into sight (the links it names and its buttons), above the
     notes under the panel (the two-languages note) */
  const askBox = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (asking) askBox.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [asking]);

  /* Saves the whole list with this page changed, and tells the preview */
  const save = (patch: Partial<InfoPage>) => {
    if (locked || !page) return;
    const next = { ...page, ...patch };
    setPage(next);
    savePages(loadPages().map((p) => (p.id === id ? next : p)));
    onChanged();
  };

  const remove = () => {
    if (locked) return;
    onDelete();
    onBack();
  };

  return (
    <div>
      <div className="flex items-center gap-3 border-b border-fg/10 px-4 py-3">
        <button type="button" onClick={onBack} aria-label={w.back} title={w.back} className="grid h-8 w-8 place-items-center rounded-lg text-muted transition hover:bg-fg/10 hover:text-fg">
          <svg viewBox="0 0 24 24" className="h-5 w-5 rtl:rotate-180" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M19 12H5M11 6l-6 6 6 6" /></svg>
        </button>
        <div>
          <p className="text-xs text-muted">{w.editing}</p>
          <p className="font-bold text-black">{page ? page.title[tl] || page.title[tl === "ar" ? "en" : "ar"] : w.missing}</p>
        </div>
      </div>
      {page && (
        <div className="space-y-4 p-4">
          {locked && <p className="rounded-xl bg-lavender-wash px-4 py-3 text-xs text-primary">{w.demo}</p>}
          {/* a page written with the formatting bar, or an automated policy, keeps its text in the info pages' own editor
              (components/InfoPages.tsx): this plain box would change the plain copy while the store shows the formatted one */}
          {formattedIn(page, tl) ? (
            <p className="rounded-xl bg-soft px-4 py-3 text-xs leading-relaxed text-muted">
              {/* only an automated policy follows Bastah's template; his own page with formatting is his own text (pages test,
                  18 Dec 2026: his own page was called a Bastah template) */}
              {page.auto ? w.auto : w.rich}{" "}
              <a href={`${legalOf(page) || page.pol ? "/pages" : "/pages/mine"}?open=${page.id}`} className="font-semibold text-fg underline underline-offset-2">{w.open}</a>
            </p>
          ) : (
            <>
              <Field label={w.title}>
                <input disabled={locked} value={page.title[tl]} onChange={(e) => {
                    /* the Info pages editor's own guard: one more letter at the limit is not taken, a longer paste ends at its last whole word */
                    const kept = typedPageTitle(e.target.value, page.title[tl] ?? "");
                    if (kept !== null) save({ title: { ...page.title, [tl]: kept } });
                  }} className={`${input} h-11`} />
                {/* the same limit and count as the Info pages editor (InfoPages.tsx PAGE_TITLE_MAX) */}
                <span dir="ltr" className={`mt-1 block text-end text-[11px] tabular-nums ${(page.title[tl] ?? "").length >= PAGE_TITLE_MAX ? "font-semibold text-amber-700" : "text-muted"}`}>{`${(page.title[tl] ?? "").length}/${PAGE_TITLE_MAX}`}</span>
                {titleHasDroppedSigns(page.title[tl] ?? "") && <span role="status" className="mt-1 block text-xs font-semibold text-amber-800">{TITLE_SIGNS_WORDS[lang]}</span>}
                {/* a page with no title in this language has no link in the store in it (useStoreData), never the other language's */}
                {!page.title[tl]?.trim() && <span className="mt-1 block text-xs font-semibold text-rose-600">{tl === lang ? w.noTitle : w.noTitleAr}</span>}
                {sameNamePage(loadPages(), page.id, tl, page.title[tl] ?? "") && <span role="status" className="mt-1 block text-xs font-semibold text-amber-800">{SAME_NAME_WORDS[lang]}</span>}
              </Field>
              <Field label={w.content}>
                <textarea disabled={locked} value={page.content[tl]} onChange={(e) => save({ content: { ...page.content, [tl]: e.target.value } })} rows={12} maxLength={4000} className={`${input} resize-y py-3`} />
              </Field>
            </>
          )}
          <Toggle on={page.published} onChange={(published) => save({ published })} label={w.published} />
          <Toggle on={page.footer} onChange={(footer) => save({ footer })} label={w.footer} />

          <div className="border-t border-fg/10 pt-4">
            {asking ? (
              <div ref={askBox} className="scroll-mb-3 rounded-xl bg-rose-500/10 p-3">
                <p className="text-sm text-rose-700">{w.ask}</p>
                {links.length > 0 && <p className="mt-1 text-xs text-rose-700">{pageLinksNote(lang, links)}</p>}
                <div className="mt-3 flex gap-2">
                  <button type="button" onClick={remove} className="h-10 rounded-xl bg-rose-600 px-5 text-sm font-semibold text-white transition hover:bg-rose-700">{w.yes}</button>
                  <button type="button" onClick={() => setAsking(false)} className="h-10 rounded-xl border border-fg/20 px-5 text-sm font-semibold transition hover:bg-soft">{w.cancel}</button>
                </div>
              </div>
            ) : (
              <button type="button" disabled={locked} onClick={() => setAsking(true)} className="flex h-11 w-full items-center justify-center rounded-xl border border-rose-500/50 text-sm font-semibold text-rose-600 transition hover:bg-rose-500/10 disabled:opacity-40">{w.delete}</button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
