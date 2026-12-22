"use client";

/* «لا تعرف كيف؟» / "Not sure how?" in the Instagram import (components/InstagramImport.tsx): the owner's recorded how-to
   (switching Instagram to a business account; Downloads/Dukkan-QA/instagram-switch-video) cut into its 9 steps and the
   end card, one animated picture each in public/help (instagram-business-<lang>-<n>.webp, and -<n>-still.webp: one frame
   of it for when it is paused). It plays the steps one after another and stops on the end card (no endless loop);
   pause, play, previous and next let him follow it at his own pace, on a phone too. With reduced motion it starts
   paused. A button at the window's top left (its X is at the right) switches the phone alone to the other language, the window's words stay
   (owner, 22 Dec 2026), and opens the phone as a big page (`big`, held by the window); pressing the phone does that too. */

import { useEffect, useState } from "react";
import type { Lang } from "./content";

/* how long each part plays (ms), the same in both languages: the pictures' own length. The recording was too fast to
   follow (owner, 22 Dec 2026), so it runs 1.6 times slower and each part's last picture stays 1.2 s more. */
const PARTS_MS = [3226, 8187, 8347, 2586, 7547, 3973, 5574, 7866, 4614, 8826];
/* raised when the pictures change, so no browser keeps the old ones */
const PICTURES = 2;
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
    phone: "اعرض الهاتف بالإنجليزية",
    phoneBack: "اعرض الهاتف بالعربية",
    big: "تكبير الهاتف",
    small: "تصغير الهاتف",
  },
  en: {
    alt: (n: number) => (n > STEPS ? "Done: your account is now a business account" : `Step ${n} of ${STEPS} of switching Instagram to a business account`),
    at: (n: number) => (n > STEPS ? "Done" : `Step ${n} of ${STEPS}`),
    back: "Previous step",
    next: "Next step",
    pause: "Pause",
    play: "Play",
    again: "Watch from the start",
    phone: "Show the phone in Arabic",
    phoneBack: "Show the phone in English",
    big: "Make the phone bigger",
    small: "Make the phone smaller",
  },
};

const picture = (lang: Lang, part: number, still: boolean, take: number) =>
  `/help/instagram-business-${lang}-${part + 1}${still ? "-still" : ""}.webp?v=${PICTURES}${still ? "" : `&t=${take}`}`;

const Chevron = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="rtl:-scale-x-100">
    <path d="m9 6 6 6-6 6" />
  </svg>
);

export function InstagramHowTo({ lang, big, setBig }: { lang: Lang; big: boolean; setBig: (v: boolean) => void }) {
  const w = words[lang];
  const [phone, setPhone] = useState<Lang>(lang);
  const other: Lang = phone === "ar" ? "en" : "ar";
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
    ahead.src = picture(phone, part + 1, false, take + 1);
    const t = setTimeout(() => {
      setPart(part + 1);
      setTake(take + 1);
    }, PARTS_MS[part]);
    return () => clearTimeout(t);
  }, [playing, part, take, phone, last]);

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
    <div className="ig-how mt-3">
      <button
        type="button"
        lang={other}
        onClick={() => {
          setPhone(other);
          /* the step he is on plays again from its start, in the other language */
          setTake((n) => n + 1);
          setBig(true);
        }}
        aria-label={phone === lang ? w.phone : w.phoneBack}
        title={phone === lang ? w.phone : w.phoneBack}
        className="absolute left-4 top-4 grid h-10 min-w-10 place-items-center rounded-full border border-control bg-card px-3 text-sm font-bold leading-none text-fg transition hover:bg-page"
      >
        {other === "en" ? "EN" : "ع"}
      </button>
      <button type="button" onClick={() => setBig(!big)} aria-label={big ? w.small : w.big} title={big ? w.small : w.big} className={`ig-how-pic group relative mx-auto block w-fit rounded-2xl ${big ? "cursor-zoom-out" : "cursor-zoom-in"}`}>
        {/* eslint-disable-next-line @next/next/no-img-element -- fixed how-to pictures from public/help */}
        <img src={picture(phone, part, !playing, take)} alt={w.alt(part + 1)} width={540} height={960} className="block h-auto w-auto rounded-2xl bg-dk-tint" />
        {/* says the phone can be pressed */}
        <span aria-hidden className="absolute bottom-2.5 right-2.5 grid h-10 w-10 place-items-center rounded-full border border-control bg-card text-fg transition group-hover:bg-page">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d={big ? "M9 4v5H4M15 20v-5h5M9 9 4 4M15 15l5 5" : "M14 4h6v6M10 20H4v-6M20 4l-6 6M4 20l6-6"} />
          </svg>
        </span>
      </button>
      <div className="ig-how-nav mt-3 flex items-center justify-center gap-2">
        <button type="button" onClick={() => go(part - 1)} aria-disabled={part === 0} aria-label={w.back} title={w.back} className="grid h-10 w-10 place-items-center rounded-full border border-control bg-card text-fg transition hover:bg-page aria-disabled:cursor-default aria-disabled:opacity-40 aria-disabled:hover:bg-card">
          <span className="rotate-180"><Chevron /></span>
        </button>
        <button type="button" onClick={toggle} aria-label={playing ? w.pause : part === last ? w.again : w.play} title={playing ? w.pause : part === last ? w.again : w.play} className="grid h-11 w-11 place-items-center rounded-full bg-brand text-onink transition hover:bg-deep">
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
      <p aria-live="polite" className="ig-how-at mt-1.5 text-center text-xs font-semibold text-muted">{w.at(part + 1)}</p>
    </div>
  );
}
