"use client";

import { motion } from "framer-motion";
import type { SectionConfig } from "./storefront/config";
import type { LegalPage } from "./diwan/platformSettings";
import { toast } from "./dash/Toast";
import type { Lang } from "./content";
import { designMine, type DesignOp } from "./store/design";
import { send, type Outcome } from "./store/memory";
import { notKept } from "./store/words";
import type { RichBi } from "./richDoc";

/* What the Info pages' list (InfoPages.tsx) and their full-page editor (InfoPageEditor.tsx) share */

export type Bi = { en: string; ar: string };
export type InfoPage = {
  id: number;
  type: 0 | 1 | 2; /* general, return policy, privacy and terms */
  published: boolean;
  footer: boolean;
  title: Bi;
  /* the page's text without formatting (search, footer, older pages); `rich` has the same text formatted */
  content: Bi;
  created: number;
  /* The elements of the page (text, products, banners...), built in the store designer like the home page */
  sections?: SectionConfig[];
  /* the formatted text per language, from the full-page editor's formatting bar (richDoc.ts) */
  rich?: RichBi;
  /* which of Bastah's three policies it is, when made from that policy's empty row (older stores' starting pages are
     known by their id, type and time: platformSettings.ts legalOf) */
  legal?: LegalPage;
  /* «استخدم السياسة التلقائية»: the policy's text follows Bastah's template (Diwan) and can't be edited */
  auto?: boolean;
  /* a policy of his own («+ سياسة جديدة»), listed under «السياسات» */
  pol?: boolean;
  /* its readable address in the store, /<store>?page=<address> (pageAddress.ts); none: its number */
  address?: string;
  /* the readable addresses it had before, newest first: a link shared with one still opens the page (pageAddress.ts) */
  was?: string[];
};

/** The most characters a page's title keeps (the dashboard's editor and the designer's page panel) */
export const PAGE_TITLE_MAX = 80;
/** A title within the limit: a longer one (pasted, or typed on) ends at its last whole word, never in the middle of one
    (pages test, 18 Dec 2026: «...الأردنية اله» in the store footer). A single word longer than the limit is cut at it. */
export function fitPageTitle(v: string, max = PAGE_TITLE_MAX): string {
  if (v.length <= max) return v;
  const cut = v.slice(0, max + 1);
  const at = cut.search(/\s\S*$/);
  return (at > 0 ? cut.slice(0, at) : v.slice(0, max)).trimEnd();
}
/** What a page's title box keeps of a change (`was`: the title before it), the one guard of every title box (the Info
    pages editor, the designer's page panel): null when it stays as it was, one more letter typed at the limit (the
    count says why: cutting back to the last whole word would take ~10 letters away on one key), else the title within
    the limit (a longer paste ends at its last whole word: fitPageTitle) */
export function typedPageTitle(v: string, was: string, max = PAGE_TITLE_MAX): string | null {
  if (v.length > max && v.length - was.length === 1) return null;
  return fitPageTitle(v, max);
}
/** The signs a title can't keep: < and > are taken out of every text of the store when it is saved (safe.ts cleanText),
    so he is told while he types, not after */
export const titleHasDroppedSigns = (v: string) => /[<>]/.test(v);
export const TITLE_SIGNS_WORDS = {
  en: "A title can't have the signs < and >, so they are left out when you save.",
  ar: "لا يمكن أن يحتوي العنوان على العلامتين < و >، لذلك تُحذفان عند الحفظ.",
};

/* the mock-up's colours (the purple palette): its ink, lines, soft fills and muted words */
export const field =
  "w-full rounded-xl border border-control bg-white px-3.5 text-sm text-fg outline-none transition placeholder:text-muted/80 focus:border-fg focus:shadow-[0_0_0_3px_rgb(var(--dark)/.1)]";
export const btnInk = `inline-flex items-center justify-center gap-2 rounded-full bg-btn-ink px-4 text-[13px] font-semibold text-white transition hover:-translate-y-px hover:bg-btn-ink-hover dk-press`;
export const sendPage = (op: DesignOp): Promise<Outcome> => send([op], { mine: designMine(op) });
export const notKeptToast = (lang: Lang, r: Exclude<Outcome, { result: "ok" }>) => toast({ key: "pg-save", title: notKept[lang][r.result], tone: "bad" });

/** A number for a new page that no page ever had: never the number of a deleted page that a link may still name, so a new
    page can never take over an old link (seconds since 2026 keep it past every number used before) */
