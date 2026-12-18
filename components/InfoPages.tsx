"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { SEARCH_OPEN } from "./searchSources";
import { brandName } from "./content";
import type { SectionConfig } from "./storefront/config";
import { sanitizePages } from "./safeDesign";
import { cleanLine, cleanLines, visibleLength } from "./safe";
import { DashboardBar } from "./DashboardBar";
import { usePrefs } from "./Prefs";
import { publicSettings, refreshPublicSettings, usePublicSettings } from "./platformPublic";
import { LEGAL_PAGES, legalOf, legalStarter, type LegalPage } from "./diwan/platformSettings";
import { sendNow, takeServerCopy } from "./serverSync";
import { StatefulButton, useSaveState } from "./StatefulButton";
import type { Lang } from "./content";
import { usePageTitle } from "./pageTitle";
import { onServer } from "./merchantApi";
import { loadSetup } from "./setup";
import { storeUrl } from "./siteAddress";
import { keptOldAddresses, keptPageAddress, pageAddressProblem, pageParam, PAGE_ADDRESS_MAX, typedPageAddress, type PageAddressProblem } from "./pageAddress";
import { loadConfig, loadDesignDraft, storeIsLive } from "./storefront/storage";
import { myOnlyLang, useStoreLanguage } from "./storefront/storeLanguageNow";
import { designLinksTo } from "./storefront/categoryLinks";
import { plainToRich, richEmpty, richLength, richOf, richPlain, RICH_MAX, type RichBi, type RichDoc } from "./richDoc";
import { docHtml, fillEditor, readEditor, readPastedHtml } from "./richText";
import { EmptyState } from "./dash/EmptyState";
import { storageEventIs } from "./demoSandbox";

type Bi = { en: string; ar: string };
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

const KEY = "seen-pages";
/* The list of pages in use: the store's own */
const scope = KEY;
export const pagesScope = () => scope;
/* The pages a ready theme brings (9101 and up) were once saved in the store's own list; they belong to their theme only */
const themePage = (id: number) => id >= 9100 && id < 9300;

/* The info pages, as the mock-up draws them (work-in-progress-dashboard-diwan.html + wip/marketing-pages-support.js
   «22 · info pages»): two screens, «السياسات» (Bastah's return, terms and privacy policies, then his own) and «الصفحات»
   (his other pages), each opening a full-page editor with a formatting bar and a side panel.

   Policies start empty (owner, 9 Dec): a store has no return, terms or privacy page until he turns on «استخدم السياسة
   التلقائية» (the text then follows the template Bastah's staff write in Diwan, store_legal_templates, and is locked) or
   writes his own. A store that started before this keeps the pages it has (their old plain text reads as before).
   Each part of the editor can be switched off in Diwan (platform setting info_pages; the server keeps to it too). */

/* the mock-up's colours (the purple palette): its ink, lines, soft fills and muted words */
const field =
  "w-full rounded-xl border border-control bg-white px-3.5 text-sm text-fg outline-none transition placeholder:text-muted/80 focus:border-fg focus:shadow-[0_0_0_3px_rgb(var(--dark)/.1)]";
/* PARITY: use the shared dark button (dark «ink» button and the ghost one; the shared buttons are built on build-shared-2026-12-13) */
const btnInk = `inline-flex items-center justify-center gap-2 rounded-full bg-btn-ink px-4 text-[13px] font-semibold text-white transition hover:-translate-y-px hover:bg-btn-ink-hover active:scale-[.97]`;
const btnGhost = "inline-flex items-center justify-center gap-2 rounded-full border border-dk-line bg-white px-4 text-[13px] font-semibold text-fg transition hover:-translate-y-px active:scale-[.97]";

/* the links named in a note about the links to a page: their words, else how many */
const linkList = (names: string[], count: number, l: Lang) =>
  l === "ar"
    ? names.length ? `: ${names.map((x) => `«${x}»`).join("، ")}` : count === 1 ? " (رابط واحد)" : ` (${count} روابط)`
    : names.length ? `: ${names.map((x) => `“${x}”`).join(", ")}` : count === 1 ? " (1 link)" : ` (${count} links)`;

/** The links of his store that lead to page `id` (pages test #12): in his store design (the one on the store and the
    designer's draft, which he may publish) and in the blocks of his other pages, named by their words (a page's block
    with the page's title before it) */
function linksToPage(id: number, pages: readonly InfoPage[], lang: Lang): { names: string[]; count: number } {
  const other = lang === "ar" ? "en" : "ar";
  const only = myOnlyLang(publicSettings().store_english.on);
  const leads = (l: string) => l.trim() === `page:${id}`;
  const names: string[] = [];
  let count = 0;
  try {
    const live = designLinksTo(loadConfig(), leads, lang, only);
    const draft = loadDesignDraft();
    const next = draft ? designLinksTo(draft, leads, lang, only) : null;
    count += Math.max(live.count, next?.count ?? 0);
    names.push(...live.names, ...(next?.names ?? []));
  } catch {
    /* no design kept in this browser */
  }
  for (const p of pages) {
    if (p.id === id || !p.sections?.length) continue;
    const u = designLinksTo({ sections: p.sections }, leads, lang, only);
    if (!u.count) continue;
    count += u.count;
    const title = p.title[lang]?.trim() || p.title[other]?.trim();
    names.push(...(u.names.length ? u.names.map((n) => (title ? `${title} › ${n}` : n)) : title ? [title] : []));
  }
  return { names: names.filter((n, i) => names.indexOf(n) === i), count };
}

