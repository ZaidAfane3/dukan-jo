"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Lang } from "../content";
import { DashModal } from "../DashModal";

/* How long the notice stays before it can be closed (owner, 16 Dec 2026: "timed 4 seconds before he can close it") */
const WAIT_SECONDS = 4;

const words = {
  ar: {
    title: "إضافة اللغة الإنجليزية",
    body: "سيظهر زر اللغة في متجرك. عليك كتابة النصوص بالإنجليزية بنفسك ليكون متجرك مترجماً بشكل صحيح، فنحن لا نترجم تلقائياً.",
    ok: "حسناً",
    close: "إغلاق",
  },
  en: {
    title: "Adding English",
    body: "A language button will appear on your store. You need to write the English texts yourself so your store is translated properly: we don't translate automatically.",
    ok: "OK",
    close: "Close",
  },
};

/** What turning on his store's English means (components/storeEnglish.ts): the language button shows, and the English
    texts are his to write. It can't be closed for its first 4 seconds (the OK button counts down; Escape, a press outside
    and the close button do nothing until then). The switch is already on: closing it changes nothing. */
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
    </DashModal>,
    document.body,
  );
}
