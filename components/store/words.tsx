"use client";

import type { Lang } from "../content";
import type { Outcome } from "./backend";
import type { Kind } from "./kinds";
import { reload } from "./memory";

/** Why a change was not kept, under the form or in a toast. His words stay where he typed them. */
export const notKept: Record<Lang, Record<Exclude<Outcome["result"], "ok">, string>> = {
  en: {
    changed: "This was changed somewhere else. Check it, then save again.",
    refused: "Couldn't save. Try again.",
    offline: "No internet. Nothing was saved.",
    failed: "Couldn't save. Try again.",
  },
  ar: {
    changed: "تغيّر هذا من مكان آخر. راجعه ثم احفظ مجددًا.",
    refused: "تعذّر الحفظ. حاول مرة أخرى.",
    offline: "لا يوجد اتصال بالإنترنت، ولم يُحفظ شيء.",
    failed: "تعذّر الحفظ. حاول مرة أخرى.",
  },
};

const words = {
  en: { failed: "This couldn't be loaded. Check your connection.", retry: "Try again" },
  ar: { failed: "تعذّر التحميل. تحقق من الاتصال.", retry: "حاول مرة أخرى" },
};

/** In the place of a value that could not be read (memory.ts "failed"). `kinds`: what its button asks for, else all that
    this page has asked for. */
export function KindFailed({ lang, kinds, className = "" }: { lang: Lang; kinds?: readonly Kind[]; className?: string }) {
  const w = words[lang];
  return (
    <p role="alert" className={`text-sm text-muted ${className}`}>
      {w.failed}{" "}
      <button type="button" onClick={() => void reload(kinds)} className="font-semibold text-primary hover:underline">{w.retry}</button>
    </p>
  );
}
