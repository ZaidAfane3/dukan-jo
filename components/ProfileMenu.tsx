"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { demoOffText, useDemo } from "./demoSandbox";
import { usePrefs } from "./Prefs";
import { accountName } from "./setup";
import { useKind } from "./store/memory";
import { loadConfig, storeIsLive } from "./storefront/storage";
import { resolveLogo } from "./storefront/parts";
import { storeAddress, storeUrl } from "./siteAddress";
import { onServer } from "./merchantApi";
import { StoreStatus } from "./StoreStatus";
import { setupComesFirst, useSellReady } from "./ReadyToSell";
import { useLogOut } from "./LogOut";
import { leaveFirst } from "./leaveGuard";
import { useStoreLanguagesRow } from "./StoreLanguages";
import { copyToClipboard } from "./CopyButton";
import { PIC_SIZES, pictureProps } from "./picture";
import { DkIcon } from "./dash/Icon";
import { GooeyChevron, GooeyMenu } from "./dash/Select";
import { guideTo } from "./welcomeGuideState";

const text = {
  en: {
    store: "My store",
    visit: "Visit store",
    copy: "Copy store link",
    copied: "Link copied",
    soon: "Your storefront is not live yet",
    customer: "Technical support",
    guide: "Welcome tour",
    fromBastah: "From Bastah: guides and news",
    notif: "Customize notifications",
    language: "Language",
    switchTo: "Switch language to Arabic",
    logout: "Log out",
    open: "Account menu",
  },
  ar: {
    store: "متجري",
    visit: "زيارة المتجر",
    copy: "نسخ رابط المتجر",
    copied: "تم نسخ الرابط",
    soon: "متجرك غير منشور بعد",
    customer: "الدعم الفني",
    guide: "جولة تعريفية",
    fromBastah: "من بسطة: أدلة وأخبار",
    notif: "تخصيص الإشعارات",
    language: "اللغة",
    switchTo: "التبديل إلى اللغة الإنجليزية",
    logout: "تسجيل الخروج",
    open: "قائمة الحساب",
  },
};

