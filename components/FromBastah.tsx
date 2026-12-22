"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { brandName, dateLocale } from "./content";
import { jordanText } from "./jordanTime";
import { DashboardBar } from "./DashboardBar";
import { PageHead } from "./dash/PageHead";
import { PageBody, type MerchantPage } from "./bastahPages";
import { merchantCall, onServer } from "./merchantApi";
import { usePrefs } from "./Prefs";
import { usePageTitle } from "./pageTitle";
import { EmptyState } from "./dash/EmptyState";

/* "From Bastah": the guides, news and rules Bastah's team publishes for merchants (made in Diwan's marketing pages,
   /diwan/pages), read here in the dashboard. Only for a signed-in account: they come from Bastah's server. */

export const fromBastahWords = {
  en: {
    title: "From Bastah", h1: ["Guides and news ", "from our team"], sub: "Guides, news and rules from the Bastah team.", empty: "Nothing from Bastah yet. New guides and news will show here.",
    signedOut: "Sign in to your account to read Bastah's pages.", pinned: "Pinned", unread: "New", back: "All pages", missing: "This page is not available.", failed: "Could not load. Check your connection and try again.", retry: "Try again",
  },
  ar: {
    title: "من بسطة", h1: ["أدلة وأخبار ", "من فريقنا"], sub: "أدلة وأخبار وقواعد من فريق بسطة.", empty: "لا يوجد شيء من بسطة بعد. ستظهر هنا الأدلة والأخبار الجديدة.",
    signedOut: "سجّل الدخول إلى حسابك لقراءة صفحات بسطة.", pinned: "مثبّتة", unread: "جديد", back: "كل الصفحات", missing: "هذه الصفحة غير متاحة.", failed: "تعذّر التحميل. تحقق من الاتصال وحاول مجددًا.", retry: "حاول مجددًا",
  },
};

export type State<T> = { kind: "loading" } | { kind: "out" } | { kind: "failed" } | { kind: "missing" } | { kind: "ok"; data: T };

