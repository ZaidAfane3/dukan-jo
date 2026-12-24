"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { brandName, type Lang } from "./content";
import { DashboardBar } from "./DashboardBar";
import { DESIGNER_PATH } from "./designerPath";
import { openDesigner } from "./openDesigner";
import { usePageTitle } from "./pageTitle";
import { usePrefs } from "./Prefs";
import { STORE_PREFIX } from "./siteAddress";

/* The Store design page of the dashboard (mock-up wip/themes-account.js W.design, section 27, 13 Dec 2026): the store
   designer itself (app/(merchant)/design, components/designer) is not drawn inside the dashboard. This page says what it holds and
   opens it in a new tab, so the dashboard stays where it was (openDesigner.ts), with My themes and the Theme store under
   it. The sidebar's «تصميم المتجر» opens the designer straight away; Bastah's search and the home page's setup step lead
   here. */

const words: Record<Lang, { chip: string; headPre: string; headAccent: string; line: string; card: string; h2Pre: string; h2Accent: string; text: string; open: string; mine: string; store: string }> = {
  en: {
    chip: "Store design",
    headPre: "Your store, ",
    headAccent: "your way",
    line: "The store designer opens in a new tab, as it is.",
    card: "Store designer",
    h2Pre: "Design your store ",
    h2Accent: "your way",
    text: "Colors, fonts, sections and pictures are all in the store designer. It opens in a new tab, and your dashboard stays here.",
    open: "Open the store designer",
    mine: "My themes",
    store: "Theme store",
  },
  ar: {
    chip: "تصميم المتجر",
    headPre: "متجرك، ",
    headAccent: "بلمستك",
    line: "مصمّم المتجر يفتح في تبويب جديد، كما هو.",
    card: "مصمّم المتجر",
    h2Pre: "صمّم متجرك ",
    h2Accent: "كما تحب",
    text: "الألوان والخطوط والأقسام والصور كلها في مصمّم المتجر. يفتح في تبويب جديد، وتعود إلى لوحتك متى شئت.",
    open: "افتح مصمّم المتجر",
    mine: "ثيماتي",
    store: "متجر الثيمات",
  },
};

/* the page's two-tone brush (owner's icon rule: Dark outline, one Lavender-tint shape) */
const brushIcon = (
  <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="var(--icon-line)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M8 2h8a2 2 0 0 1 2 2v8H6V4a2 2 0 0 1 2-2Z" fill="var(--icon-tint)" stroke="none" />
    <path d="M12 2h4a2 2 0 0 1 2 2v7.5a.5.5 0 0 0 .5.5.5.5 0 0 1 .5.5v.5a3 3 0 0 1-3 3h-.37a1.5 1.5 0 0 0-1.47 1.79l.34 1.71a2.5 2.5 0 0 1-5 0l.34-1.71A1.5 1.5 0 0 0 8.37 16H8a3 3 0 0 1-3-3v-.5a.5.5 0 0 1 .5-.5.5.5 0 0 0 .5-.5V4a2 2 0 0 1 2-2ZM6 12h12M10 2v4M14 2v6" />
  </svg>
);

/* the ↗ of "opens in a new tab" */
const extIcon = (
  <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M9 7H6a3 3 0 0 0-3 3v8a3 3 0 0 0 3 3h8a3 3 0 0 0 3-3v-3M13 11l7.5-7.5M13 3h7.5a.5.5 0 0 1 .5.5V11" />
  </svg>
);

/* the title's last words in the brand's script (Ruqaa in Arabic, the calligraphic italic in English) */
const accent = "font-[family-name:var(--font-ruqaa)] text-[1.12em] ltr:font-[family-name:var(--font-lp-calli)] ltr:text-[1em] ltr:italic";
/* its colour: Purple text on the light page, Lavender on the dark card (Lavender text on white is too faint) */
const accentLight = `${accent} text-primary`;
const accentDark = `${accent} text-lavender`;

