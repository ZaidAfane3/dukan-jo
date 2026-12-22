"use client";

import { useEffect, useState } from "react";
import type { Lang } from "./content";
import { CopyButton } from "./CopyButton";
import { DashModal } from "./DashModal";
import { demoActive, signedInAs, storageEventIs } from "./demoSandbox";
import { MAINTENANCE_KEY } from "./maintenance";
import { onServer } from "./merchantApi";
import { pageIsCalm, popupSlot, popupSlotChanged } from "./MerchantPopup";
import { PaymentMethodIcon } from "./PaymentMethodIcon";
import { storePays, usePublicSettings, type StorePay } from "./platformPublic";
import { usePrefs } from "./Prefs";
import { storeLiveNow } from "./ReadyToSell";
import { orderPays, SETUP_STEPS, type Payment } from "./safeOrder";
import { loadSetup } from "./setup";
import { ShareMenu } from "./ShareMenu";
import { storeAddress, storeUrl } from "./siteAddress";
import { STORE_STATUS_EVENT } from "./StoreStatus";
import { storeIsLive } from "./storefront/storage";
import "./storeOpened.css";

/* The congratulations his store gets once, the first time it is open to customers after every setup step is done (owner,
   15 Dec 2026), wherever he opened it from: the home page's «افتح متجرك», the account menu's switch, or «افتح متجرك
   الآن» on his store's own page (/store). The server marks it shown for the store (app/api/shop/opened,
   shops.open_greeted_at), so it never shows twice, on this device or another. It says his store's link with a copy
   button, «افتح المتجر» and «شارك الرابط», and the ways his customers can pay, each with its mark. Drawn in the
   dashboard's own pop-up (DashModal.tsx), coming in with a light burst in Bastah's purples (storeOpened.css). */

const words = {
  en: {
    title: "Congratulations! Your store is open",
    sub: "Customers can visit your store and order now at this link:",
    pays: "Your customers can pay by",
    open: "Open store",
    share: "Share the link",
    copy: "Copy link",
    close: "Close",
    /* the CliQ logo says "CliQ" itself: in English the word is left to screen readers (owner rule, PaymentMethodIcon.tsx) */
    names: { cliq: "CliQ", cash: "Cash on delivery", card: "Card" } as Record<StorePay, string>,
  },
  ar: {
    title: "مبروك! متجرك مفتوح الآن",
    sub: "يستطيع العملاء زيارة متجرك والطلب منه الآن على هذا الرابط:",
    pays: "يستطيع عملاؤك الدفع عبر",
    open: "افتح المتجر",
    share: "شارك الرابط",
    copy: "نسخ الرابط",
    close: "إغلاق",
    names: { cliq: "كليك", cash: "الدفع عند الاستلام", card: "البطاقة" } as Record<StorePay, string>,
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
    return localStorage.getItem(seenKey()) === "1";
  } catch {
    return false;
  }
};
const markSeenHere = () => {
  try {
    localStorage.setItem(seenKey(), "1");
  } catch {
    /* storage blocked: the server still says it was shown */
  }
};

type Shown = { slug: string; name: string; href: string; chosen?: Payment[] };

/** Watches for the moment his store is open with every setup step done, and then shows the congratulations once (the
    server claims it: only one tab or device gets { greet: true }). Mounted by the dashboard's bar (every dashboard page)
    and by his store's own page (app/store/StorePreview.tsx). Signed in only; never in the platform tour. */
export function StoreOpenedGreeting() {
  const { lang } = usePrefs();
  const [shown, setShown] = useState<Shown | null>(null);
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
         moment and looks again (not on the tab's pop-up place alone: a pop-up still deciding whether to show holds it
         with nothing on screen) */
      if (!pageIsCalm() || document.querySelector('[role="dialog"], [role="alertdialog"], [aria-modal="true"]')) {
        window.clearTimeout(wait);
        if (tries++ < 120) wait = window.setTimeout(() => void check(), 1500);
        return;
      }
      busy = true;
      const r = (await fetch("/api/shop/opened", { method: "POST", credentials: "same-origin" })
        .then((x) => (x.ok ? x.json() : null))
        .catch(() => null)) as { greet?: boolean; seen?: boolean } | null;
      busy = false;
      if (r?.greet || r?.seen) markSeenHere();
      if (r?.greet && live) {
        setShown({ slug: s.slug, name: s.name, href: storeIsLive() ? storeUrl(s.slug) : "/store", chosen: s.pays });
        return;
      }
      if (again) {
        again = false;
        void check();
      }
    };
    void check();
    const onEvent = () => void check();
    /* opened in another tab of his (that tab's copy changed this browser's) */
    const onStorage = (e: StorageEvent) => (!e.key || storageEventIs(e, MAINTENANCE_KEY)) && void check();
    window.addEventListener(STORE_STATUS_EVENT, onEvent);
    window.addEventListener("storage", onStorage);
    return () => {
      live = false;
      window.clearTimeout(wait);
      window.removeEventListener(STORE_STATUS_EVENT, onEvent);
      window.removeEventListener("storage", onStorage);
    };
  }, []);
  if (!shown) return null;
  return <StoreOpenedPopup lang={lang} {...shown} onClose={() => setShown(null)} />;
}

/** The badge of an open shop with the light burst flying out of it once (storeOpened.css): decoration only. Also on the
    setup's end (Onboarding.tsx LiveMoment). */
export function OpenedBadge() {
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

/** The ways his customers can pay, each mark with its name once (CliQ's logo is its name in English) */
export function OpenedPays({ lang, pays, title, className = "" }: { lang: Lang; pays: StorePay[]; title: string; className?: string }) {
  if (!pays.length) return null;
  return (
    <div className={`so-line2 relative ${className}`}>
      <p className="text-center text-xs font-semibold text-muted">{title}</p>
      <ul className="mt-2 flex flex-wrap items-center justify-center gap-2">
        {pays.map((p) => (
          <li key={p} className="flex items-center gap-1.5 rounded-xl bg-white px-3 py-2 ring-1 ring-fg/10">
            <PaymentMethodIcon method={p === "cash" ? "cod" : p} size={20} />
            <span className={p === "cliq" && lang === "en" ? "sr-only" : "text-sm font-semibold"}>{words[lang].names[p]}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function StoreOpenedPopup({ lang, slug, name, href, chosen, onClose }: Shown & { lang: Lang; onClose: () => void }) {
  const w = words[lang];
  const url = storeUrl(slug);
  /* the ways his customers can pay now: the ones he chose that Bastah has on (as his checkout offers them) */
  const pays = orderPays(storePays(usePublicSettings()), chosen) as StorePay[];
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
      <OpenedPays lang={lang} pays={pays} title={w.pays} className="mt-4" />
    </DashModal>
  );
}
