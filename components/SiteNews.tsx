"use client";

import { useEffect, useState } from "react";
import { DashModal } from "./DashModal";
import { SITE_NEWS } from "./siteContent";
import { useSiteLang } from "./useSiteContent";

/* The landing page's announcement pop-up (/ and /en, components/HomePage.tsx): a title, a short text and a button that
   closes it. Its words are SITE_NEWS in components/siteContent.ts; null there turns it off. Each browser sees one
   announcement once: its id is kept when it is closed, so a new announcement needs a new id. It opens a moment after the
   page, and waits while the phone menu is open. Nothing is drawn on the server, so crawlers never see it. */

const SEEN_KEY = "bastah-site-news";
const OPEN_AFTER = 1500;

const seen = (id: string) => {
  try {
    return localStorage.getItem(SEEN_KEY) === id;
  } catch {
    return false;
  }
};

export function SiteNews() {
  const lang = useSiteLang();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!SITE_NEWS || seen(SITE_NEWS.id)) return;
    let timer = 0;
    const show = () => {
      if (document.querySelector('[aria-modal="true"]')) timer = window.setTimeout(show, OPEN_AFTER);
      else setOpen(true);
    };
    timer = window.setTimeout(show, OPEN_AFTER);
    return () => window.clearTimeout(timer);
  }, []);

  /* the page behind can't be reached with Tab or a screen reader while it is open */
  useEffect(() => {
    const page = document.querySelector<HTMLElement>(".lp");
    if (!open || !page) return;
    page.inert = true;
    return () => {
      page.inert = false;
    };
  }, [open]);

  const news = SITE_NEWS;
  if (!open || !news) return null;
  const close = () => {
    try {
      localStorage.setItem(SEEN_KEY, news.id);
    } catch {
      /* storage blocked: it shows again on the next visit */
    }
    setOpen(false);
  };
  return (
    /* above the landing page's sticky header (home.css .hdr, 100) */
    <div className="relative z-[110]">
      <DashModal
        title={news.title[lang]}
        onClose={close}
        labelId="site-news-title"
        closeLabel={lang === "ar" ? "إغلاق" : "Close"}
        footer={
          <button type="button" data-autofocus onClick={close} className="h-11 rounded-xl bg-ink px-6 text-sm font-semibold text-onink transition hover:bg-deep">
            {news.button[lang]}
          </button>
        }
      >
        <p className="text-[15px] leading-7 text-muted">{news.body[lang]}</p>
      </DashModal>
    </div>
  );
}
