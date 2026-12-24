"use client";

import { useEffect, useRef, useState } from "react";
import type { Lang } from "./content";
import { CopyButton } from "./CopyButton";
import { DashModal } from "./DashModal";
import { demoActive, signedInAs } from "./demoSandbox";
import { merchantCall, onServer } from "./merchantApi";
import { pageIsCalm, popupSlot, popupSlotChanged } from "./MerchantPopup";
import { pageLocal } from "./pageStorage";
import { usePrefs } from "./Prefs";
import { storeLiveNow } from "./ReadyToSell";
import { SETUP_STEPS } from "./safeOrder";
import { loadSetup } from "./setup";
import { ShareMenu } from "./ShareMenu";
import { storeAddress, storeUrl } from "./siteAddress";
import { useKind } from "./store/memory";
import { storeIsLive } from "./storefront/storage";
import "./storeOpened.css";

/* The congratulations his store gets once, the first time it is open to customers after every setup step is done (owner,
   15 Dec 2026), wherever he opened it from: the home page's «افتح متجرك», the account menu's switch, or «افتح متجرك
   الآن» on his store's own page (/store). The server marks it shown for the store (app/api/shop/opened,
   shops.open_greeted_at), so it never shows twice, on this device or another. It says his store's link with a copy
   button, «افتح المتجر» and «شارك الرابط» (no ways to pay: owner, 22 Dec 2026). Drawn in the dashboard's own pop-up (DashModal.tsx), coming in with a light burst in Bastah's purples (storeOpened.css). */

const words = {
  en: {
    title: "Congratulations! Your store is open",
    sub: "Customers can visit your store and order now at this link:",
    open: "Open store",
    share: "Share the link",
    copy: "Copy link",
    close: "Close",
  },
  ar: {
    title: "مبروك! متجرك مفتوح الآن",
    sub: "يستطيع العملاء زيارة متجرك والطلب منه الآن على هذا الرابط:",
    open: "افتح المتجر",
    share: "شارك الرابط",
    copy: "نسخ الرابط",
    close: "إغلاق",
  },
};

/* the burst's pieces: where each flies to (an angle around the badge), how far, its colour and its shape */
const COLORS = ["rgb(var(--lavender))", "rgb(var(--lavender-tint))", "rgb(var(--neutral))", "rgb(var(--lavender))", "rgb(var(--lavender-hover))", "rgb(var(--lavender-tint))"];
const PIECES = Array.from({ length: 18 }, (_, i) => {
  const angle = (i / 18) * Math.PI * 2 + (i % 2 ? 0.17 : -0.11);
  const far = 62 + (i % 3) * 18;
  return {
    x: Math.round(Math.cos(angle) * far),
    y: Math.round(Math.sin(angle) * far * 0.8),
    r: (i * 47) % 360,
    color: COLORS[i % COLORS.length],
    round: i % 3 === 0,
    delay: (i % 4) * 0.04,
  };
});

/* this browser already knows the store was greeted: no need to ask the server again (a "bastah-" key, never synced) */
const seenKey = () => `bastah-open-greeted:${signedInAs() ?? ""}`;
const seenHere = () => {
  try {
    return pageLocal.getItem(seenKey()) === "1";
  } catch {
    return false;
  }
};
const markSeenHere = () => {
  try {
    pageLocal.setItem(seenKey(), "1");
  } catch {
    /* storage blocked: the server still says it was shown */
  }
};

type Shown = { slug: string; name: string; href: string };

/** Watches for the moment his store is open with every setup step done, and then shows the congratulations once (the
    server claims it: only one tab or device gets { greet: true }). Mounted by the dashboard's bar (every dashboard page)
    and by his store's own page (app/(merchant)/store/StorePreview.tsx). Signed in only; never in the platform tour. */