const copy = {
  en: {
    group: "Info pages",
    policies: "Policies",
    pagesTab: "Pages",
    polH1: ["Policies that ", "build trust"],
    polLead: "They start empty. Turn on “Use automated policy” inside a policy to have Bastah fill it from its templates, or write it yourself.",
    polNote: "These templates are not legal advice. You are responsible for making sure they are accurate and comply with the laws that apply.",
    newPol: "New policy",
    yours: "Your pages",
    yoursLead: "About us, size guide, FAQ and any page you add.",
    newPage: "New page",
    searchPh: "Search for a page",
    sort: "Sort",
    sorts: ["Newest first", "Title"],
    visible: "Visible",
    hidden: "Hidden",
    empty: "Empty",
    auto: "Automated",
    emptyTitle: "No pages yet",
    emptyHint: "Add a page such as About us or Shipping information.",
    noMatch: "No pages match your search",
    untitled: "Untitled page",
    back: "Back to Policies",
    backPages: "Back to Pages",
    pathPol: "Policies",
    pathPages: "Info pages · Pages",
    addPage: ["Add a ", "page"],
    editPage: ["Edit ", "page"],
    addPol: ["Add a ", "policy"],
    editPol: ["Edit ", "policy"],
    visit: "View page",
    soon: "Your store isn't live yet",
    unpublished: "Make this page visible and save it to view it",
    titleL: "Title",
    titlePh: "For example: About us, size guide, FAQ",
    polTitlePh: "For example: Shipping policy, Warranty policy",
    contentL: "Content",
    contentPh: "Write the page content here",
    polPh: "Empty. Turn on “Use automated policy” above to have Bastah fill it, or write here.",
    ownPh: "Write your policy here: for example shipping, warranty or contact.",
    tools: "Formatting",
    blockType: "Text style",
    para: "Paragraph",
    h2: "Heading",
    h3: "Subheading",
    bold: "Bold",
    italic: "Italic",
    underline: "Underline",
    aStart: "Align left",
    aCenter: "Center",
    aEnd: "Align right",
    link: "Link",
    ul: "Bulleted list",
    ol: "Numbered list",
    clear: "Clear formatting",
    linkAdd: "Add link",
    linkBad: "Enter a link that starts with https://, mailto: or tel:",
    vis: "Visibility",
    footer: "Show the page link in the store footer",
    footerHint: "If you turn this off, the link is hidden from your store footer.",
    save: "Save",
    saved: "Page saved",
    cancel: "Cancel",
    delete: "Delete page",
    deleteAsk: "Delete this page? This cannot be undone.",
    /* the links of his store design that lead to the page (menu test #5) */
    linksHere: (names: string[], count: number) => `Your store links to this page${linkList(names, count, "en")}. Once it's deleted, customers won't see ${count === 1 ? "that link" : "those links"}: change ${count === 1 ? "it" : "them"} in the store designer.`,
    /* the same links while the page is hidden (pages test #12) */
    linksHidden: (names: string[], count: number) => `Your store links to this page${linkList(names, count, "en")}. While it is hidden, customers don't see ${count === 1 ? "that link" : "those links"}.`,
    /* its address changed: old links still open it (pageAddress.ts keptOldAddresses) */
    addressMoved: (old: string) => `Links with the old address (\u2066?page=${old}\u2069) keep working: they open this page at its new address.`,
    deleteYes: "Yes, delete",
    errTitle: "Enter the page title",
    /* a store in both languages, a page missing its title or text in one of them (missingIn) */
    missing: { en: "English missing", ar: "Arabic missing" } as Record<Lang, string>,
    missingHint: (l: Lang) =>
      l === "en"
        ? "Your store has two languages, and this page is missing its English title or text. Visitors who read your store in English won't see all of it. To write it in English, save the page, then switch the dashboard to English and open it again."
        : "Your store has two languages, and this page is missing its Arabic title or text. Visitors who read your store in Arabic won't see all of it. To write it in Arabic, save the page, then switch the dashboard to العربية and open it again.",
    /* the page's readable address (pageAddress.ts) */
    addressL: "Page address (Optional)",
    addressHint: "A short name in English letters for the page's link, like about. Empty: the link uses the page's number. Links with the number keep working.",
    addressErr: { short: "Use at least 2 letters or digits.", digits: "Add at least one letter: numbers alone are page numbers.", reserved: "Your store uses this word itself. Choose another.", taken: "Another of your pages has this address." } as Record<PageAddressProblem, string>,
    errContent: "Write some content for the page",
    errLong: "The content is longer than 10,000 characters.",
    autoUse: "Use automated policy",
    autoOn: "The text stays the same as Bastah's template and updates with it. Turn it off to write your own.",
    autoOff: "You're writing the text yourself. Turn it on to put Bastah's template back in place of your edits.",
    autoEmpty: "This policy is empty. Turn it on to have Bastah fill it with ready text from its templates, or write your own.",
    lockNote: "The text is locked because it's automated. Turn off “Use automated policy” to edit it.",
    autoBack: "Bastah's template is back",
    autoLeft: "You can edit the text now",
    disc1: "This template is not legal advice, and you are responsible for making sure it is accurate and complies with the laws that apply. By using it you agree to the",
    discLink: "disclaimer",
    disc2: "This template may not cover recent legal changes, and Bastah does not guarantee its accuracy or completeness. Seek advice from a licensed lawyer where you operate. Bastah accepts no liability for your use of this template or for any action taken or not taken based on it.",
    disc3: "This is an automated policy from a template Bastah provides. Review the text to make sure it matches how your store works. While this option is on, your policy updates when Bastah updates the template. You are responsible for keeping a record of changes to your policies.",
  },
  ar: {
    group: "الصفحات التعريفية",
    policies: "السياسات",
    pagesTab: "الصفحات",
    polH1: ["سياسات ", "تبني الثقة"],
    polLead: "تبدأ فارغة. شغّل «استخدم السياسة التلقائية» داخل السياسة لتملأها بسطة من قوالبها، أو اكتبها بنفسك.",
    polNote: "هذه القوالب ليست استشارة قانونية. أنت مسؤول عن التأكد من دقتها ومطابقتها للقوانين المعمول بها.",
    newPol: "سياسة جديدة",
    yours: "صفحاتك",
    yoursLead: "من نحن، دليل المقاسات، الأسئلة الشائعة، وأي صفحة تضيفها.",
    newPage: "صفحة جديدة",
    searchPh: "ابحث عن صفحة",
    sort: "ترتيب",
    sorts: ["الأحدث أولًا", "العنوان"],
    visible: "ظاهرة",
    hidden: "مخفية",
    empty: "فارغة",
    auto: "تلقائية",
    emptyTitle: "لا توجد صفحات بعد",
    emptyHint: "أضف صفحة مثل من نحن أو معلومات الشحن.",
    noMatch: "لا توجد صفحات مطابقة لبحثك",
    untitled: "صفحة بدون عنوان",
    back: "رجوع إلى السياسات",
    backPages: "رجوع إلى الصفحات",
    pathPol: "السياسات",
    pathPages: "الصفحات التعريفية · الصفحات",
    addPage: ["إضافة ", "صفحة"],
    editPage: ["تعديل ", "الصفحة"],
    addPol: ["إضافة ", "سياسة"],
    editPol: ["تعديل ", "السياسة"],
    visit: "زيارة الصفحة",
    soon: "متجرك غير منشور بعد",
    unpublished: "اجعل هذه الصفحة ظاهرة واحفظها لتتمكن من زيارتها",
    titleL: "العنوان",
    titlePh: "مثال: من نحن، دليل المقاسات، الأسئلة الشائعة",
    polTitlePh: "مثال: سياسة الشحن، سياسة الضمان",
    contentL: "المحتوى",
    contentPh: "اكتب محتوى الصفحة هنا",
    polPh: "فارغة. شغّل «استخدم السياسة التلقائية» في الأعلى لتملأها بسطة، أو اكتب هنا.",
    ownPh: "اكتب سياستك هنا: مثل سياسة الشحن أو الضمان أو التواصل.",
    tools: "أدوات التنسيق",
    blockType: "نوع النص",
    para: "فقرة",
    h2: "عنوان",
    h3: "عنوان فرعي",
    bold: "عريض",
    italic: "مائل",
    underline: "تسطير",
    aStart: "محاذاة لليمين",
    aCenter: "توسيط",
    aEnd: "محاذاة لليسار",
    link: "رابط",
    ul: "قائمة نقطية",
    ol: "قائمة مرقّمة",
    clear: "إزالة التنسيق",
    linkAdd: "إضافة الرابط",
    linkBad: "اكتب رابطًا يبدأ بـ https:// أو mailto: أو tel:",
    vis: "الظهور",
    footer: "عرض رابط الصفحة في تذييل الموقع",
    footerHint: "عند إلغاء التفعيل، سيُخفى رابط الصفحة من تذييل موقع متجرك.",
    save: "حفظ",
    saved: "تم حفظ الصفحة",
    cancel: "إلغاء",
    delete: "حذف الصفحة",
    deleteAsk: "هل تريد حذف هذه الصفحة؟ لا يمكن التراجع عن ذلك.",
    linksHere: (names: string[], count: number) => `في متجرك روابط إلى هذه الصفحة${linkList(names, count, "ar")}. بعد حذفها لن يرى العملاء ${count === 1 ? "هذا الرابط" : "هذه الروابط"}، فغيّر${count === 1 ? "ه" : "ها"} من مصمم المتجر.`,
    linksHidden: (names: string[], count: number) => `في متجرك روابط إلى هذه الصفحة${linkList(names, count, "ar")}. ما دامت مخفية لا يرى العملاء ${count === 1 ? "هذا الرابط" : "هذه الروابط"}.`,
    addressMoved: (old: string) => `تبقى الروابط التي فيها الرابط القديم (\u2066?page=${old}\u2069) تعمل، وتفتح هذه الصفحة على رابطها الجديد.`,
    deleteYes: "نعم، احذف",
    errTitle: "أدخل عنوان الصفحة",
    missing: { en: "ينقصها الإنجليزية", ar: "ينقصها العربية" } as Record<Lang, string>,
    missingHint: (l: Lang) =>
      l === "en"
        ? "متجرك بلغتين، وهذه الصفحة ينقصها العنوان أو النص بالإنجليزية. لن يراها زوار متجرك بالإنجليزية كاملة. لتكتبها بالإنجليزية احفظ الصفحة، ثم بدّل لغة لوحة التحكم إلى English وافتحها من جديد."
        : "متجرك بلغتين، وهذه الصفحة ينقصها العنوان أو النص بالعربية. لن يراها زوار متجرك بالعربية كاملة. لتكتبها بالعربية احفظ الصفحة، ثم بدّل لغة لوحة التحكم إلى العربية وافتحها من جديد.",
    addressL: "رابط الصفحة (اختياري)",
    addressHint: "اسم قصير بأحرف إنجليزية لرابط الصفحة، مثل about. إن تركته فارغًا يستخدم الرابط رقم الصفحة، وتبقى الروابط التي فيها الرقم تعمل.",
    addressErr: { short: "استخدم حرفين أو رقمين على الأقل.", digits: "أضف حرفًا واحدًا على الأقل، فالأرقام وحدها أرقام صفحات.", reserved: "يستخدم متجرك هذه الكلمة نفسها. اختر غيرها.", taken: "صفحة أخرى من صفحاتك تستخدم هذا الرابط." } as Record<PageAddressProblem, string>,
    errContent: "اكتب محتوى للصفحة",
    errLong: "المحتوى أطول من 10,000 حرف.",
    autoUse: "استخدم السياسة التلقائية",
    autoOn: "يبقى النص مطابقًا لقالب بسطة ويتحدّث معه. أوقفه لتكتب نصك بنفسك.",
    autoOff: "أنت تكتب النص بنفسك. شغّله ليعود نص قالب بسطة مكان تعديلاتك.",
    autoEmpty: "هذه السياسة فارغة. شغّله لتملأها بسطة بنص جاهز من قوالبها، أو اكتب نصك بنفسك.",
    lockNote: "النص مقفل لأنه تلقائي. أوقف «استخدم السياسة التلقائية» لتعديله.",
    autoBack: "عاد نص قالب بسطة",
    autoLeft: "يمكنك تعديل النص الآن",
    disc1: "هذا القالب ليس استشارة قانونية، وأنت مسؤول عن التأكد من دقته ومطابقته للقوانين المعمول بها. باستخدامه فإنك توافق على",
    discLink: "إخلاء المسؤولية",
    disc2: "قد لا يشمل هذا القالب آخر التعديلات القانونية، ولا تضمن بسطة دقته أو اكتماله. استشر محاميًا مرخّصًا حيث تعمل. لا تتحمل بسطة أي مسؤولية عن استخدامك لهذا القالب أو عن أي إجراء يُتّخذ أو لا يُتّخذ بناءً عليه.",
    disc3: "هذه سياسة تلقائية من قالب تضعه بسطة. راجع النص لتتأكد أنه يطابق طريقة عمل متجرك. ما دام هذا الخيار مفعّلًا، تتحدّث سياستك عندما تحدّث بسطة القالب. أنت مسؤول عن الاحتفاظ بسجل التغييرات على سياساتك.",
  },
};

/* The store designer keeps the pages he changes there in its own unsaved copy (its draft) until he presses Save, like
   the rest of the design: while the designer is open, load() reads that copy and savePages() writes to it, so its
   preview, page list and link lists show his work while customers still see the saved pages (owner's rule: nothing goes
   live before Save). Set by components/designer/Designer.tsx while it is open; null everywhere else. */
let draftCopy: (() => InfoPage[] | undefined) | null = null;
let draftWrite: ((list: InfoPage[]) => void) | null = null;
export function setDesignerPages(read: (() => InfoPage[] | undefined) | null, write: ((list: InfoPage[]) => void) | null) {
  draftCopy = read;
  draftWrite = write;
}

export function load(): InfoPage[] {
  const d = draftCopy?.();
  if (d) return d;
  return loadSaved();
}

