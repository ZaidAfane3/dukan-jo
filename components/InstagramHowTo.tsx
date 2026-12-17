"use client";

/* «لا تعرف كيف؟» / "Not sure how?" in the Instagram import (components/InstagramImport.tsx): the owner's recorded how-to
   (switching Instagram to a business account; Downloads/Dukkan-QA/instagram-switch-video) cut into its 9 steps and the
   end card, one animated picture each in public/help (instagram-business-<lang>-<n>.webp, and -<n>-still.webp: one frame
   of it for when it is paused). It plays the steps one after another and stops on the end card (no endless loop);
   pause, play, previous and next let him follow it at his own pace, on a phone too. With reduced motion it starts
   paused. */

import { useEffect, useState } from "react";
import type { Lang } from "./content";

/* how long each part plays (ms): the recording's own timing, the same in both languages */
const PARTS_MS = [1266, 4367, 4467, 866, 3967, 1733, 2734, 4166, 2134, 4766];
const STEPS = PARTS_MS.length - 1;

const words = {
  ar: {
    alt: (n: number) => (n > STEPS ? "تم: أصبح حسابك تجاريًا" : `الخطوة ${n} من ${STEPS} لتحويل حساب إنستغرام إلى حساب تجاري`),
    at: (n: number) => (n > STEPS ? "تم" : `الخطوة ${n} من ${STEPS}`),
    back: "الخطوة السابقة",
    next: "الخطوة التالية",
    pause: "إيقاف مؤقت",
    play: "تشغيل",
    again: "شاهد من البداية",
  },
  en: {
    alt: (n: number) => (n > STEPS ? "Done: your account is now a business account" : `Step ${n} of ${STEPS} of switching Instagram to a business account`),
    at: (n: number) => (n > STEPS ? "Done" : `Step ${n} of ${STEPS}`),
    back: "Previous step",
    next: "Next step",
    pause: "Pause",
    play: "Play",
    again: "Watch from the start",
  },
};

const picture = (lang: Lang, part: number, still: boolean, take: number) =>
  `/help/instagram-business-${lang}-${part + 1}${still ? "-still" : ""}.webp${still ? "" : `?t=${take}`}`;

const Chevron = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="rtl:-scale-x-100">
    <path d="m9 6 6 6-6 6" />
  </svg>
);

export function InstagramHowTo({ lang }: { lang: Lang }) {
  const w = words[lang];
  const [part, setPart] = useState(0);
  const [playing, setPlaying] = useState(() => typeof window === "undefined" || !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  /* each time a part starts playing it gets a new address, so its animation starts from its first frame */
  const [take, setTake] = useState(0);
  const last = PARTS_MS.length - 1;

  useEffect(() => {
    if (!playing) return;
    if (part === last) {
      const t = setTimeout(() => setPlaying(false), PARTS_MS[part]);
      return () => clearTimeout(t);
    }
    /* the next part is fetched while this one plays, so it shows at once */
    const ahead = new Image();
    ahead.src = picture(lang, part + 1, false, take + 1);
    const t = setTimeout(() => {
      setPart(part + 1);
      setTake(take + 1);
    }, PARTS_MS[part]);
    return () => clearTimeout(t);
  }, [playing, part, take, lang, last]);

  /* at the first or last step Back / Next do nothing but stay focusable (aria-disabled, not disabled: a disabled button
     would drop the focus out of the window) */
  const go = (to: number) => {
    if (to < 0 || to > last) return;
    setPart(Math.max(0, Math.min(last, to)));
    setTake((n) => n + 1);
  };
  const toggle = () => {
    if (playing) return setPlaying(false);
    /* play at the end card: from the start again */
    if (part === last) setPart(0);
    setTake((n) => n + 1);
    setPlaying(true);
  };

  return (
    <div className="mt-3">
      {/* eslint-disable-next-line @next/next/no-img-element -- fixed how-to pictures from public/help */}
      <img src={picture(lang, part, !playing, take)} alt={w.alt(part + 1)} width={540} height={960} className="mx-auto block h-auto max-h-[56vh] w-auto rounded-2xl bg-dk-tint" />
      <div className="mt-3 flex items-center justify-center gap-2">
        <button type="button" onClick={() => go(part - 1)} aria-disabled={part === 0} aria-label={w.back} title={w.back} className="grid h-10 w-10 place-items-center rounded-full border border-control bg-card text-fg transition hover:bg-page aria-disabled:cursor-default aria-disabled:opacity-40 aria-disabled:hover:bg-card">
          <span className="rotate-180"><Chevron /></span>
        </button>
        <button type="button" onClick={toggle} aria-label={playing ? w.pause : part === last ? w.again : w.play} title={playing ? w.pause : part === last ? w.again : w.play} className="grid h-11 w-11 place-items-center rounded-full bg-ink text-onink transition hover:bg-deep">
          {playing ? (
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg>
          ) : (
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z" /></svg>
          )}
        </button>
        <button type="button" onClick={() => go(part + 1)} aria-disabled={part === last} aria-label={w.next} title={w.next} className="grid h-10 w-10 place-items-center rounded-full border border-control bg-card text-fg transition hover:bg-page aria-disabled:cursor-default aria-disabled:opacity-40 aria-disabled:hover:bg-card">
          <Chevron />
        </button>
      </div>
      <p aria-live="polite" className="mt-1.5 text-center text-xs font-semibold text-muted">{w.at(part + 1)}</p>
    </div>
  );
}