export function StoreOpenedGreeting() {
  const { lang } = usePrefs();
  const [shown, setShown] = useState<Shown | null>(null);
  /* opened here, in another tab or on his store's own page: looked at again */
  const pause = useKind("pause").value;
  const setup = useKind("setup").value;
  /* (and when the design comes after the others: only then is it known that the store is open) */
  const design = useKind("design").value;
  const look = useRef<(() => void) | null>(null);
  useEffect(() => look.current?.(), [pause, setup, design]);
  useEffect(() => {
    if (demoActive() || !onServer()) return;
    let live = true;
    let busy = false;
    let again = false;
    let wait = 0;
    let tries = 0;
    const check = async () => {
      if (!live) return;
      /* an open, opened from elsewhere while the last ask was on its way: asked again once it is answered (the first ask
         can come before the server has seen the store open) */
      if (busy) return void (again = true);
      if (seenHere()) return;
      const s = loadSetup();
      if (!s?.slug || s.done.filter(Boolean).length < SETUP_STEPS || !storeLiveNow()) return;
      /* something is open over the page (another pop-up, a dialog, the account menu) or he is typing: this one waits a
         moment and looks again. A pop-up still deciding whether to show holds the tab's pop-up place with nothing on
         screen: it goes first, but is waited for a few moments only */
      if ((popupSlot.open && tries < 3) || !pageIsCalm() || document.querySelector('[role="dialog"], [role="alertdialog"], [aria-modal="true"]')) {
        window.clearTimeout(wait);
        if (tries++ < 120) wait = window.setTimeout(() => void check(), 1500);
        return;
      }
      busy = true;
      /* (it carries its key: asked again after a lost answer, the server gives the first one, so the greeting is not lost) */
      const x = await merchantCall("/api/shop/opened", "POST");
      const r = x?.status === 200 ? (x.data as { greet?: boolean; seen?: boolean }) : null;
      busy = false;
      /* (another tab that asked at the same moment has it) */
      const had = seenHere();
      if (r?.greet || r?.seen) markSeenHere();
      if (r?.greet && live && !had) {
        setShown({ slug: s.slug, name: s.name, href: storeIsLive() ? storeUrl(s.slug) : "/store" });
        return;
      }
      if (again) {
        again = false;
        /* (past the moment an equal ask joins the one just answered: sendChange.ts) */
        window.clearTimeout(wait);
        wait = window.setTimeout(() => void check(), 700);
      }
    };
    void check();
    look.current = () => void check();
    return () => {
      live = false;
      window.clearTimeout(wait);
      look.current = null;
    };
  }, []);
  if (!shown) return null;
  return <StoreOpenedPopup lang={lang} {...shown} onClose={() => setShown(null)} />;
}

/** The badge of an open shop with the light burst flying out of it once (storeOpened.css): decoration only. */
function OpenedBadge() {
  return (
    <span aria-hidden className="relative mx-auto grid w-fit place-items-center">
      {/* the burst around the badge: decoration only */}
      <span aria-hidden className="pointer-events-none absolute left-1/2 top-1/2">
        {PIECES.map((p, i) => (
          <i
            key={i}
            className={`so-bit ${p.round ? "rounded-full" : "rounded-[2px]"}`}
            style={{ "--x": `${p.x}px`, "--y": `${p.y}px`, "--r": `${p.r}deg`, "--d": `${0.18 + p.delay}s`, background: p.color } as React.CSSProperties}
          />
        ))}
      </span>
      {/* the open shop, two-tone (--icon-line line, --icon-tint shape) on a white badge, with a ring that pulses out once */}
      <span aria-hidden className="so-badge relative grid h-[72px] w-[72px] place-items-center rounded-full bg-white text-[color:var(--icon-line)] shadow-[0_8px_24px_-10px_rgb(var(--brand)/.55)] ring-1 ring-primary/25">
        <svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path fill="var(--icon-tint)" stroke="none" d="M4.5 10.5h15V20h-15Z" />
          <path d="M3 9l1.5-5h15L21 9" />
          <path d="M3 9h18v1.5a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0V9Z" />
          <path d="M4.5 13v7h15v-7" />
          <path d="m9.5 16 1.8 1.8 3.4-3.6" />
        </svg>
      </span>
    </span>
  );
}

export function StoreOpenedPopup({ lang, slug, name, href, onClose }: Shown & { lang: Lang; onClose: () => void }) {
  const w = words[lang];
  const url = storeUrl(slug);
  /* the tab's one pop-up place (MerchantPopup.tsx): Bastah's pop-ups wait until this one is closed */
  useEffect(() => {
    const took = !popupSlot.open;
    if (took) popupSlot.open = true;
    return () => {
      if (!took) return;
      popupSlot.open = false;
      popupSlotChanged();
    };
  }, []);
  const ghost = "inline-flex h-11 items-center rounded-xl border border-primary/60 px-5 text-sm font-semibold text-primary transition hover:bg-ink hover:text-onink";
  return (
    <DashModal
      title={w.title}
      onClose={onClose}
      labelId="so-wow-title"
      closeLabel={w.close}
      className="so-wow"
      footer={
        <>
          <a href={href} target="_blank" rel="noopener noreferrer" data-autofocus className="inline-flex h-11 items-center rounded-xl bg-btn-ink px-6 text-sm font-semibold text-white transition hover:bg-btn-ink-hover">
            {w.open}
          </a>
          <ShareMenu url={url} title={name || w.title} lang={lang} fileName={`${slug}-qr`} label={w.share} align="start" className={ghost} />
        </>
      }
    >
      <div className="relative grid place-items-center overflow-hidden rounded-2xl bg-brand-mist px-4 pb-6 pt-8 text-center">
        <OpenedBadge />
        <p className="so-line relative mt-5 text-sm text-muted">{w.sub}</p>
        <div className="so-line relative mt-2 flex max-w-full items-center gap-1.5 rounded-xl bg-white py-1.5 pe-1.5 ps-4 ring-1 ring-fg/10">
          <span dir="ltr" className="min-w-0 break-all text-start text-[15px] font-bold">{storeAddress(slug)}</span>
          {/* the small copy button (components/CopyButton.tsx, uiarc) beside the link */}
          <CopyButton value={url} size="icon" label={w.copy} />
        </div>
      </div>
    </DashModal>
  );
}
