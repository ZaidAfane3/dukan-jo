"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { CopyStatus, CopyWords, copyWords, useCopyFeedback } from "./CopyButton";
import { usePrefs } from "./Prefs";
import { watchRibbon } from "./openRibbon";
import { storeAddress, storeUrl } from "./siteAddress";
import "./storeOpenCard.css";

/* drawn before the first paint in the browser, so the panel never shows and then hides; the server has nothing to draw */
const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect;

const ico = { viewBox: "0 0 24 24", "aria-hidden": true } as const;

/** "Your store is open", at the end of the setup (Onboarding.tsx LiveMoment): a Dark card with a satin ribbon that is cut
    in two and a white panel over it (storeOpenCard.css, openRibbon.ts). `href`: where "Open store" goes. */
export function StoreOpenCard({ slug, href, words: t }: {
  slug: string;
  href: string;
  words: { title: string; sub: string; open: string; copy: string; copied: string; dashboard: string };
}) {
  const { lang } = usePrefs();
  const card = useRef<HTMLElement>(null);
  const ribbon = useRef<HTMLCanvasElement>(null);
  const { state, copy } = useCopyFeedback();
  useBeforePaint(() => (card.current && ribbon.current ? watchRibbon(card.current, ribbon.current) : undefined), []);
  const url = storeUrl(slug);
  return (
    <section ref={card} className="rc" aria-labelledby="ob-live-title">
      <div className="rc-clip" aria-hidden>
        <canvas ref={ribbon} className="rc-ribbon" />
      </div>
      <div className="rc-panel">
        <h2 id="ob-live-title" className="rc-title">{t.title}</h2>
        <p className="rc-sub">{t.sub}</p>
        <p className="rc-url" dir="ltr">{storeAddress(slug)}</p>
        <div className="rc-actions">
          <a className="rc-btn rc-btn-main dk-press" href={href} target="_blank" rel="noopener noreferrer">
            {t.open}
            <svg {...ico} className="rc-ico"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></svg>
          </a>
          <button type="button" className={`rc-btn rc-copy${state === "copied" ? " is-done" : ""}`} aria-label={t.copy} onClick={() => void copy(url)}>
            <CopyWords state={state} idle={t.copy} copied={t.copied} failed={copyWords[lang].failed} />
            <svg {...ico} className="rc-ico rc-ico-copy"><rect x="9" y="9" width="12" height="12" rx="2.5" /><path d="M5 15c-1.1 0-2-.9-2-2V5c0-1.1.9-2 2-2h8c1.1 0 2 .9 2 2" /></svg>
            <svg {...ico} className="rc-ico rc-ico-done"><path d="M4.5 12.5 10 18 19.5 7" /></svg>
          </button>
          <CopyStatus state={state} copied={t.copied} failed={copyWords[lang].couldNot} />
        </div>
        <a className="rc-link" href="/dashboard">
          {t.dashboard}
          <svg {...ico} className="rc-ico rc-arrow"><path d="M19 12H5M11 6l-6 6 6 6" /></svg>
        </a>
      </div>
    </section>
  );
}