/* The store's first letter on Dark (mock-up hpr.js:764 AV): 30px round in the chip, a 52px rounded square in the menu */
/* the store's own logo (the designer's, or the one from setup) when it has a picture; else its first letter */
function Avatar({ name, logo, big = false }: { name: string; logo: string; big?: boolean }) {
  if (logo)
    return (
      <span aria-hidden className={`dk-av is-img${big ? " big" : ""}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img {...pictureProps(logo, PIC_SIZES.thumb)} alt="" />
      </span>
    );
  return (
    <span aria-hidden className={`dk-av${big ? " big" : ""}`}>
      {name.charAt(0)}
    </span>
  );
}

/* the picture the store shows as its logo: the designer's own pick, "auto" meaning the setup upload (resolveLogo) */
function storeLogo(setupLogo: string): string {
  try {
    const l = resolveLogo(loadConfig().identity.logo, setupLogo);
    return l.kind === "image" ? l.image : "";
  } catch {
    return "";
  }
}

/** The account chip in the top bar and its menu (mock-up hpr.js section 3 + gooey.js:243-259): the chip is a beige pill
    with the store's first letter, its name and a chevron; the menu drops out of it as one liquid shape (the shared
    GooeyMenu), its parts sliding in one after another: the store, its address, «زيارة المتجر» and «نسخ رابط المتجر», then
    the rows (From Bastah, Technical support, the language) and the red «تسجيل الخروج» row on a soft strip.
    The live/not-live switch and «تخصيص الإشعارات» are the app's own (kept: the owner's choice). */
export function ProfileMenu() {
  const { lang, setLang } = usePrefs();
  const t = text[lang];
  const [open, setOpen] = useState(false);
  const [store, setStore] = useState<{ name: string; slug: string; logo: string }>({ name: "", slug: "", logo: "" });
  const setup = useKind("setup");
  const design = useKind("design").value.config;
  /* the same answer as the designer's badge: the store opens to customers with its first save */
  const [live, setLive] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [copied, setCopied] = useState(false);
  const chip = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const read = () => {
      setLive(storeIsLive());
      setSignedIn(onServer());
      /* until his setup came the chip keeps its own word, never another name for a moment */
      if (setup.state === "loading") return;
      const s = setup.value;
      setStore({ name: s.name || accountName(), slug: s.slug, logo: storeLogo(s.logo ?? "") });
    };
    read();
  }, [open, setup, design]);

  /* «تم نسخ الرابط» for a moment, then the words go back (mock-up: 1.6s) */
  useEffect(() => {
    if (!copied) return;
    const id = window.setTimeout(() => setCopied(false), 1600);
    return () => window.clearTimeout(id);
  }, [copied]);

  /* published only once the setup is done, or already on Bastah's server (ReadyToSell setupComesFirst, the switch's own
     rule): before that «زيارة المتجر» stays off, as for a store not published */
  const sell = useSellReady({ proof: true });
  const shown = live && sell.read && !setupComesFirst(sell.missing);
  const name = store.name || t.store;
  const link = store.slug ? storeAddress(store.slug) : "";
  /* his store opens at its address for anyone once it is kept on Bastah's server (signed in, not the tour) */
  const atAddress = shown && !!store.slug && signedIn;
  const tour = useDemo();
  const router = useRouter();
  const out = useLogOut(lang);
  const close = () => setOpen(false);
  const languages = useStoreLanguagesRow(lang, close);

  /* «زيارة المتجر»: the live address in a new tab; before it is kept on the server, the preview at /store */
  const visit = () => {
    close();
    if (atAddress) window.open(storeUrl(store.slug), "_blank", "noopener,noreferrer");
    else if (shown) window.open("/store", "_blank", "noopener");
  };
  const canVisit = atAddress || shown;
  const go = (href: string) => {
    close();
    leaveFirst(() => router.push(href));
  };

  /* the chip's own face, drawn again on top of the liquid while the menu is open so it stays readable */
  const face = (
    <>
      <Avatar name={name} logo={store.logo} />
      <span dir="auto" className="dk-an">{name}</span>
      <span className="dk-ach"><GooeyChevron /></span>
    </>
  );

  return (
    <div className="relative shrink-0">
      <button
        ref={chip}
        type="button"
        data-nav-item
        onClick={() => setOpen((o) => !o)}
        aria-label={t.open}
        aria-haspopup="menu"
        aria-expanded={open}
        className="dk-acct"
      >
        {face}
      </button>

      <GooeyMenu
        open={open}
        onClose={close}
        anchor={chip}
        width={340}
        align="end"
        role="menu"
        aria-label={t.open}
        face={<div className="dk-acct is-face">{face}</div>}
        faceClassName="is-face"
        maxHeight={640}
        zIndex={80}
        className="dk-acm"
      >
        {/* the store: its letter, name, address (pressing it visits), «زيارة المتجر» and «نسخ رابط المتجر» */}
        <div className="dk-ah">
          <Avatar name={name} logo={store.logo} big />
          <div className="dk-ahm">
            <b dir="auto">{name}</b>
            {link && (
              <button type="button" dir="ltr" className="dk-url" onClick={visit} disabled={!canVisit} title={canVisit ? t.visit : t.soon}>
                {link}
              </button>
            )}
            <span className="dk-ahl">
              <button type="button" onClick={visit} disabled={!canVisit} title={canVisit ? undefined : t.soon}>
                {t.visit}
                <DkIcon name="ext" size={13} plain />
              </button>
              {/* the tour's link is made up, so copying is off there */}
              {link && (
                <button
                  type="button"
                  aria-live="polite"
                  disabled={tour}
                  title={tour ? demoOffText(lang) : undefined}
                  onClick={async () => {
                    if (await copyToClipboard(storeUrl(store.slug))) setCopied(true);
                  }}
                >
                  {copied ? t.copied : t.copy}
                  <DkIcon name="copy" size={13} plain />
                </button>
              )}
            </span>
          </div>
        </div>

        {/* Live or not live (visitors then see Bastah's own "back soon" page). Not in the tour, whose store is made up. */}
        <div className="dk-acm-sec">
          <StoreStatus lang={lang} disabled={tour} disabledTitle={demoOffText(lang)} onLink={close} live={live || tour} />
        </div>

        <div className="dk-rows">
          {tour ? (
            <span role="menuitem" aria-disabled="true" title={demoOffText(lang)} className="dk-row is-off">
              <DkIcon name="notifprefs" size={20} />
              {t.notif}
            </span>
          ) : (
            <button type="button" role="menuitem" className="dk-row" onClick={() => go("/settings/notifications")}>
              <DkIcon name="notifprefs" size={20} />
              {t.notif}
            </button>
          )}
          <button type="button" role="menuitem" className="dk-row" onClick={() => go("/support")}>
            <DkIcon name="headset" size={20} />
            {t.customer}
          </button>
          <button
            type="button"
            role="menuitem"
            className="dk-row dk-lang"
            aria-label={t.switchTo}
            onClick={() => {
              close();
              setLang(lang === "ar" ? "en" : "ar");
            }}
          >
            <span>
              <DkIcon name="globe" size={20} />
              {t.language}
            </span>
            <em>{lang === "ar" ? "English" : "العربية"}</em>
          </button>
          {/* his store's own languages, beside the dashboard's */}
          {languages.row}
          {/* the welcome guide again, from its first step (not in the demo, a tour of its own) */}
          {!tour && (
            <button
              type="button"
              role="menuitem"
              className="dk-row"
              onClick={() => {
                close();
                leaveFirst(() => guideTo(1, (href) => router.push(href)));
              }}
            >
              <DkIcon name="flag" size={20} />
              {t.guide}
            </button>
          )}
          {/* «من بسطة» is the last row, just above logging out (owner, 16 Dec 2026) */}
          {!tour && (
            <button type="button" role="menuitem" className="dk-row" onClick={() => go("/from-bastah")}>
              <DkIcon name="book" size={20} />
              {t.fromBastah}
            </button>
          )}
        </div>

        {/* the bottom strip: logging out as a full red row (always light: the night-mode switch is gone) */}
        <div className="dk-abot">
          <button
            type="button"
            role="menuitem"
            className="dk-out"
            onClick={() => {
              close();
              leaveFirst(() =>
                out.start(() => {
                  try {
                    sessionStorage.removeItem("seen-signed-in");
                  } catch {
                    /* storage blocked */
                  }
                  router.push("/");
                }),
              );
            }}
          >
            <DkIcon name="power" size={20} />
            <span>{t.logout}</span>
          </button>
        </div>
      </GooeyMenu>
      {/* sending what waits before logging out, and the questions (LogOut.tsx): outside the menu, which closes */}
      {out.dialog}
      {languages.dialog}
    </div>
  );
}