export function StoreDesign() {
  const { lang } = usePrefs();
  const w = words[lang];
  const router = useRouter();
  usePageTitle(`${brandName(lang)} | ${w.chip}`);

  /* a blocked new tab: the designer opens here instead, as it did before */
  const open = () => {
    /* PARITY: use <Toast> — «فُتح مصمّم المتجر في تبويب جديد» / "The store designer opened in a new tab", with the
       designer's address and ↗ (mock-up themes-account.js:28) */
    if (!openDesigner()) router.push(DESIGNER_PATH);
  };

  return (
    <div className="dash min-h-screen bg-page">
      <DashboardBar active="store" subtabs={[w.chip]} activeSub={0} />

      <main data-lang-fade className="mx-auto max-w-[1280px] px-5 pb-[60px] pt-[26px] md:px-7">
        {/* PARITY: use <PageHead> — the eyebrow chip with the page's icon, the title with its last words in the purple
            script, and the line under it (mock-up themes-account.js:282) */}
        <span className="inline-flex items-center gap-2 rounded-full bg-dk-tint px-3.5 py-[7px] text-[12.5px] font-semibold leading-none text-dk-brand-ink">
          {brushIcon}
          {w.chip}
        </span>
        <div className="mb-[22px] mt-2.5">
          <h1 className="text-[32px] font-bold leading-tight">
            {w.headPre}
            <span className={accentLight}>{w.headAccent}</span>
          </h1>
          <p className="mt-1.5 max-w-[620px] text-muted">{w.line}</p>
        </div>

        {/* the dark card with the faint pattern: what the designer holds, and the button that opens it */}
        <section className="dark-pattern relative grid animate-[sp-up_.7s_cubic-bezier(.22,1,.36,1)_both] items-center gap-7 overflow-hidden rounded-[28px] border border-dk-ink bg-dk-ink p-6 text-white min-[900px]:grid-cols-[minmax(0,1fr)_minmax(0,.9fr)] min-[900px]:p-[34px]">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-[7px] text-[12.5px] font-semibold leading-none text-lavender">
              {/* an eyebrow without a page icon starts with the brand's small eight-point star */}
              <svg viewBox="-10 -10 20 20" width="11" height="11" fill="rgb(var(--lavender))" aria-hidden="true">
                <rect x="-6" y="-6" width="12" height="12" />
                <rect x="-6" y="-6" width="12" height="12" transform="rotate(45)" />
              </svg>
              {w.card}
            </span>
            <h2 className="mb-2.5 mt-3 text-[28px] font-bold leading-[1.25]">
              {w.h2Pre}
              <span className={accentDark}>{w.h2Accent}</span>
            </h2>
            <p className="m-0 max-w-[460px] leading-[1.7] text-[rgb(var(--muted-on-dark))]">{w.text}</p>
            <div className="mt-[22px] flex flex-wrap items-center gap-2.5">
              <a
                href={DESIGNER_PATH}
                target="_blank"
                rel="noopener"
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                  e.preventDefault();
                  open();
                }}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-full bg-brand px-[22px] py-3 text-sm font-semibold text-onink transition-transform duration-200 hover:-translate-y-px active:translate-y-0"
              >
                {extIcon}
                {w.open}
              </a>
              <span dir="ltr" className="rounded-full bg-white/[0.08] px-3 py-1.5 text-xs text-[rgb(var(--muted-on-dark))]">
                {STORE_PREFIX}
                {DESIGNER_PATH.slice(1)}
              </span>
            </div>
          </div>

          {/* a drawing of the designer: its side panel and a store on the canvas, with the purple cursor moving over it */}
          <div aria-hidden="true" className="relative grid h-[180px] grid-cols-[110px_1fr] gap-3 rounded-[18px] border border-white/[0.12] bg-white/[0.05] p-3.5 min-[900px]:h-[240px]">
            <div className="grid content-start gap-2 rounded-xl bg-white/[0.07] p-3">
              {["w-full", "w-[70%]", "w-full", "w-[55%]", "w-full"].map((c, i) => (
                <i key={i} className={`block h-2 rounded bg-white/[0.16] ${c}`} />
              ))}
            </div>
            <div className="relative overflow-hidden rounded-xl bg-white">
              <div className="absolute inset-0 grid grid-rows-[auto_1fr_auto] gap-2.5 bg-white p-3.5">
                <div className="flex items-center gap-2">
                  <i className="block h-[22px] w-[22px] rounded-[7px] bg-brand" />
                  <b className="block h-2 w-[70px] rounded bg-dk-ink" />
                  <span className="ms-auto block h-2 w-[90px] rounded bg-silver" />
                </div>
                <div className="grid content-end gap-1.5 rounded-[14px] bg-[linear-gradient(135deg,rgb(var(--lavender-wash)),rgb(var(--lavender-tint)))] p-3.5">
                  <b className="block h-2.5 w-[55%] rounded-[5px] bg-dk-ink" />
                  <span className="block h-[7px] w-[35%] rounded bg-dk-ink/[0.33]" />
                  <em className="mt-1 block h-5 w-16 rounded-full bg-dk-ink" />
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {[0, 1, 2, 3].map((i) => (
                    <i key={i} className="block h-[46px] rounded-[10px] bg-dk-soft" />
                  ))}
                </div>
              </div>
              <span className="sd-cursor absolute bottom-[30%] end-[26%] h-[18px] w-[18px] rounded-full bg-brand shadow-[0_0_0_6px_rgb(var(--brand)/.25)]" />
            </div>
          </div>
        </section>

        <div className="mt-[18px] flex animate-[sp-up_.7s_cubic-bezier(.22,1,.36,1)_.08s_both] flex-wrap gap-2.5">
          {/* PARITY: use <Button variant="ghost"> */}
          <Link href="/themes/mine" className="inline-flex items-center rounded-full border border-dk-line bg-white px-[18px] py-2.5 text-[13px] font-semibold transition hover:bg-dk-soft">
            {w.mine}
          </Link>
          <Link href="/themes" className="inline-flex items-center rounded-full border border-dk-line bg-white px-[18px] py-2.5 text-[13px] font-semibold transition hover:bg-dk-soft">
            {w.store}
          </Link>
        </div>
      </main>
    </div>
  );
}