export function newPageId(...lists: { id: number }[][]): number {
  const most = lists.flat().reduce((m, p) => Math.max(m, p.id), 0);
  return Math.max(most, 3, Math.floor((Date.now() - Date.UTC(2026, 0, 1)) / 1000)) + 1;
}

/** Whether another page already has this title in this language. Two pages may share a name: he is told, never stopped
    (owner, 17 Dec 2026, decision #31). `id`: the page being written ("new" or null for one not made yet). */
export function sameNamePage(list: { id: number; title: Bi }[], id: number | string | null, lang: Lang, title: string): boolean {
  const t = title.trim().replace(/\s+/g, " ").toLowerCase();
  return !!t && list.some((p) => p.id !== id && (p.title[lang] ?? "").trim().replace(/\s+/g, " ").toLowerCase() === t);
}
export const SAME_NAME_WORDS = {
  en: "Another page already has this name. You can still save, but customers may mix them up.",
  ar: "توجد صفحة أخرى بهذا الاسم. يمكنك الحفظ، لكن قد يخلط العملاء بينهما.",
};

/* ---------------------------------------------------------------- icons */

/* Two-tone icons (Keyline, as the mock-up gives them): the line in Dark and one shape in Lavender tint, no tile */
const TWO_TONE = "[--icon-line:rgb(var(--dark))] [--icon-tint:rgb(var(--lavender-tint))]";
export function Icon2({ tint, line, size = 22 }: { tint: React.ReactNode; line: React.ReactNode; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="var(--icon-line)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={`shrink-0 ${TWO_TONE}`}>
      <g className="fill-[var(--icon-tint)]" stroke="none">{tint}</g>
      {line}
    </svg>
  );
}
export const SHIELD = "M5.183 5.168C7.83 4.854 9.83 3.532 11.024 2.373C11.537 1.876 12.463 1.876 12.976 2.373C14.17 3.532 16.17 4.854 18.817 5.168C19.467 5.246 20 5.751 20 6.383V12.571C20 14.345 19.711 16.151 18.612 17.573C17.41 19.128 15.503 20.87 12.83 21.852C12.294 22.049 11.706 22.049 11.17 21.852C8.497 20.87 6.59 19.128 5.388 17.573C4.289 16.151 4 14.345 4 12.571V6.383C4 5.751 4.533 5.246 5.183 5.168Z";
/* the group pill's icon: the sidebar's page icon (two-tone) */
const PAGES_ICON = <Icon2 size={15} tint={<path d="M6 3h8l4 4v14H6V3Z" />} line={<path d="M6 3h8l4 4v14H6V3ZM14 3v4h4M9 12h6M9 16h6" />} />;
export const s18 = { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };

/* ---------------------------------------------------------------- the page head */

/* eyebrow pill with the page's icon, 32px title with its accent word, line, main button */
export function Head({ eyebrow, title, lead, right }: { eyebrow: string; title: [string, string]; lead?: string; right?: React.ReactNode }) {
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}>
      <span className="inline-flex items-center gap-2 rounded-full bg-dk-tint px-3.5 py-[7px] text-[12.5px] font-semibold leading-none text-dk-brand-ink">
        {PAGES_ICON}
        {eyebrow}
      </span>
      <div className="mb-[22px] mt-2.5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[32px] font-bold leading-[1.2] text-fg">
            {title[0]}
            <span className="sp-calli">{title[1]}</span>
          </h1>
          {lead && <p className="mt-1.5 max-w-[620px] text-[15px] text-muted">{lead}</p>}
        </div>
        {right}
      </div>
    </motion.div>
  );
}

/* a section that fades up when it scrolls into view (the mock-up's «reveal») */
export function Reveal({ children, className = "", delay = 0 }: { children: React.ReactNode; className?: string; delay?: number }) {
  return (
    <motion.div initial={{ opacity: 0, y: 14 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-20px" }} transition={{ duration: 0.5, delay, ease: [0.22, 1, 0.36, 1] }} className={className}>
      {children}
    </motion.div>
  );
}

export type Draft = {
  /* which opening of the editor this is: each has an editor of its own, kept while it is open (another dashboard or store
     language, or the page made by its first save, never starts it again and drops what he typed) */
  no: number;
  id: number | "new";
  legal: LegalPage | null;
  pol: boolean;
  type: 0 | 1 | 2;
  title: string;
  published: boolean;
  footer: boolean;
  auto: boolean;
  /* its readable address as he types it (pageAddress.ts; "" for none) */
  address: string;
};
