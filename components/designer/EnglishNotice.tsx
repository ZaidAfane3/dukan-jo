"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Lang } from "../content";
import { DashModal } from "../DashModal";

/* How long the notice stays before it can be closed (owner, 16 Dec 2026: "timed 4 seconds before he can close it") */
const WAIT_SECONDS = 4;

const words = {
  ar: {
    title: "متجرك بلغتين",
    body: "اخترت العربية والإنجليزية، فاكتب كل نص في النماذج باللغتين: وصف المتجر والتصنيفات والألوان والصفحات ونصوص التصميم والرسائل لعملائك، ليُقرأ متجرك جيدًا بكل لغة. نحن لا نترجم تلقائيًا.",
    button: "ويظهر في متجرك زر لتغيير اللغة.",
    ok: "حسنًا",
    close: "إغلاق",
  },
  en: {
    title: "Your store is in two languages",
    body: "You chose Arabic and English, so fill in every text in the forms in both languages: the store description, categories, colours, pages, design texts and your messages to customers, so your store reads well in each. We don't translate automatically.",
    button: "A language button will show on your store.",
    ok: "OK",
    close: "Close",
  },
};

/** What choosing both languages as his «لغة المتجر» / "Store language" means (components/storeEnglish.ts; the setup's Store
    identity step and the designer's): every form asks his store's words in both languages and they are his to write, and
    the language button shows. It can't be closed for its first 4 seconds (owner, 16 Dec 2026: the OK button counts down;
    Escape, a press outside and the close button do nothing until then). The choice is already made: closing it changes
    nothing. */
export function EnglishNotice({ lang, onClose }: { lang: Lang; onClose: () => void }) {
  const w = words[lang];
  const id = useId();
  const [left, setLeft] = useState(WAIT_SECONDS);
  const ok = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (left <= 0) {
      ok.current?.focus();
      return;
    }
    const t = window.setTimeout(() => setLeft((n) => n - 1), 1000);
    return () => window.clearTimeout(t);
  }, [left]);
  const locked = left > 0;
  return createPortal(
    <DashModal
      title={w.title}
      labelId={`${id}-title`}
      closeLabel={w.close}
      onClose={onClose}
      locked={locked}
      footer={
        <button
          ref={ok}
          type="button"
          onClick={onClose}
          disabled={locked}
          aria-live="polite"
          className="ms-auto inline-flex h-11 min-w-28 items-center justify-center rounded-xl bg-ink px-5 text-sm font-bold text-onink transition hover:bg-deep disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-ink"
        >
          {locked ? `${w.ok} (${left})` : w.ok}
        </button>
      }
    >
      <p className="text-sm leading-relaxed">{w.body}</p>
      <p className="mt-2 text-sm leading-relaxed text-muted">{w.button}</p>
    </DashModal>,
    document.body,
  );
}
