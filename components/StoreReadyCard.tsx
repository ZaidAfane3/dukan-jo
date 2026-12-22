"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { CopyStatus, CopyWords, copyWords, useCopyFeedback } from "./CopyButton";
import { demoActive, signedInAs } from "./demoSandbox";
import { usePrefs } from "./Prefs";
import { watchRibbon } from "./openRibbon";
import { storeAddress, storeUrl } from "./siteAddress";
import "./storeReadyCard.css";

/* drawn before the first paint in the browser, so the panel never shows and then hides; the server has nothing to draw */
const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect;

/* the ribbon is cut once for each merchant (owner, 22 Dec 2026), then the card shows it already cut. Kept in this browser
   (a "bastah-" key, never synced). The tour keeps nothing: every visitor sees it. */
const playedKey = () => `bastah-ribbon-cut:${signedInAs() ?? ""}`;
const played = () => {
  try {
    return !demoActive() && localStorage.getItem(playedKey()) === "1";
  } catch {
    return false;
  }
};
const markPlayed = () => {
  try {
    if (!demoActive()) localStorage.setItem(playedKey(), "1");
  } catch {
    /* storage blocked: it plays again next time */
  }
};

const ico = { viewBox: "0 0 24 24", "aria-hidden": true } as const;

/** "Your store is ready", at the end of the setup (Onboarding.tsx LiveMoment): a Dark card with a satin ribbon that is cut
    in two and a white panel over it (storeReadyCard.css, openRibbon.ts). `closed`: customers can't visit it yet, so its main button takes him to his home
    page to open it; once open, it opens the store (`href`). */
export function StoreReadyCard({ slug, href, closed, words: t }: {
  slug: string;
  href: string;
  closed: boolean;
  words: { title: string; sub: string; readySub: string; readyGo: string; open: string; copy: string; copied: string; dashboard: string };
}) {
  const { lang } = usePrefs();
  const card = useRef<HTMLElement>(null);
  const ribbon = useRef<HTMLCanvasElement>(null);
  const { state, copy } = useCopyFeedback();
  useBeforePaint(() => (card.current && ribbon.current ? watchRibbon(card.current, ribbon.current, { still: played(), onPlay: markPlayed }) : undefined), []);
  const url = storeUrl(slug);
  return (
    <section ref={card} className="rc" aria-labelledby="ob-live-title">
      <div className="rc-clip" aria-hidden>
        <canvas ref={ribbon} className="rc-ribbon" />
      </div>
      <div className="rc-panel">
        <h2 id="ob-live-title" className="rc-title">{t.title}</h2>
        <p className="rc-sub">{closed ? t.readySub : t.sub}</p>
        <p className="rc-url" dir="ltr">{storeAddress(slug)}</p>
        <div className="rc-actions">
          {closed ? (
            <a className="rc-btn rc-btn-main dk-press" href="/dashboard">
              {t.readyGo}
              <svg {...ico} className="rc-ico rc-arrow"><path d="M19 12H5M11 6l-6 6 6 6" /></svg>
            </a>
          ) : (
          <a className="rc-btn rc-btn-main dk-press" href={href} target="_blank" rel="noopener noreferrer">
            {t.open}
            <svg {...ico} className="rc-ico"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></svg>
          </a>
          )}
          <button type="button" className={`rc-btn rc-copy${state === "copied" ? " is-done" : ""}`} aria-label={t.copy} onClick={() => void copy(url)}>
            <CopyWords state={state} idle={t.copy} copied={t.copied} failed={copyWords[lang].failed} />
            <svg {...ico} className="rc-ico rc-ico-copy"><rect x="9" y="9" width="12" height="12" rx="2.5" /><path d="M5 15c-1.1 0-2-.9-2-2V5c0-1.1.9-2 2-2h8c1.1 0 2 .9 2 2" /></svg>
            <svg {...ico} className="rc-ico rc-ico-done"><path d="M4.5 12.5 10 18 19.5 7" /></svg>
          </button>
          <CopyStatus state={state} copied={t.copied} failed={copyWords[lang].couldNot} />
        </div>
        {!closed && (
          <a className="rc-link" href="/dashboard">
            {t.dashboard}
            <svg {...ico} className="rc-ico rc-arrow"><path d="M19 12H5M11 6l-6 6 6 6" /></svg>
          </a>
        )}
      </div>
    </section>
  );
}