/** Loads one of the merchant routes (signed in only): also used by the Support page's help articles */
export function useMerchant<T>(path: string, pick: (d: Record<string, any>) => T, again: number): State<T> {
  const [s, setS] = useState<State<T>>({ kind: "loading" });
  useEffect(() => {
    if (!onServer()) return setS({ kind: "out" });
    let live = true;
    setS({ kind: "loading" });
    void merchantCall(path, "GET").then((r) => {
      if (!live) return;
      if (!r) return setS({ kind: "failed" });
      if (r.status === 401) return setS({ kind: "out" });
      if (r.status === 404) return setS({ kind: "missing" });
      if (r.status !== 200) return setS({ kind: "failed" });
      setS({ kind: "ok", data: pick(r.data) });
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, again]);
  return s;
}

function Frame({ children }: { children: React.ReactNode }) {
  const { lang } = usePrefs();
  const w = fromBastahWords[lang];
  usePageTitle(`${brandName(lang)} | ${w.title}`);
  return (
    <div className="dash min-h-screen bg-page">
      <DashboardBar active="dukkan" subtabs={[w.title]} activeSub={0} />
      <main data-lang-fade className="mx-auto max-w-[860px] space-y-6 px-5 py-8 md:px-10">{children}</main>
    </div>
  );
}

function Note({ text, retry }: { text: string; retry?: () => void }) {
  const { lang } = usePrefs();
  return (
    <div className="rounded-2xl bg-card p-6 text-center text-sm text-muted shadow-sm ring-1 ring-fg/10">
      <p>{text}</p>
      {retry && <button type="button" onClick={retry} className="mt-3 rounded-xl bg-ink px-4 py-2 text-sm font-semibold text-onink">{fromBastahWords[lang].retry}</button>}
    </div>
  );
}

/** A page's title, summary and text in the page's language (the other language when that one is empty) */
export const pageText = (p: MerchantPage, lang: "en" | "ar") => ({
  title: lang === "ar" ? p.titleAr || p.titleEn : p.titleEn || p.titleAr,
  summary: lang === "ar" ? p.summaryAr || p.summaryEn : p.summaryEn || p.summaryAr,
  body: lang === "ar" ? p.bodyAr || p.bodyEn || "" : p.bodyEn || p.bodyAr || "",
});

const dateOf = (v: string | null, lang: "en" | "ar") => (v ? jordanText(v, dateLocale(lang), { day: "numeric", month: "long", year: "numeric" }) : "");

/** A page in the list of Bastah's pages. Also drawn by Diwan's preview (components/diwan/MerchantPreview.tsx), where it
    links nowhere (href null). */
export function PageListCard({ page: p, lang, href = `/from-bastah/${p.slug}` }: { page: MerchantPage; lang: "en" | "ar"; href?: string | null }) {
  const w = fromBastahWords[lang];
  const x = pageText(p, lang);
  const cls = "block rounded-2xl bg-card p-5 shadow-sm ring-1 ring-fg/10 transition hover:ring-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";
  const inner = (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {p.inMenu && <span className="rounded-full bg-primary/15 px-2.5 py-0.5 text-xs font-bold text-primary">{w.pinned}</span>}
        {!p.seen && <span className="rounded-full bg-dk-tint px-2.5 py-0.5 text-xs font-bold text-dk-brand-ink">{w.unread}</span>}
        <span className="text-xs text-muted">{dateOf(p.publishedAt, lang)}</span>
      </div>
      <h2 className="mt-2 break-words text-base font-bold">{x.title}</h2>
      {x.summary && <p className="mt-1 break-words text-sm text-muted">{x.summary}</p>}
    </>
  );
  return href ? <Link href={href} className={cls}>{inner}</Link> : <div className={cls}>{inner}</div>;
}

/** One of Bastah's pages, opened. Also drawn by Diwan's preview. */
export function PageArticle({ page, lang }: { page: MerchantPage; lang: "en" | "ar" }) {
  const x = pageText(page, lang);
  return (
    <article className="min-w-0 rounded-2xl bg-card p-6 shadow-sm ring-1 ring-fg/10 [overflow-wrap:anywhere] md:p-8">
      <p className="text-xs text-muted">{dateOf(page.publishedAt, lang)}</p>
      <h1 className="mt-1 break-words text-2xl font-extrabold">{x.title}</h1>
      {x.summary && <p className="mt-2 break-words text-muted">{x.summary}</p>}
      <PageBody text={x.body} className="mt-6" />
    </article>
  );
}

/** The list of Bastah's pages for this shop */
export function FromBastahList() {
  const { lang } = usePrefs();
  const w = fromBastahWords[lang];
  const [again, setAgain] = useState(0);
  const s = useMerchant("/api/dukkan-pages", (d) => (Array.isArray(d.pages) ? (d.pages as MerchantPage[]) : []), again);
  return (
    <Frame>
      {/* the shared page header (mock-up hpr.js W.fromdukkan): eyebrow «من بسطة», «أدلة وأخبار من فريقنا» */}
      <PageHead icon="mega" eyebrow={w.title} title={w.h1[0]} accent={w.h1[1]} note={w.sub} className="-mb-6" />
      {s.kind === "loading" ? (
        <div className="space-y-3" aria-busy="true">{[0, 1, 2].map((i) => <div key={i} className="h-24 animate-pulse rounded-2xl bg-card ring-1 ring-fg/10" />)}</div>
      ) : s.kind === "out" ? (
        <Note text={w.signedOut} />
      ) : s.kind === "failed" || s.kind === "missing" ? (
        <Note text={w.failed} retry={() => setAgain((n) => n + 1)} />
      ) : s.data.length === 0 ? (
        <EmptyState icon="mega" hint={w.empty} />
      ) : (
        <ul className="space-y-3">
          {s.data.map((p) => (
            <li key={p.slug}>
              <PageListCard page={p} lang={lang} />
            </li>
          ))}
        </ul>
      )}
    </Frame>
  );
}

/** One of Bastah's pages */
export function FromBastahPage({ slug }: { slug: string }) {
  const { lang } = usePrefs();
  const w = fromBastahWords[lang];
  const [again, setAgain] = useState(0);
  const s = useMerchant(`/api/dukkan-pages/${encodeURIComponent(slug)}`, (d) => d.page as MerchantPage, again);
  return (
    <Frame>
      <Link href="/from-bastah" className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-fg">
        <span aria-hidden className="rtl:-scale-x-100">←</span>
        {w.back}
      </Link>
      {s.kind === "loading" ? (
        <div className="h-64 animate-pulse rounded-2xl bg-card ring-1 ring-fg/10" aria-busy="true" />
      ) : s.kind === "out" ? (
        <Note text={w.signedOut} />
      ) : s.kind === "missing" ? (
        <Note text={w.missing} />
      ) : s.kind === "failed" ? (
        <Note text={w.failed} retry={() => setAgain((n) => n + 1)} />
      ) : (
        <PageArticle page={s.data} lang={lang} />
      )}
    </Frame>
  );
}