/** The pages as saved (what customers see), never the designer's unsaved copy */
export function loadSaved(): InfoPage[] {
  try {
    const raw = localStorage.getItem(scope);
    if (raw) {
      /* Pages saved in this browser are checked before they are used (see safeDesign.ts) */
      const list = (sanitizePages(JSON.parse(raw)) ?? []) as InfoPage[];
      if (scope !== KEY || !list.some((x) => themePage(x.id))) return list;
      const own = list.filter((x) => !themePage(x.id));
      localStorage.setItem(KEY, JSON.stringify(own));
      return own;
    }
  } catch {
    /* fall through to the defaults */
  }
  return starterPages();
}

/** The pages a store has before it saved any of its own: none. Its policies start empty (owner, 9 Dec): he fills each
    with «استخدم السياسة التلقائية» or writes it (a store live from before keeps its filled copy: server/legalPages.ts). */
export function starterPages(): InfoPage[] {
  return [];
}

/** Saves the list of pages (the same list the Info pages dashboard shows) */
export function savePages(list: InfoPage[]): boolean {
  if (draftWrite) {
    draftWrite(list);
    return true;
  }
  return saveSavedPages(list);
}

/** Saves the list of pages for real (the designer's Save), never into the designer's unsaved copy */
export function saveSavedPages(list: InfoPage[]): boolean {
  try {
    localStorage.setItem(scope, JSON.stringify(scope === KEY ? list.filter((x) => !themePage(x.id)) : list));
    return true;
  } catch {
    return false;
  }
}

/* His unsaved changes to the pages (the designer's draft keeps these): see pageChanges.ts */
export { keptPageChanges, pageChanges, withPageChanges, type PageChanges } from "./pageChanges";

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

/* Ready pages a merchant can start a new page from. The text is a starting point he can edit. It never repeats the page's
   name: the page shows its title above it, and a renamed page kept the old name in its first line (designer notes) */
export const pageTemplates: { id: string; name: Bi; title: Bi; content: Bi }[] = [
  {
    id: "about",
    name: { en: "About us", ar: "من نحن" },
    title: { en: "About us", ar: "من نحن" },
    content: {
      en: "We are a small team that loves what we sell. Every piece in our store is picked with care, and we are always happy to hear from you.\n\nTell your story here: who you are, when you started, and what makes your store different.",
      ar: "نحن فريق صغير يحب ما يبيعه. كل قطعة في متجرنا مختارة بعناية، ويسعدنا دائمًا أن نسمع منك.\n\nاحكِ قصتك هنا: من أنتم، ومتى بدأتم، وما الذي يميّز متجركم.",
    },
  },
  {
    id: "shipping",
    name: { en: "Shipping information", ar: "معلومات الشحن" },
    title: { en: "Shipping information", ar: "معلومات الشحن" },
    content: {
      en: "We deliver to Irbid, Amman and Salt. Orders are prepared within 1 to 2 working days, and delivery usually takes 1 to 3 days after that.\n\nYou will get a message when your order is on its way. Write your delivery prices and any free-delivery offer here.",
      ar: "نوصّل إلى إربد وعمّان والسلط. نجهّز الطلبات خلال يوم إلى يومين عمل، ويستغرق التوصيل عادةً من يوم إلى 3 أيام بعد ذلك.\n\nستصلك رسالة عندما يكون طلبك في الطريق. اكتب هنا أسعار التوصيل وأي عرض توصيل مجاني.",
    },
  },
  {
    id: "sizes",
    name: { en: "Size guide", ar: "دليل المقاسات" },
    title: { en: "Size guide", ar: "دليل المقاسات" },
    content: {
      en: "Choose your size by your chest and waist measurements. If you are between two sizes, we suggest the bigger one for a relaxed fit.\n\nAdd your size table here.",
      ar: "اختر مقاسك حسب قياس الصدر والخصر. وإن كنت بين مقاسين ننصحك بالأكبر لقصّة مريحة.\n\nأضف جدول المقاسات هنا.",
    },
  },
  {
    id: "contact",
    name: { en: "Contact us", ar: "تواصل معنا" },
    title: { en: "Contact us", ar: "تواصل معنا" },
    content: {
      en: "Questions about an order or a product? Message us and we will reply as soon as we can.\n\nAdd your phone number, WhatsApp, email and working hours here.",
      ar: "عندك سؤال عن طلب أو منتج؟ راسلنا وسنرد عليك بأسرع وقت.\n\nأضف هنا رقم هاتفك وواتساب وبريدك الإلكتروني وأوقات العمل.",
    },
  },
  {
    id: "faq",
    name: { en: "FAQ", ar: "الأسئلة الشائعة" },
    title: { en: "FAQ", ar: "الأسئلة الشائعة" },
    content: {
      en: "How long does delivery take?\nUsually 1 to 3 days after we prepare your order.\n\nCan I exchange an item?\nYes, within 7 days if it is unused.\n\nAdd your own questions and answers here.",
      ar: "كم يستغرق التوصيل؟\nعادةً من يوم إلى 3 أيام بعد تجهيز طلبك.\n\nهل يمكنني استبدال منتج؟\nنعم، خلال 7 أيام إن كان غير مستخدم.\n\nأضف أسئلتك وأجوبتك هنا.",
    },
  },
  {
    id: "blank",
    name: { en: "Blank page", ar: "صفحة فارغة" },
    title: { en: "", ar: "" },
    content: { en: "", ar: "" },
  },
];

/* ---------------------------------------------------------------- icons */

/* Two-tone icons (Keyline, as the mock-up gives them): the line in Dark and one shape in Lavender tint, no tile */
const TWO_TONE = "[--icon-line:rgb(var(--dark))] [--icon-tint:rgb(var(--lavender-tint))]";
function Icon2({ tint, line, size = 22 }: { tint: React.ReactNode; line: React.ReactNode; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="var(--icon-line)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={`shrink-0 ${TWO_TONE}`}>
      <g className="fill-[var(--icon-tint)]" stroke="none">{tint}</g>
      {line}
    </svg>
  );
}
const SHIELD = "M5.183 5.168C7.83 4.854 9.83 3.532 11.024 2.373C11.537 1.876 12.463 1.876 12.976 2.373C14.17 3.532 16.17 4.854 18.817 5.168C19.467 5.246 20 5.751 20 6.383V12.571C20 14.345 19.711 16.151 18.612 17.573C17.41 19.128 15.503 20.87 12.83 21.852C12.294 22.049 11.706 22.049 11.17 21.852C8.497 20.87 6.59 19.128 5.388 17.573C4.289 16.151 4 14.345 4 12.571V6.383C4 5.751 4.533 5.246 5.183 5.168Z";
const PIC: Record<LegalPage | "own", React.ReactNode> = {
  own: <Icon2 tint={<path d={SHIELD} />} line={<path d={`M8 12L10.667 15L16 9M${SHIELD.slice(1)}`} />} />,
  returns: <Icon2 tint={<circle cx="12" cy="12" r="9" />} line={<path d="M6.5 9.5h11M14.5 6.5l3 3-3 3M17.5 14.5h-11M9.5 11.5l-3 3 3 3" />} />,
  terms: (
    <Icon2
      tint={<path d="M7 3.5h7l4.5 4.5V19a1.5 1.5 0 0 1-1.5 1.5H7A1.5 1.5 0 0 1 5.5 19V5A1.5 1.5 0 0 1 7 3.5Z" />}
      line={<path d="M7 3.5h7l4.5 4.5V19a1.5 1.5 0 0 1-1.5 1.5H7A1.5 1.5 0 0 1 5.5 19V5A1.5 1.5 0 0 1 7 3.5ZM14 3.5V8h4.5M8.5 12.5h7M8.5 16h4.5" />}
    />
  ),
  privacy: (
    <Icon2
      tint={<path d="M6.5 10.5h11a1.5 1.5 0 0 1 1.5 1.5v7a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19v-7a1.5 1.5 0 0 1 1.5-1.5Z" />}
      line={<path d="M6.5 10.5h11a1.5 1.5 0 0 1 1.5 1.5v7a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19v-7a1.5 1.5 0 0 1 1.5-1.5ZM8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5M12 14.5v2" />}
    />
  ),
};
/* the group pill's icon: the sidebar's page icon (two-tone) */
const PAGES_ICON = <Icon2 size={15} tint={<path d="M6 3h8l4 4v14H6V3Z" />} line={<path d="M6 3h8l4 4v14H6V3ZM14 3v4h4M9 12h6M9 16h6" />} />;
const CHEVRON = (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="justify-self-end text-muted ltr:-scale-x-100">
    <path d="M10 3.5L5.5 8l4.5 4.5" />
  </svg>
);
const s18 = { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };

/* ---------------------------------------------------------------- the page head */

/* PARITY: use <PageHead> (eyebrow pill with the page's icon, 32px title with its accent word, line, main button; built on
   build-shared-2026-12-13). Drawn here with the page's own words until then. */
function Head({ eyebrow, title, lead, right }: { eyebrow: string; title: [string, string]; lead?: string; right?: React.ReactNode }) {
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

/* the list badges: «ظاهرة» green, «مخفية» / «فارغة» grey, 8px corners and no dot */
function Badge({ on, children }: { on: boolean; children: React.ReactNode }) {
  return <span className={`inline-flex justify-self-end whitespace-nowrap rounded-lg px-2.5 py-0.5 text-[13px] font-semibold leading-5 ${on ? "bg-success-fill text-fg" : "bg-silver text-dk-ink-2"}`}>{children}</span>;
}

/** Whether a page of his is missing its words in a language of a store in both (pages test, 18 Dec 2026): no title in
    it, or text in the other language but none in it. His customers in that language don't see all of it (a page with
    nothing in it shows them the other one's words, with a note, and has no footer link: storefront/useStoreData.ts). An automated policy is never: Bastah writes both. */
export function missingIn(p: Pick<InfoPage, "title" | "content" | "rich" | "auto">, l: Lang, autoOn: boolean): boolean {
  if (autoOn && p.auto === true) return false;
  const text = (x: Lang) => !!p.content?.[x]?.trim() || !richEmpty(p.rich?.[x]);
  return !p.title?.[l]?.trim() || (text(l === "ar" ? "en" : "ar") && !text(l));
}
/* the «ينقصها الإنجليزية» / "English missing" chip beside a page's badge */
function MissingChip({ children }: { children: React.ReactNode }) {
  return <span className="inline-flex whitespace-nowrap rounded-lg bg-dk-warn-tint px-2.5 py-0.5 text-[13px] font-semibold leading-5 text-dk-warn">{children}</span>;
}

/* a section that fades up when it scrolls into view (the mock-up's «reveal») */
function Reveal({ children, className = "", delay = 0 }: { children: React.ReactNode; className?: string; delay?: number }) {
  return (
    <motion.div initial={{ opacity: 0, y: 14 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-20px" }} transition={{ duration: 0.5, delay, ease: [0.22, 1, 0.36, 1] }} className={className}>
      {children}
    </motion.div>
  );
}

/* ---------------------------------------------------------------- the screens */

type Draft = {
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

/** One of the two info-page screens: «السياسات» (/pages) or «الصفحات» (/pages/mine), each with its full-page editor */
export function InfoPages({ screen }: { screen: "policies" | "pages" }) {
  const { lang } = usePrefs();
  const c = copy[lang];
  const other = lang === "ar" ? "en" : "ar";
  /* what Diwan has on (platform setting info_pages) and Bastah's policy templates */
  const ps = usePublicSettings();
  const sw = ps.info_pages;

  const [pages, setPages] = useState<InfoPage[]>([]);
  const [ready, setReady] = useState(false);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState(0);
  const [draft, setDraft] = useState<Draft | null>(null);
  const pagesNow = useRef<InfoPage[]>([]);
  /* the list as read from storage (see the save below) */
  const loadedList = useRef<InfoPage[] | null>(null);
  /* the store's link name, once the store is on Bastah's server and live (its pages open at their own address then) */
  const [liveSlug, setLiveSlug] = useState("");
  useEffect(() => {
    pagesNow.current = pages;
  }, [pages]);

  /* the pages' words he writes: in the dashboard's language, but in a store in one language always in that one (its «لغة
     المتجر» / "Store language", storeEnglish.ts), so his customers read what he writes here */
  const storeLang = useStoreLanguage();
  const tl: Lang = storeLang === "both" ? lang : storeLang;
  const t = (b: Bi) => b[tl] || b[tl === "ar" ? "en" : "ar"];
  /* a store in both languages: the chip of the language a page is missing its words in (the dashboard's other one first) */
  const missingChip = (p: InfoPage) => {
    const l = storeLang === "both" ? ([other, lang] as Lang[]).find((x) => missingIn(p, x, sw.auto)) : undefined;
    return l ? <MissingChip>{c.missing[l]}</MissingChip> : null;
  };
  usePageTitle(`${brandName(lang)} | ${screen === "policies" ? c.policies : c.pagesTab}`);
  useEffect(() => setLiveSlug(onServer() && storeIsLive() ? loadSetup()?.slug ?? "" : ""), []);

  /* a policy: one of Bastah's three, or his own (while Diwan has his own policies on) */
  const isPol = (p: InfoPage) => !!legalOf(p) || (sw.ownPolicies && p.pol === true);

  useEffect(() => {
    /* A store with no pages saved in this browser takes the server's copy first (a store live from before has its
       filled policies there: server/legalPages.ts). With none there either it starts with none. */
    let gone = false;
    let saved = true;
    try {
      saved = localStorage.getItem(pagesScope()) !== null;
    } catch {
      /* storage blocked: nothing is kept anyway */
    }
    void (saved ? Promise.resolve(true) : Promise.all([refreshPublicSettings(), takeServerCopy(pagesScope())]).then(([, took]) => took)).then((had) => {
      if (gone) return;
      const list = load();
      loadedList.current = had ? list : null;
      setPages(list);
      pagesNow.current = list;
      setReady(true);
      openFromAddress();
    });
    /* His save was merged with another device's pages (serverSync.ts mergeStale), or another tab changed them: take that
       list, so this page never writes its older one back over it */
    const onStorage = (e: StorageEvent) => {
      if (!storageEventIs(e, pagesScope())) return;
      const list = load();
      loadedList.current = list;
      setPages(list);
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener(SEARCH_OPEN, openFromAddress);
    return () => {
      gone = true;
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(SEARCH_OPEN, openFromAddress);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* The dashboard search links here with ?open=ID: that page opens in the editor (one of the other screen opens there;
     an unknown id: just the list). The address loses ?open so a reload doesn't open it again. */
  function openFromAddress() {
    const url = new URL(window.location.href);
    const want = url.searchParams.get("open");
    if (want === null) return;
    url.searchParams.delete("open");
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
    const hit = pagesNow.current.find((x) => x.id === Number(want));
    if (!hit) return;
    const pol = !!legalOf(hit) || (publicSettings().info_pages.ownPolicies && hit.pol === true);
    if (pol !== (screen === "policies")) {
      window.location.replace(`${pol ? "/pages" : "/pages/mine"}?open=${hit.id}`);
      return;
    }
    openPage(hit);
  }

  /* the list as read from storage is not saved back (only a change he makes is), so opening the page on a device with
     an older copy never sends that copy over a newer one */
  useEffect(() => {
    if (!ready || pages === loadedList.current) return;
    savePages(pages);
  }, [pages, ready]);

  const openPage = (p: InfoPage) => {
    const legal = legalOf(p);
    setDraft({
      id: p.id,
      legal,
      pol: !legal && p.pol === true,
      type: p.type,
      /* only this language's text: the other language's shows faded in the box (below); an automated policy's title is
         the template's as it is now */
      title: legal && sw.auto && p.auto === true ? publicSettings().store_legal_templates[legal].title[tl] || p.title[tl] : p.title[tl],
      published: p.published,
      footer: p.footer,
      auto: !!legal && sw.auto && p.auto === true,
      address: p.address ?? "",
    });
    window.scrollTo({ top: 0 });
  };
  /* an empty policy row: the editor opens with the template's title and no text (it is made when he saves) */
  const openEmptyPolicy = (k: LegalPage) => {
    const tpl = publicSettings().store_legal_templates[k];
    setDraft({ id: "new", legal: k, pol: false, type: legalStarter(k).type, title: tpl.title[tl] || tpl.title[tl === "ar" ? "en" : "ar"], published: true, footer: true, auto: false, address: "" });
    window.scrollTo({ top: 0 });
  };
  /* a new page starts hidden: customers see it once he chooses «ظاهرة» / "Visible" (owner, 17 Dec 2026, decision #16) */
  const openNew = (pol: boolean) => {
    setDraft({ id: "new", legal: null, pol, type: pol ? 2 : 0, title: "", published: false, footer: true, auto: false, address: "" });
    window.scrollTo({ top: 0 });
  };

  const commit = (next: InfoPage[]) => {
    pagesNow.current = next;
    setPages(next);
  };

  if (draft)
    return (
      <Shell screen={screen}>
        <Editor
          key={String(draft.id) + (draft.legal ?? "") + lang + tl}
          draft={draft}
          setDraft={setDraft}
          lang={lang}
          textLang={tl}
          both={storeLang === "both"}
          page={typeof draft.id === "number" ? pages.find((p) => p.id === draft.id) : undefined}
          pagesNow={pagesNow}
          commit={commit}
          liveSlug={liveSlug}
          close={() => {
            setDraft(null);
            window.scrollTo({ top: 0 });
          }}
        />
      </Shell>
    );

  if (screen === "policies") {
    /* Bastah's three, in this order (one he never made shows «فارغة»), then his own (and any second copy of one of the
       three, so no page is ever out of sight) */
    const firsts = new Map<LegalPage, InfoPage>();
    for (const p of pages) {
      const k = legalOf(p);
      if (k && !firsts.has(k)) firsts.set(k, p);
    }
    const own = pages.filter((p) => isPol(p) && !LEGAL_PAGES.some((k) => firsts.get(k) === p));
    const rowCls = "flex w-full items-center gap-3 rounded-xl px-5 text-start transition-colors hover:bg-dk-soft focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary";
    const cells = "grid min-h-[56px] min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto_16px] items-center gap-x-4 md:grid-cols-[minmax(0,1fr)_220px_96px_16px]";
    return (
      <Shell screen={screen}>
        <Head
          eyebrow={c.group}
          title={c.polH1 as [string, string]}
          lead={c.polLead}
          right={sw.ownPolicies ? <button type="button" onClick={() => openNew(true)} className={`${btnInk} h-10 px-4`}>+ {c.newPol}</button> : undefined}
        />
        {!ready ? (
          <div className="rounded-2xl border border-dk-line bg-white p-1.5">{[0, 1, 2].map((i) => <div key={i} className="skeleton my-1 h-12 rounded-xl" />)}</div>
        ) : (
          <>
            <Reveal className="mt-3.5 rounded-2xl border border-dk-line bg-white px-0 py-1 shadow-[0_1px_2px_rgb(var(--dark)/.05),0_6px_18px_rgb(var(--dark)/.04)]">
              <ul>
                {LEGAL_PAGES.map((k, i) => {
                  const p = firsts.get(k);
                  const tpl = ps.store_legal_templates[k];
                  return (
                    <li key={k}>
                      <button type="button" onClick={() => (p ? openPage(p) : openEmptyPolicy(k))} className={rowCls}>
                        {PIC[k]}
                        <span className={`${cells} ${i ? "border-t border-dk-line" : ""}`}>
                          {/* an automated policy is called what Bastah's template calls it now (its saved title can be older) */}
                          <span className="truncate text-base font-medium leading-6 text-fg">{p && !(sw.auto && p.auto) ? t(p.title) || c.untitled : tpl.title[lang] || tpl.title[other]}</span>
                          <span className="hidden text-[15px] leading-6 text-muted md:block">{p && sw.auto && p.auto ? c.auto : p ? missingChip(p) : ""}</span>
                          <Badge on={!!p?.published}>{p ? (p.published ? c.visible : c.hidden) : c.empty}</Badge>
                          {CHEVRON}
                        </span>
                      </button>
                    </li>
                  );
                })}
                {own.map((p) => (
                  <li key={p.id}>
                    <button type="button" onClick={() => openPage(p)} className={rowCls}>
                      {PIC.own}
                      <span className={`${cells} border-t border-dk-line`}>
                        <span className="truncate text-base font-medium leading-6 text-fg">{t(p.title) || c.untitled}</span>
                        <span className="hidden md:block">{missingChip(p)}</span>
                        <Badge on={p.published}>{p.published ? c.visible : c.hidden}</Badge>
                        {CHEVRON}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </Reveal>
            <Reveal delay={0.06}>
              <p className="mx-1 mb-6 mt-2.5 text-[12.5px] leading-[1.7] text-muted">{c.polNote}</p>
            </Reveal>
          </>
        )}
      </Shell>
    );
  }

  /* «الصفحات»: his pages, policies left out */
  const mine = pages.filter((p) => !isPol(p));
  const q = query.trim().toLowerCase();
  const shown = [...mine.filter((p) => !q || t(p.title).toLowerCase().includes(q))].sort(sort === 0 ? (a, b) => b.created - a.created : (a, b) => t(a.title).localeCompare(t(b.title), lang));
  return (
    <Shell screen={screen}>
      {/* PARITY: the mock-up's ghost «تخصيص» (gear) button opens «تخصيص الصفحات» (shared.md §18), a screen the app does not
          have yet: left out until that screen is built, so it never leads nowhere */}
      <Head eyebrow={c.group} title={[c.yours, ""]} lead={c.yoursLead} right={ready && mine.length === 0 ? undefined : <button type="button" onClick={() => openNew(false)} className={`${btnInk} h-10 px-4`}>+ {c.newPage}</button>} />
      {!ready ? (
        <div className="rounded-[18px] border border-dk-line bg-white p-3">{[0, 1, 2].map((i) => <div key={i} className="skeleton my-1 h-12 rounded-xl" />)}</div>
      ) : mine.length === 0 ? (
        /* no page at all: the app's one empty state, without the search and sort (nothing to look through) */
        <Reveal>
          <EmptyState icon="mypages" title={c.emptyTitle} hint={c.emptyHint} action={{ label: <>+ {c.newPage}</>, onClick: () => openNew(false) }} />
        </Reveal>
      ) : (
        <Reveal className="overflow-hidden rounded-[18px] border border-dk-line bg-white">
          <div className="flex gap-2 border-b border-dk-line p-3">
            <label className="relative min-w-0 flex-1">
              <svg {...s18} className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-muted">
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
              <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={c.searchPh} aria-label={c.searchPh} autoComplete="off" className={`${field} h-10 ps-[42px]`} />
            </label>
            {/* PARITY: use <GooeyDropdown> (the mock-up's sort list; built on build-shared-2026-12-13) */}
            <select value={sort} onChange={(e) => setSort(Number(e.target.value))} aria-label={c.sort} className={`${field.replace("w-full ", "")} h-10 w-auto shrink-0 cursor-pointer px-3 text-[13px]`}>
              {c.sorts.map((s, i) => <option key={s} value={i}>{s}</option>)}
            </select>
          </div>
          {shown.length === 0 ? (
            <div className="p-3">
              <EmptyState compact live icon="mypages" hint={c.noMatch} />
            </div>
          ) : (
            <ul className="grid gap-0.5 p-1.5">
              {shown.map((p) => (
                <li key={p.id}>
                  <button type="button" onClick={() => openPage(p)} className="flex w-full items-center justify-between gap-2.5 rounded-xl px-4 py-[13px] text-start transition-colors duration-200 hover:bg-dk-soft">
                    <b className="min-w-0 truncate text-sm font-semibold">{t(p.title) || c.untitled}</b>
                    <span className="flex shrink-0 items-center gap-2">
                      {missingChip(p)}
                      <Badge on={p.published}>{p.published ? c.visible : c.hidden}</Badge>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Reveal>
      )}
    </Shell>
  );
}

/* the dashboard frame around both screens: the sidebar opens «الصفحات التعريفية» on the screen shown */
function Shell({ screen, children }: { screen: "policies" | "pages"; children: React.ReactNode }) {
  const { lang } = usePrefs();
  const c = copy[lang];
  return (
    <div className="dash min-h-screen bg-page">
      <DashboardBar active="pages" subtabs={[c.policies, c.pagesTab]} subHrefs={["/pages", "/pages/mine"]} activeSub={screen === "policies" ? 0 : 1} />
      <main data-lang-fade className="mx-auto max-w-[1280px] px-5 pb-[60px] pt-[26px] md:px-7">
        {children}
      </main>
    </div>
  );
}

/* ---------------------------------------------------------------- the full-page editor */

function Editor({
  draft,
  setDraft,
  lang,
  page,
  pagesNow,
  commit,
  liveSlug,
  close,
  textLang,
  both,
}: {
  draft: Draft;
  setDraft: (d: Draft | null) => void;
  lang: Lang;
  /* the language of the page's words he writes (the dashboard's, or his store's one language: storeEnglish.ts) */
  textLang: Lang;
  /* his store is in Arabic and English (storeEnglish.ts): the editor says when the page is missing the other one */
  both: boolean;
  page: InfoPage | undefined;
  pagesNow: React.MutableRefObject<InfoPage[]>;
  commit: (next: InfoPage[]) => void;
  liveSlug: string;
  close: () => void;
}) {
  const c = copy[lang];
  /* the language of the words he writes here: the dashboard's, or his store's one language (storeEnglish.ts) */
  const tl = textLang;
  const other = tl === "ar" ? "en" : "ar";
  const ps = usePublicSettings();
  const sw = ps.info_pages;
  const isNew = draft.id === "new";
  const policy = !!draft.legal || draft.pol;
  const lock = !!draft.legal && sw.auto && draft.auto;
  const rich = sw.rich;

  const box = useRef<HTMLDivElement>(null);
  const startDoc = useRef("");
  const titleRef = useRef<HTMLInputElement>(null);
  const urlRef = useRef<HTMLInputElement>(null);
  /* the text being edited, as last read from the box */
  const [doc, setDoc] = useState<RichDoc>([]);
  const [errors, setErrors] = useState<{ title?: string; content?: string; url?: string; address?: string }>({});
  const addressRef = useRef<HTMLInputElement>(null);
  const [linkOpen, setLinkOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [marks, setMarks] = useState({ bold: false, italic: false, underline: false, block: "p" });
  const [asking, setAsking] = useState(false);
  /* the links of his store that lead to this page, worked out when they are shown: while hiding it or before deleting it */
  const linksHere = useMemo(
    () => (typeof draft.id === "number" && (asking || !draft.published) ? linksToPage(draft.id, pagesNow.current, lang) : { names: [] as string[], count: 0 }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [draft.id, draft.published, asking, lang],
  );
  /* PARITY: use <Toast> («تم حفظ الصفحة» + title on save, «عاد نص قالب بسطة» / «يمكنك تعديل النص الآن» on the switch;
     built on build-shared-2026-12-13). Until then the switch says it in its own hint line below. */
  const saving = useSaveState();
  /* the selection inside the box when he went to the link box or a button, put back before a command runs */
  const range = useRef<Range | null>(null);

  /* the template's text, as Bastah's staff wrote it in Diwan, for this language */
  const tplDoc = (k: LegalPage): { title: string; doc: RichDoc } => {
    const tp = publicSettings().store_legal_templates[k];
    const title = tp.title[tl] || tp.title[other];
    return { title, doc: plainToRich(tp.body[tl] || tp.body[other], title) };
  };

  /* fills the box once, when the editor opens: the template (automated), his formatted text, or his plain text */
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let start: RichDoc = [];
    if (lock && draft.legal) start = tplDoc(draft.legal).doc;
    else if (page) start = page.content[tl] || page.rich?.[tl]?.length ? richOf(page.rich, page.content[tl], tl, page.title[tl]) : [];
    fillEditor(el, start);
    setDoc(start);
    /* as the box reads it back, to tell later whether he changed the text */
    startDoc.current = JSON.stringify(readEditor(el));
    if (isNew && !draft.legal) setTimeout(() => titleRef.current?.focus({ preventScroll: true }), 60);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const len = richLength(doc);
  const sync = () => {
    if (!box.current) return;
    setDoc(readEditor(box.current));
    if (errors.content) setErrors((e) => ({ ...e, content: undefined }));
  };

  /* the buttons that are on (bold, italic, underline) and the text style, as the cursor moves */
  useEffect(() => {
    const onSel = () => {
      const el = box.current;
      const s = document.getSelection();
      if (!el || !s || !s.rangeCount) return;
      const r = s.getRangeAt(0);
      if (!el.contains(r.commonAncestorContainer)) return;
      range.current = r.cloneRange();
      const v = String(document.queryCommandValue("formatBlock") || "p").toLowerCase();
      setMarks({ bold: document.queryCommandState("bold"), italic: document.queryCommandState("italic"), underline: document.queryCommandState("underline"), block: v === "h2" || v === "h3" ? v : "p" });
    };
    document.addEventListener("selectionchange", onSel);
    return () => document.removeEventListener("selectionchange", onSel);
  }, []);

  const restore = () => {
    const el = box.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    const s = document.getSelection();
    if (range.current && s) {
      s.removeAllRanges();
      s.addRange(range.current);
    }
  };
  /* the browser's own editing commands, so Ctrl+Z undoes them */
  const run = (cmd: string, value?: string) => {
    restore();
    document.execCommand(cmd, false, value);
    sync();
  };
  const clear = () => {
    restore();
    document.execCommand("removeFormat");
    document.execCommand("unlink");
    document.execCommand("formatBlock", false, "p");
    sync();
  };

  const openLink = () => {
    const s = document.getSelection();
    const a = s?.anchorNode?.parentElement?.closest("a");
    setUrl(a && box.current?.contains(a) ? a.getAttribute("href") ?? "" : "");
    setErrors((e) => ({ ...e, url: undefined }));
    setLinkOpen(true);
    setTimeout(() => urlRef.current?.focus(), 0);
  };
  const addLink = () => {
    let v = url.trim();
    if (/^www\./i.test(v)) v = "https://" + v;
    if (!/^(https?:\/\/[^\s"<>]+\.[^\s"<>]+|mailto:[^\s"<>]+@[^\s"<>]+|tel:\+?[\d\s-]{6,})$/i.test(v)) {
      setErrors((e) => ({ ...e, url: c.linkBad }));
      urlRef.current?.focus();
      return;
    }
    setLinkOpen(false);
    restore();
    const s = document.getSelection();
    if (!s || !s.rangeCount || s.getRangeAt(0).collapsed) {
      /* nothing selected: the link's own words go in, as a link */
      document.execCommand("insertHTML", false, docHtml([{ k: "p", r: [{ t: v.replace(/^(mailto|tel):/i, ""), href: v }] }]).replace(/^<p>|<\/p>$/g, ""));
    } else document.execCommand("createLink", false, v);
    sync();
  };
  const cancelLink = () => {
    setLinkOpen(false);
    restore();
  };

  /* pasted text keeps only what the editor can make (richText.tsx readPastedHtml); with the formatting switched off in
     Diwan, only its words */
  const onPaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    const html = e.clipboardData.getData("text/html");
    const text = e.clipboardData.getData("text/plain");
    if (!rich) document.execCommand("insertText", false, text);
    else document.execCommand("insertHTML", false, docHtml(html ? readPastedHtml(html) : plainToRich(text)));
    sync();
  };

  /* «استخدم السياسة التلقائية»: on, the template's text comes back and is locked; off, he can edit that text */
  const toggleAuto = () => {
    if (!draft.legal) return;
    const on = !draft.auto;
    if (on) {
      const tp = tplDoc(draft.legal);
      if (box.current) fillEditor(box.current, tp.doc);
      setDoc(tp.doc);
      setDraft({ ...draft, auto: true, title: tp.title });
      setErrors({});
    } else setDraft({ ...draft, auto: false });
  };

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const now = box.current ? readEditor(box.current) : doc;
    const next: typeof errors = {};
    /* A page written only in the other language can still be saved from this one (to hide it, say): with both of this
       language's boxes empty they stay empty (the other language's text shows faded) and the page is checked by the
       other language's text. */
    const byOther = !!page && visibleLength(draft.title) === 0 && richLength(now) === 0 && visibleLength(page.title[other] + page.content[other]) > 0;
    if (!lock) {
      if (visibleLength(byOther && page ? page.title[other] : draft.title) < 2) next.title = c.errTitle;
      const n = byOther && page ? visibleLength(page.content[other]) : richLength(now);
      if (n < 5) next.content = c.errContent;
      else if (!byOther && n > RICH_MAX) next.content = c.errLong;
    }
    /* its readable address: unique among his pages, never a number alone or a word the store uses */
    const address = keptPageAddress(draft.address);
    const addrProblem = pageAddressProblem(address, pagesNow.current, draft.id);
    if (addrProblem) next.address = c.addressErr[addrProblem];
    setErrors(next);
    if (next.title || next.content || next.address) {
      /* the first wrong field takes the focus, in the middle of the screen */
      const el = next.title ? titleRef.current : next.content ? box.current : addressRef.current;
      el?.focus({ preventScroll: true });
      el?.scrollIntoView({ block: "center", behavior: "smooth" });
      return;
    }

    const l = pagesNow.current;
    const tp = lock && draft.legal ? ps.store_legal_templates[draft.legal] : null;
    const plain = cleanLines(richPlain(now), RICH_MAX + 2000);
    /* this language's words; the other language's stay as they are */
    const words = (saved: InfoPage | null): Pick<InfoPage, "title" | "content" | "rich"> => {
      if (tp) return { title: { ...tp.title }, content: { ...tp.body } };
      /* An automated policy he turns off here keeps, in the other language, the template's words as customers read them
         until now (pages test 18 Dec 2026, POL-01): the copy saved with it can be older than Diwan's template */
      const was = saved && draft.legal && sw.auto && saved.auto === true ? ps.store_legal_templates[draft.legal] : null;
      const p: InfoPage | null =
        saved && was && (was.title[other] || was.body[other])
          ? { ...saved, title: { ...saved.title, [other]: was.title[other] || saved.title[other] }, content: { ...saved.content, [other]: was.body[other] || saved.content[other] }, ...(saved.rich ? { rich: Object.fromEntries(Object.entries(saved.rich).filter(([k]) => k !== other)) as RichBi } : {}) }
          : saved;
      if (byOther && p) return { title: p.title, content: p.content, ...(p.rich ? { rich: p.rich } : {}) };
      const title = { ...(p?.title ?? { en: "", ar: "" }), [tl]: cleanLine(draft.title, 80) };
      /* with the formatting switched off in Diwan, text he did not touch stays exactly as saved, formatted copy and all
         (it shows again once the formatting is back on) */
      if (!rich && p && JSON.stringify(now) === startDoc.current) return { title, content: p.content, ...(p.rich ? { rich: p.rich } : {}) };
      const content = { ...(p?.content ?? { en: "", ar: "" }), [tl]: plain };
      const r: RichBi = { ...(p?.rich ?? {}) };
      if (rich && now.length) r[tl] = now;
      else delete r[tl];
      return { title, content, ...(r.en || r.ar ? { rich: r } : {}) };
    };
    const meta = {
      published: draft.published,
      footer: draft.footer,
      ...(draft.legal ? { legal: draft.legal } : {}),
      ...(lock ? { auto: true } : {}),
      ...(!draft.legal && draft.pol && sw.ownPolicies ? { pol: true } : {}),
      ...(address ? { address } : {}),
    };
    let list: InfoPage[];
    if (draft.id === "new") {
      /* a policy made from its empty row takes its starting page's id when no page has it (so it is known as that
         policy everywhere); any other new page never takes the id of a deleted one (links to that page would open this
         one): above every id in the list and above the starting pages (1 to 3), and at least the seconds since 2026
         began, which only grow */
      const st = draft.legal ? legalStarter(draft.legal) : null;
      const id = st && !l.some((p) => p.id === st.id) ? st.id : newPageId(l);
      const made: InfoPage = { id, type: st ? st.type : draft.type, created: st && id === st.id ? st.created : Date.now(), ...words(null), ...meta };
      list = [made, ...l];
    } else {
      list = l.map((p) => {
        if (p.id !== draft.id) return p;
        const { rich: _r, auto: _a, pol: _p, address: _ad, was: _w, ...rest } = p;
        /* the address it leaves keeps working: old links are sent on to the new one (pageAddress.ts keptOldAddresses) */
        const was = keptOldAddresses(p.address, address, p.was);
        return { ...rest, ...words(p), ...meta, ...(was.length ? { was } : {}) };
      });
    }
    commit(list);
    /* saving takes him back to the list (owner, 9 Dec), once the button says Saved */
    void saving.run(async () => (await sendNow()) === "ok").then((ok) => {
      if (ok) saving.afterSaved(close);
    });
  };

  const remove = () => {
    if (typeof draft.id !== "number") return;
    commit(pagesNow.current.filter((p) => p.id !== draft.id));
    void sendNow();
    close();
  };

  const heading = (policy ? (isNew ? c.addPol : c.editPol) : isNew ? c.addPage : c.editPage) as [string, string];
  const placeholder = page && !page.content[tl] && page.content[other] ? page.content[other].slice(0, 400) : draft.legal ? c.polPh : draft.pol ? c.ownPh : c.contentPh;
  const hasText = len > 0;
  const rtl = lang === "ar";
  /* the alignment buttons: the reading side first («محاذاة لليمين» in Arabic, "Align left" in English) */
  const AL = {
    left: <path d="M4 6h16M4 12h10M4 18h14" />,
    center: <path d="M4 6h16M7 12h10M5 18h14" />,
    right: <path d="M4 6h16M10 12h10M6 18h14" />,
  };
  const startAl = rtl ? (["justifyRight", AL.right] as const) : (["justifyLeft", AL.left] as const);
  const endAl = rtl ? (["justifyLeft", AL.left] as const) : (["justifyRight", AL.right] as const);
  const tb = "grid h-[34px] w-[34px] place-items-center rounded-[9px] text-[15px] font-semibold text-fg transition-colors hover:bg-dk-soft disabled:cursor-not-allowed disabled:hover:bg-transparent aria-pressed:bg-dk-tint aria-pressed:text-dk-brand-ink";
  const sep = <span aria-hidden className="mx-1.5 h-5 w-px bg-dk-line" />;
  const B = ({ cmd, label, children, pressed, mirror }: { cmd: () => void; label: string; children: React.ReactNode; pressed?: boolean; mirror?: boolean }) => (
    <button
      type="button"
      disabled={lock}
      title={label}
      aria-label={label}
      {...(pressed !== undefined ? { "aria-pressed": pressed } : {})}
      onMouseDown={(e) => e.preventDefault()}
      onClick={cmd}
      className={`${tb} ${mirror ? "rtl:[&>svg]:-scale-x-100" : ""}`}
    >
      {children}
    </button>
  );

  return (
    <>
      <div className="mb-3 flex items-center gap-2.5">
        <button type="button" onClick={close} aria-label={policy ? c.back : c.backPages} className="grid h-[38px] w-[38px] place-items-center rounded-full border border-dk-line bg-white transition hover:-translate-y-px">
          {rtl ? "→" : "←"}
        </button>
        <span className="text-muted">{policy ? c.pathPol : c.pathPages}</span>
      </div>
      {/* PARITY: use the shared top bar's crumb (build-shared-2026-12-13): the mock-up puts the policy's title there while
          its editor is open (mps.js pgEditor); the app's top bar has no crumb yet */}
      <Head
        eyebrow={c.policies}
        title={heading}
        right={
          isNew ? undefined : liveSlug && page?.published ? (
            /* the page at its own address in the live store (StorefrontTheme opens ?page=<id>) */
            <a href={`${storeUrl(liveSlug)}?page=${encodeURIComponent(pageParam(page))}`} target="_blank" rel="noopener noreferrer" className={`${btnGhost} h-10`}>
              <svg {...s18} width={20} height={20}><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></svg>
              {c.visit}
            </a>
          ) : (
            <span title={liveSlug ? c.unpublished : c.soon} className={`${btnGhost} h-10 cursor-not-allowed opacity-50`}>
              <svg {...s18} width={20} height={20}><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></svg>
              {c.visit}
            </span>
          )
        }
      />

      <form onSubmit={save} noValidate className="grid items-start gap-[22px] min-[1100px]:grid-cols-[minmax(0,1fr)_300px]">
        <div className="flex min-w-0 flex-col gap-3.5">
          {/* a store in both languages: the page (as saved; a new one has none yet) is missing its words in the other one */}
          {both && !lock && (!page || missingIn(page, other, sw.auto)) && (
            <p role="note" className="flex items-start gap-2.5 rounded-xl bg-dk-warn-tint px-4 py-3 text-[13px] leading-relaxed text-fg">
              <svg {...s18} className="mt-0.5 shrink-0 text-dk-warn"><circle cx="12" cy="12" r="9" /><path d="M12 8v5M12 16v.01" /></svg>
              {c.missingHint(other)}
            </p>
          )}
          {/* «استخدم السياسة التلقائية»: only on Bastah's three policies, while Diwan has it on */}
          {draft.legal && sw.auto && (
            <Reveal className="flex items-center justify-between gap-4 rounded-[28px] bg-dk-soft px-[22px] py-[18px]">
              <div>
                <b id="pe-auto-l" className="block text-[15px] font-semibold">{c.autoUse}</b>
                <small className="mt-[3px] block text-[12.5px] leading-relaxed text-muted">{lock ? c.autoOn : hasText ? c.autoOff : c.autoEmpty}</small>
              </div>
              {/* PARITY: use <GlassSwitch> (built on build-shared-2026-12-13) */}
              <label className="relative shrink-0 cursor-pointer">
                <input type="checkbox" role="switch" checked={lock} onChange={toggleAuto} aria-labelledby="pe-auto-l" className="peer sr-only" />
                <span aria-hidden dir="ltr" className="relative block h-6 w-11 rounded-full bg-dk-line transition-colors peer-checked:bg-ink peer-focus-visible:shadow-[0_0_0_3px_rgb(var(--primary)/.35)] peer-checked:[&>span]:left-[22px]">
                  <span className="absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all" />
                </span>
              </label>
            </Reveal>
          )}

          <Reveal className={`flex flex-col gap-4 rounded-[28px] bg-dk-soft px-[22px] py-5 ${lock ? "[--box:#ffffff]" : ""}`}>
            <div>
              <label htmlFor="pg-title" className="mb-1.5 flex items-center gap-1 text-[13px] font-semibold">
                {c.titleL}
                <span aria-hidden className="text-[#c0362c]">*</span>
              </label>
              <input
                id="pg-title"
                ref={titleRef}
                dir={tl === "ar" ? "rtl" : "ltr"}
                lang={tl}
                value={draft.title}
                readOnly={lock}
                onChange={(e) => {
                  setDraft({ ...draft, title: e.target.value });
                  if (errors.title) setErrors((x) => ({ ...x, title: undefined }));
                }}
                placeholder={page?.title[other] || (policy ? c.polTitlePh : c.titlePh)}
                maxLength={80}
                autoComplete="off"
                aria-required
                aria-invalid={!!errors.title}
                className={`${field} h-[46px] text-sm ${lock ? "!bg-dk-cream text-dk-ink-2" : ""} ${errors.title ? "!border-[#c0362c] shadow-[0_0_0_3px_rgba(192,54,44,.18)]" : ""}`}
              />
              <AnimatePresence>{errors.title && <motion.p key="t" initial={{ x: -3 }} animate={{ x: [3, -3, 0] }} className="mt-1.5 text-xs text-[#c0362c]" role="alert">{errors.title}</motion.p>}</AnimatePresence>
              {!errors.title && !lock && sameNamePage(pagesNow.current, draft.id, tl, draft.title) && <p role="status" className="mt-1.5 text-xs font-semibold text-amber-800">{SAME_NAME_WORDS[lang]}</p>}
            </div>

            <div>
              <span id="pg-content-l" className="mb-1.5 flex items-center gap-1 text-[13px] font-semibold">
                {c.contentL}
                <span aria-hidden className="text-[#c0362c]">*</span>
                <span dir="ltr" className="ms-auto text-xs font-medium text-muted">{`${len.toLocaleString("en-US")} / ${RICH_MAX.toLocaleString("en-US")}`}</span>
              </span>
              <div className={`overflow-hidden rounded-[14px] border bg-white transition focus-within:border-fg focus-within:shadow-[0_0_0_3px_rgb(var(--dark)/.1)] ${errors.content ? "border-[#c0362c]" : "border-control"} ${lock ? "!bg-dk-cream" : ""}`}>
                {rich && (
                  <>
                    <div role="toolbar" aria-label={c.tools} className={`flex flex-wrap items-center gap-0.5 border-b border-dk-line bg-dk-cream px-2 py-1.5 ${lock ? "opacity-45" : ""}`}>
                      {/* PARITY: use <GooeyDropdown> for «نوع النص» (built on build-shared-2026-12-13): in the mock-up it is a
                          full-width pill on its own row above the buttons */}
                      <select
                        disabled={lock}
                        value={marks.block}
                        aria-label={c.blockType}
                        onChange={(e) => run("formatBlock", e.target.value)}
                        className="h-[34px] cursor-pointer rounded-[9px] border-0 bg-transparent px-1.5 text-[13px] font-semibold text-fg hover:bg-dk-soft disabled:cursor-not-allowed"
                      >
                        <option value="p">{c.para}</option>
                        <option value="h2">{c.h2}</option>
                        <option value="h3">{c.h3}</option>
                      </select>
                      {sep}
                      <B cmd={() => run("bold")} label={c.bold} pressed={marks.bold}><b>B</b></B>
                      <B cmd={() => run("italic")} label={c.italic} pressed={marks.italic}><i className="font-serif">I</i></B>
                      <B cmd={() => run("underline")} label={c.underline} pressed={marks.underline}><u>U</u></B>
                      {sep}
                      <B cmd={() => run(startAl[0])} label={c.aStart}><svg {...s18}>{startAl[1]}</svg></B>
                      <B cmd={() => run("justifyCenter")} label={c.aCenter}><svg {...s18}>{AL.center}</svg></B>
                      <B cmd={() => run(endAl[0])} label={c.aEnd}><svg {...s18}>{endAl[1]}</svg></B>
                      {sep}
                      <B cmd={openLink} label={c.link}>
                        <svg {...s18}><path d="M8.19 18.44a3.63 3.63 0 0 1-5.13-5.13l5.13-5.12a3.63 3.63 0 0 1 5.12 5.12M15.81 5.56a3.63 3.63 0 0 1 5.13 5.13l-5.13 5.12a3.63 3.63 0 0 1-5.12-5.12" /></svg>
                      </B>
                      <B cmd={() => run("insertUnorderedList")} label={c.ul} mirror>
                        <svg {...s18}><circle cx="3.5" cy="5" r="1.5" fill="currentColor" stroke="none" /><circle cx="3.5" cy="12" r="1.5" fill="currentColor" stroke="none" /><circle cx="3.5" cy="19" r="1.5" fill="currentColor" stroke="none" /><path d="M8 5h13M8 12h13M8 19h13" /></svg>
                      </B>
                      <B cmd={() => run("insertOrderedList")} label={c.ol} mirror>
                        <svg {...s18}><path d="M10 6h10M10 12h10M10 18h10M4 4.5 5.5 3.5V9M3.6 13.6a1.5 1.5 0 1 1 2.4 1.7L3.6 18.5H6.5" /></svg>
                      </B>
                      {sep}
                      <B cmd={clear} label={c.clear}>
                        <svg {...s18}><circle cx="12" cy="12" r="8" /><path d="m6.5 17.5 11-11" /></svg>
                      </B>
                    </div>
                    {linkOpen && (
                      <div className="flex flex-wrap items-center gap-2 border-b border-dk-line bg-dk-cream p-2">
                        <input
                          ref={urlRef}
                          dir="ltr"
                          value={url}
                          onChange={(e) => setUrl(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              addLink();
                            } else if (e.key === "Escape") {
                              e.preventDefault();
                              cancelLink();
                            }
                          }}
                          placeholder="https://"
                          aria-label={c.link}
                          autoComplete="off"
                          spellCheck={false}
                          className={`${field} h-[38px] min-w-[220px] flex-1`}
                        />
                        <button type="button" onClick={addLink} className={`${btnInk} h-8 px-3 text-xs`}>{c.linkAdd}</button>
                        <button type="button" onClick={cancelLink} className={`${btnGhost} h-8 px-3 text-xs`}>{c.cancel}</button>
                        {errors.url && <p role="alert" className="m-0 basis-full text-xs text-[#c0362c]">{errors.url}</p>}
                      </div>
                    )}
                  </>
                )}
                {lock && (
                  <p className="m-0 flex items-center gap-1.5 border-b border-dk-line bg-dk-soft px-4 py-2 text-xs text-muted">
                    <Icon2 size={20} tint={<path d={SHIELD} />} line={<path d={SHIELD} />} />
                    {c.lockNote}
                  </p>
                )}
                <div
                  ref={box}
                  id="pg-content"
                  role="textbox"
                  aria-multiline="true"
                  aria-labelledby="pg-content-l"
                  aria-readonly={lock}
                  aria-required
                  aria-invalid={!!errors.content}
                  contentEditable={!lock}
                  dir={tl === "ar" ? "rtl" : "ltr"}
                  lang={tl}
                  suppressContentEditableWarning
                  data-ph={hasText ? "" : placeholder}
                  onFocus={() => {
                    try {
                      document.execCommand("defaultParagraphSeparator", false, "p");
                    } catch {
                      /* an older browser: its own separator, read the same way */
                    }
                  }}
                  onInput={sync}
                  onPaste={onPaste}
                  onKeyDown={(e) => {
                    /* with the formatting off, the keyboard's shortcuts make no formatting either */
                    if (!rich && (e.ctrlKey || e.metaKey) && /^[biu]$/i.test(e.key)) e.preventDefault();
                  }}
                  className={`pe-ed relative max-h-[560px] min-h-[260px] overflow-auto px-4 py-3.5 text-[14.5px] leading-[1.8] outline-none ${lock ? "cursor-default text-dk-ink-2" : ""} before:pointer-events-none before:absolute before:start-4 before:top-3.5 before:text-muted before:content-[attr(data-ph)] [&_a]:text-dk-brand-ink [&_a]:underline [&_h2]:mb-2.5 [&_h2]:mt-1.5 [&_h2]:text-xl [&_h2]:font-bold [&_h3]:mb-2 [&_h3]:mt-1 [&_h3]:text-[16.5px] [&_h3]:font-semibold [&_ol]:mb-2.5 [&_ol]:list-decimal [&_ol]:ps-[22px] [&_p]:mb-2.5 [&_ul]:mb-2.5 [&_ul]:list-disc [&_ul]:ps-[22px]`}
                />
              </div>
              <AnimatePresence>{errors.content && <motion.p key="c" initial={{ x: -3 }} animate={{ x: [3, -3, 0] }} className="mt-1.5 text-xs text-[#c0362c]" role="alert">{errors.content}</motion.p>}</AnimatePresence>
            </div>

            {draft.legal && (
              <details className="group text-[12.5px] leading-[1.7] text-muted">
                <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                  {c.disc1}{" "}
                  <span className="whitespace-nowrap font-semibold text-dk-brand-ink">
                    {c.discLink}
                    <span aria-hidden className="ms-1 inline-block transition-transform duration-200 group-open:rotate-180">⌄</span>
                  </span>
                </summary>
                <p className="mt-2.5 rounded-xl bg-white px-3.5 py-3">{c.disc2}</p>
                <p className="mt-2.5 rounded-xl bg-white px-3.5 py-3">{c.disc3}</p>
              </details>
            )}
          </Reveal>
        </div>

        <aside className="min-[1100px]:sticky min-[1100px]:top-[70px]">
          <div className="rounded-[28px] border border-dk-line bg-white px-5 pb-[18px] pt-1 shadow-[0_10px_30px_-12px_rgb(var(--dark)/.18)]">
            <section className="border-b border-dk-line py-4">
              <h4 className="mb-2.5 text-sm font-semibold">{c.vis}</h4>
              {/* the radios in the mock-up's ink, not the store colour the app's radios take (globals.css) */}
              <div role="radiogroup" aria-label={c.vis} className="[--sf-primary:rgb(var(--dark))]">
                {([[true, c.visible], [false, c.hidden]] as const).map(([v, label]) => (
                  <label key={label} className="flex cursor-pointer items-center gap-2.5 py-1.5 text-sm">
                    <input type="radio" name="pg-vis" checked={draft.published === v} onChange={() => setDraft({ ...draft, published: v })} className="h-[17px] w-[17px] accent-fg" />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
              {/* hidden: the links that lead here are not shown to customers meanwhile (pages test #12) */}
              {!draft.published && linksHere.count > 0 && <p role="status" className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs font-semibold leading-relaxed text-amber-800">{c.linksHidden(linksHere.names, linksHere.count)}</p>}
            </section>
            {/* its readable address (pageAddress.ts): /<store>?page=<address> */}
            <section className="border-b border-dk-line py-4">
              <label htmlFor="pg-address" className="mb-1.5 block text-sm font-semibold">{c.addressL}</label>
              <input
                id="pg-address"
                ref={addressRef}
                dir="ltr"
                value={draft.address}
                onChange={(e) => {
                  setDraft({ ...draft, address: typedPageAddress(e.target.value) });
                  if (errors.address) setErrors((x) => ({ ...x, address: undefined }));
                }}
                placeholder="about"
                maxLength={PAGE_ADDRESS_MAX}
                autoComplete="off"
                spellCheck={false}
                aria-invalid={!!errors.address}
                aria-describedby="pg-address-h"
                className={`${field} h-[42px] text-sm ${errors.address ? "!border-[#c0362c] shadow-[0_0_0_3px_rgba(192,54,44,.18)]" : ""}`}
              />
              {liveSlug && (
                <p dir="ltr" className="mt-1.5 truncate text-start text-xs text-muted">{`${storeUrl(liveSlug)}?page=${keptPageAddress(draft.address) || (typeof draft.id === "number" ? draft.id : "…")}`}</p>
              )}
              <small id="pg-address-h" className="mt-1 block text-xs leading-relaxed text-muted">{c.addressHint}</small>
              {/* a new address: the old one keeps opening the page (pages test #6) */}
              {page?.address && keptPageAddress(draft.address) !== page.address && <p role="status" className="mt-1.5 text-xs font-semibold leading-relaxed text-amber-800">{c.addressMoved(page.address)}</p>}
              {errors.address && <p role="alert" className="mt-1.5 text-xs text-[#c0362c]">{errors.address}</p>}
            </section>
            {/* the footer link only means something for a visible page (owner, 9 Dec) */}
            {draft.published && (
              <section className="border-b border-dk-line py-4">
                {/* PARITY: use <GlassCheckbox> (built on build-shared-2026-12-13) */}
                <label className="relative flex cursor-pointer items-start gap-3">
                  <input type="checkbox" checked={draft.footer} onChange={(e) => setDraft({ ...draft, footer: e.target.checked })} className="peer sr-only" />
                  <span className="mt-px grid h-[22px] w-[22px] shrink-0 place-items-center rounded-[7px] border-[1.5px] border-control text-transparent transition peer-checked:border-ink peer-checked:bg-ink peer-checked:text-onink peer-focus-visible:shadow-[0_0_0_3px_rgb(var(--primary)/.3)]">
                    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m5 12 5 5 9-10" /></svg>
                  </span>
                  <span>
                    <b className="block text-[13.5px] font-medium">{c.footer}</b>
                    <small className="mt-0.5 block text-xs text-muted">{c.footerHint}</small>
                  </span>
                </label>
              </section>
            )}
            <div className="flex flex-wrap gap-2 pt-4">
              <StatefulButton type="submit" state={saving.state} successText={c.saved} className={`${btnInk} h-11 basis-full`}>{c.save}</StatefulButton>
              <button type="button" onClick={close} className={`${btnGhost} h-11 basis-full`}>{c.cancel}</button>
              <AnimatePresence mode="wait" initial={false}>
                {!isNew &&
                  (asking ? (
                    <motion.div key="ask" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }} className="mt-1.5 flex basis-full flex-wrap items-center gap-2 text-[12.5px] text-[#c0362c]">
                      <span>{c.deleteAsk}</span>
                      {/* the links of his store that lead here: he is told before it goes */}
                      {linksHere.count > 0 && <span className="basis-full rounded-lg bg-amber-50 px-3 py-2 text-[12.5px] font-semibold text-amber-800">{c.linksHere(linksHere.names, linksHere.count)}</span>}
                      <button type="button" onClick={remove} className="h-8 rounded-full bg-[#c0362c] px-3 text-xs font-semibold text-white">{c.deleteYes}</button>
                      <button type="button" autoFocus onClick={() => setAsking(false)} className="h-8 rounded-full border border-dk-line px-3 text-xs font-semibold text-fg">{c.cancel}</button>
                    </motion.div>
                  ) : (
                    <motion.button key="del" type="button" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setAsking(true)} className="mt-1.5 h-10 basis-full rounded-full border border-[#c0362c]/45 px-4 text-[12.5px] font-semibold text-[#c0362c] transition hover:bg-[#fbe6e4]">
                      {c.delete}
                    </motion.button>
                  ))}
              </AnimatePresence>
            </div>
          </div>
        </aside>
      </form>
    </>
  );
}

/* the editor's own words for the designer's page panel (components/designer/PageEditor.tsx): a page with formatting or an
   automated policy is edited here, not in the designer's plain box */
export const formattedIn = (p: InfoPage, l: Lang): boolean => !!p.auto || !!p.rich?.[l]?.length;
