"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, Reorder, useDragControls } from "framer-motion";
import { SEARCH_OPEN } from "./searchSources";
import { searchMatches } from "./foldText";
import { brandName } from "./content";
import type { SectionConfig } from "./storefront/config";
import { cleanLine, cleanLines, visibleLength } from "./safe";
import { pageChanged, sideWritten } from "./pageWords";
import { DashboardBar } from "./DashboardBar";
import { usePrefs } from "./Prefs";
import { publicSettings, usePublicSettings } from "./platformPublic";
import { LEGAL_PAGES, legalOf, legalStarter, type LegalPage } from "./diwan/platformSettings";
import { useOwnLeave } from "./leaveGuard";
import { leaveUnasked } from "./serverSync";
import { toast } from "./dash/Toast";
import { StatefulButton } from "./StatefulButton";
import { useSending } from "./useSending";
import { useSaveHold } from "./saveHold";
import type { Lang } from "./content";
import { usePageTitle } from "./pageTitle";
import { onServer } from "./merchantApi";
import { designMine, pageDiff, putPageDiff, type DesignOp } from "./store/design";
import { kindNow, send, sendOnLast, useKind, type Outcome } from "./store/memory";
import { KindFailed, notKept } from "./store/words";
import { storeUrl } from "./siteAddress";
import { keptPageAddress, pageAddressProblem, pageParam, PAGE_ADDRESS_MAX, typedPageAddress, type PageAddressProblem } from "./pageAddress";
import { PillGroup } from "./dash/PillGroup";
import { loadConfig, loadDesignDraft, storeIsLive } from "./storefront/storage";
import { MissingChip } from "./MissingWords";
import { myOnlyLang, useStoreLanguage, useStoreLanguageKnown } from "./storefront/storeLanguageNow";
import { pageMissingIn, shownLangs } from "./storefront/pageLanguage";
import { designLinksTo } from "./storefront/categoryLinks";
import { plainToRich, richEmpty, richLength, richOf, richPlain, RICH_MAX, type RichBi, type RichDoc } from "./richDoc";
import { docHtml, fillEditor, readEditor, readPastedHtml } from "./richText";
import { EmptyState } from "./dash/EmptyState";
import { ToggleGroup } from "./dash/ToggleGroup";
import { staffStorePage } from "./staffStore";
import { returnsBoth } from "./returnsPromise";
import { returnDaysNow, useReturnDays } from "./storeReturnsNow";
import { arCount } from "./undo";
import { countNum } from "./arCount";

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
const btnInk = `inline-flex items-center justify-center gap-2 rounded-full bg-btn-ink px-4 text-[13px] font-semibold text-white transition hover:-translate-y-px hover:bg-btn-ink-hover dk-press`;
const btnGhost = "inline-flex items-center justify-center gap-2 rounded-full border border-dk-line bg-white px-4 text-[13px] font-semibold text-fg transition hover:-translate-y-px dk-press";

/* the links named in a note about the links to a page: their words, else how many */
const linkList = (names: string[], count: number, l: Lang) =>
  l === "ar"
    ? names.length ? `: ${names.map((x) => `«${x}»`).join("، ")}` : ` (${arCount(count, { one: "رابط واحد", two: "رابطان", few: "روابط", many: "رابطًا" })})`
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
    /* under each policy's name in the list: what to make his own in it (owner, 22 Dec 2026) */
    polTip: {
      returns: "Change the return period and conditions to match your store.",
      terms: "Change the terms to match how you sell and deliver.",
      privacy: "Change it to match the customer details you collect.",
    } as Record<LegalPage, string>,
    polLead: "They start empty. Turn on “Use automated policy” inside a policy to have Bastah fill it from its templates, or write it yourself.",
    newPol: "New policy",
    yours: "Your pages",
    yoursLead: "About us, size guide, FAQ and any page you add.",
    newPage: "New page",
    searchPh: "Search for a page",
    sort: "Sort",
    sorts: ["Newest first", "Title", "Footer order"],
    /* «ترتيب التذييل» / "Footer order": his pages in the order the store footer and the phone menu show them */
    orderHint: "Your store footer and phone menu show the page links in this order. Drag a page by its handle, or use the arrows.",
    up: "Move up",
    down: "Move down",
    drag: "Drag to change the order",
    orderSaved: "Page order saved",
    sameTag: "Same name",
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
    titleFull: `This is the longest a title can be (${PAGE_TITLE_MAX} characters).`,
    titleCut: "That was longer than a title can be, so it ends at the last whole word.",
    /* the leave question, in the store designer's words (designer/copy.ts modal) */
    leaveTitle: "You have unsaved changes",
    leaveBody: "If you leave now, your changes will be lost.",
    leaveSave: "Save and leave",
    leaveGo: "Leave without saving",
    leaveStay: "Keep editing",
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
    align: "Alignment",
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
    /* "policy": a new policy not written in it yet (its title is there already, from the template) */
    missingHint: (l: Lang, what: "title" | "text" | "policy"): string => {
      const L = l === "en" ? "English" : "Arabic";
      if (what === "policy") return `Visitors who read your store in ${L} won't see this policy until you write its ${L} text.`;
      return what === "title" ? `Visitors who read your store in ${L} don't see this page: its ${L} title is missing.` : `Visitors who read your store in ${L} see only the title: the ${L} text is missing.`;
    },
    writeIn: { en: "Write it in English", ar: "Write it in Arabic" } as Record<Lang, string>,
    pageLang: "The language you are writing in",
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
    polTip: {
      returns: "غيّر مدة الإرجاع وشروطه لتناسب متجرك.",
      terms: "غيّر الشروط لتناسب طريقة بيعك وتوصيلك.",
      privacy: "غيّرها حسب بيانات العملاء التي تجمعها.",
    } as Record<LegalPage, string>,
    polLead: "تبدأ فارغة. شغّل «استخدم السياسة التلقائية» داخل السياسة لتملأها بسطة من قوالبها، أو اكتبها بنفسك.",
    newPol: "سياسة جديدة",
    yours: "صفحاتك",
    yoursLead: "من نحن، دليل المقاسات، الأسئلة الشائعة، وأي صفحة تضيفها.",
    newPage: "صفحة جديدة",
    searchPh: "ابحث عن صفحة",
    sort: "ترتيب",
    sorts: ["الأحدث أولًا", "العنوان", "ترتيب التذييل"],
    orderHint: "بهذا الترتيب تظهر روابط الصفحات في تذييل متجرك وقائمة الجوال. اسحب الصفحة من مقبضها، أو استخدم الأسهم.",
    up: "نقل للأعلى",
    down: "نقل للأسفل",
    drag: "اسحب لتغيير الترتيب",
    orderSaved: "تم حفظ ترتيب الصفحات",
    sameTag: "اسم مكرر",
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
    titleFull: `هذا أطول عنوان ممكن (${PAGE_TITLE_MAX} حرفًا).`,
    titleCut: "كان النص أطول من المسموح للعنوان، فانتهى عند آخر كلمة كاملة.",
    leaveTitle: "لديك تغييرات غير محفوظة",
    leaveBody: "إذا غادرت الآن ستضيع تغييراتك.",
    leaveSave: "احفظ ثم غادر",
    leaveGo: "غادر دون حفظ",
    leaveStay: "تابع التعديل",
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
    align: "المحاذاة",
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
    missingHint: (l: Lang, what: "title" | "text" | "policy"): string => {
      const L = l === "en" ? "بالإنجليزية" : "بالعربية";
      if (what === "policy") return `زوار متجرك ${L} لن يروا هذه السياسة حتى تكتب نصها ${L}.`;
      return what === "title" ? `زوار متجرك ${L} لا يرون هذه الصفحة: عنوانها ${L} ناقص.` : `زوار متجرك ${L} يرون العنوان فقط: النص ${L} ناقص.`;
    },
    writeIn: { en: "اكتبها بالإنجليزية", ar: "اكتبها بالعربية" } as Record<Lang, string>,
    pageLang: "اللغة التي تكتب بها",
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
  /* Bastah's own design (the starter template, a Diwan theme): never the pages of the merchant signed in here */
  if (staffStorePage()) return starterPages();
  return kindNow("pages")?.list ?? starterPages();
}

/** The pages a store has before it saved any of its own: none. Its policies start empty (owner, 9 Dec): he fills each
    with «استخدم السياسة التلقائية» or writes it (a store live from before keeps its filled copy: server/legalPages.ts). */
export function starterPages(): InfoPage[] {
  return [];
}

/** Puts the list in the designer's unsaved copy (its Save sends it); false anywhere else: the Info pages dashboard saves
    one page at a time (below) */
export function savePages(list: InfoPage[]): boolean {
  draftWrite?.(list);
  return !!draftWrite;
}

/* one change of his pages (store/design.ts) */
type PageOp = Extract<DesignOp, { kind: "pages" }>;
const sendPage = (op: DesignOp): Promise<Outcome> => send([op], { mine: designMine(op) });
const notKeptToast = (lang: Lang, r: Exclude<Outcome, { result: "ok" }>) => toast({ key: "pg-save", title: notKept[lang][r.result], tone: "bad" });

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

/* Bastah's template as his store shows it: the return one with his days (returnsPromise.ts) */
const shownTpl = (k: LegalPage) => {
  const t = publicSettings().store_legal_templates[k];
  return k === "returns" ? { ...t, body: returnsBoth(t.body, returnDaysNow()) } : t;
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
    no title in it is not in it at all, no footer link and no page: storefront/pageLanguage.ts). An automated policy is never: Bastah writes both. */
export function missingIn(p: Pick<InfoPage, "title" | "content" | "rich" | "auto">, l: Lang, autoOn: boolean): boolean {
  if (autoOn && p.auto === true) return false;
  const text = (x: Lang) => !!p.content?.[x]?.trim() || !richEmpty(p.rich?.[x]);
  return !p.title?.[l]?.trim() || (text(l === "ar" ? "en" : "ar") && !text(l));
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

let openings = 0;

/** One of the two info-page screens: «السياسات» (/pages) or «الصفحات» (/pages/mine), each with its full-page editor */
export function InfoPages({ screen }: { screen: "policies" | "pages" }) {
  const { lang } = usePrefs();
  const c = copy[lang];
  const other = lang === "ar" ? "en" : "ar";
  /* what Diwan has on (platform setting info_pages) and Bastah's policy templates */
  const ps = usePublicSettings();
  const sw = ps.info_pages;

  const kept = useKind("pages");
  const languageKnown = useStoreLanguageKnown();
  const ready = kept.state === "ready" && languageKnown;
  const pages = useMemo(() => (kept.state === "ready" ? (kept.value.list ?? starterPages()) : []), [kept]);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState(0);
  const [draft, setDraft] = useState<Draft | null>(null);
  const router = useRouter();
  /* The editor has an address of its own, ?open=<page> (a new page: ?open=new; one of Bastah's policies not made yet:
     ?open=returns), so a reload opens it again and the browser's Back closes it (pages test, 18 Dec 2026: Back and reload
     lost what he typed with no word). With changes not saved, leaving asks first, like the store designer's leave
     question: Back, a link of the dashboard, the editor's own back arrow and Cancel; reloading or closing the tab gets the
     browser's own question. `pushed`: the editor's address was put in the history here (Back then only closes it). */
  const draftNow = useRef<Draft | null>(null);
  const dirty = useRef(false);
  const pushed = useRef(false);
  const skipPop = useRef(false);
  const [leaveThen, setLeaveThen] = useState<(() => void) | null>(null);
  useEffect(() => {
    draftNow.current = draft;
  }, [draft]);
  const pagesNow = useRef<InfoPage[]>([]);
  pagesNow.current = pages;
  /* the store's link name, once the store is on Bastah's server and live (its pages open at their own address then) */
  const [liveSlug, setLiveSlug] = useState("");

  /* the pages' words he writes: in the dashboard's language, but in a store in one language always in that one (its «لغة
     المتجر» / "Store language", storeEnglish.ts), so his customers read what he writes here */
  const storeLang = useStoreLanguage();
  const tl: Lang = storeLang === "both" ? lang : storeLang;
  const t = (b: Bi) => b[tl] || b[tl === "ar" ? "en" : "ar"];
  /* the chip of the language a page is missing its words in: a store in both languages, either (the dashboard's other one
     first); a store in one language, that one (its customers read the page in it only) */
  const missingChip = (p: InfoPage) => {
    const l = (storeLang === "both" ? ([other, lang] as Lang[]) : [storeLang]).find((x) => missingIn(p, x, sw.auto));
    return l ? <MissingChip>{c.missing[l]}</MissingChip> : null;
  };
  /* «ظاهرة» / "Visible" only for a page customers can open: turned on, and with a title in a language the store is shown
     in (storefront/pageLanguage.ts, the store's own rule): a store in one language does not have a page with no title in it */
  const isShown = (p: InfoPage) => p.published && shownLangs(storeLang).some((l) => pageMissingIn(p, [l]) === null);
  usePageTitle(`${brandName(lang)} | ${screen === "policies" ? c.policies : c.pagesTab}`);
  const { slug } = useKind("setup").value;
  const design = useKind("design").value.config;
  useEffect(() => setLiveSlug(onServer() && storeIsLive() ? slug : ""), [slug, design]);

  /* a policy: one of Bastah's three, or his own (while Diwan has his own policies on) */
  const isPol = (p: InfoPage) => !!legalOf(p) || (sw.ownPolicies && p.pol === true);

  useEffect(() => {
    /* another page picked in the dashboard search or a notice while this one has changes not saved: he is asked first, and
       the address stays this page's meanwhile */
    const fromSearch = () => {
      const want = new URL(window.location.href).searchParams.get("open");
      const d = draftNow.current;
      if (!d || !dirty.current || want === null || keyOf(d) === want) return openLatest.current();
      toAddress(keyOf(d), false);
      setLeaveThen(() => () => {
        dirty.current = false;
        setLeaveThen(null);
        toAddress(want, false);
        openLatest.current();
      });
    };
    window.addEventListener(SEARCH_OPEN, fromSearch);
    return () => window.removeEventListener(SEARCH_OPEN, fromSearch);
  }, []);
  /* ?open=<page>, once his pages are known */
  useEffect(() => {
    if (ready) openLatest.current();
  }, [ready]);

  /* The editor's address in this tab's address bar: `key` null for the list. `push`: a new step of the history (opening
     it from the list), else this step changes (a reload, closing it when it was opened by its address). */
  const toAddress = (key: string | null, push: boolean) => {
    const url = new URL(window.location.href);
    if (key === null) url.searchParams.delete("open");
    else url.searchParams.set("open", key);
    const next = url.pathname + url.search + url.hash;
    if (push) window.history.pushState(window.history.state, "", next);
    else window.history.replaceState(window.history.state, "", next);
  };
  const keyOf = (d: Draft) => (d.id === "new" ? d.legal ?? "new" : String(d.id));

  /* ?open=<page> (the editor's own address, and the dashboard search's link): that page opens in the editor (one of the
     other screen opens there; an unknown one: just the list, and the address loses it) */
  function openFromAddress() {
    const want = new URL(window.location.href).searchParams.get("open");
    if (want === null) return;
    const d = draftNow.current;
    if (d && keyOf(d) === want) return;
    const forget = () => toAddress(null, false);
    const ownPol = publicSettings().info_pages.ownPolicies;
    if (want === "new") {
      if (screen === "policies" && !ownPol) return forget();
      return openNew(screen === "policies", false);
    }
    const legal = LEGAL_PAGES.find((k) => k === want);
    if (legal) {
      if (screen !== "policies") return window.location.replace(`/pages?open=${legal}`);
      const made = pagesNow.current.find((x) => legalOf(x) === legal);
      if (made) {
        toAddress(String(made.id), false);
        return openPage(made, false);
      }
      return openEmptyPolicy(legal, false);
    }
    const hit = pagesNow.current.find((x) => x.id === Number(want));
    if (!hit) return forget();
    const pol = !!legalOf(hit) || (ownPol && hit.pol === true);
    if (pol !== (screen === "policies")) {
      window.location.replace(`${pol ? "/pages" : "/pages/mine"}?open=${hit.id}`);
      return;
    }
    openPage(hit, false);
  }

  /* the newest openFromAddress for the listeners set once (it reads this render's settings and language) */
  const openLatest = useRef(openFromAddress);
  openLatest.current = openFromAddress;

  /* closes the editor for good (saved, deleted, or he chose to leave): back to the list, at the list's address */
  const closeEditor = () => {
    dirty.current = false;
    setLeaveThen(null);
    setDraft(null);
    window.scrollTo({ top: 0 });
    if (pushed.current) {
      pushed.current = false;
      skipPop.current = true;
      window.history.back();
    } else toAddress(null, false);
  };
  /* leaving the editor another way than Save: with changes not saved he is asked first */
  const askThenClose = () => (dirty.current ? setLeaveThen(() => closeEditor) : closeEditor());
  /* the search, the bell and the account menu ask it too (leaveGuard.ts) */
  useOwnLeave(() => dirty.current, (then) =>
    setLeaveThen(() => () => {
      dirty.current = false;
      setLeaveThen(null);
      then();
    }),
  );

  /* the browser's Back and Forward: the editor closes (or asks first, its address put back meanwhile) or opens */
  useEffect(() => {
    const onPop = () => {
      if (skipPop.current) {
        skipPop.current = false;
        return;
      }
      const want = new URL(window.location.href).searchParams.get("open");
      const d = draftNow.current;
      if (d && keyOf(d) === want) return;
      if (d && dirty.current) {
        toAddress(keyOf(d), true);
        pushed.current = true;
        setLeaveThen(() => closeEditor);
        return;
      }
      pushed.current = false;
      if (d) {
        setDraft(null);
        draftNow.current = null;
      }
      if (want !== null) openLatest.current();
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* while the editor is open with changes not saved: reloading or closing the tab asks (the browser's own question), and a
     link of the dashboard (the sidebar, the top bar) asks the leave question first */
  const open = !!draft;
  useEffect(() => {
    if (!open) return;
    const onUnload = (e: BeforeUnloadEvent) => {
      if (!dirty.current || leaveUnasked()) return;
      e.preventDefault();
      e.returnValue = "";
    };
    const onClick = (e: MouseEvent) => {
      if (!dirty.current || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin || url.href === window.location.href) return;
      e.preventDefault();
      e.stopPropagation();
      setLeaveThen(() => () => {
        if (url.pathname === window.location.pathname) return closeEditor();
        dirty.current = false;
        setLeaveThen(null);
        router.push(url.pathname + url.search + url.hash);
      });
    };
    window.addEventListener("beforeunload", onUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onUnload);
      document.removeEventListener("click", onClick, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  /* `push`: opened from the list (its address becomes a step of the history); false: opened by its address */
  const openPage = (p: InfoPage, push = true) => {
    const legal = legalOf(p);
    if (push) {
      toAddress(String(p.id), true);
      pushed.current = true;
    }
    dirty.current = false;
    setDraft({
      no: ++openings,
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
  const openEmptyPolicy = (k: LegalPage, push = true) => {
    const tpl = publicSettings().store_legal_templates[k];
    if (push) {
      toAddress(k, true);
      pushed.current = true;
    }
    dirty.current = false;
    setDraft({ no: ++openings, id: "new", legal: k, pol: false, type: legalStarter(k).type, title: tpl.title[tl] || tpl.title[tl === "ar" ? "en" : "ar"], published: true, footer: true, auto: false, address: "" });
    window.scrollTo({ top: 0 });
  };
  /* a new page starts hidden: customers see it once he chooses «ظاهرة» / "Visible" (owner, 17 Dec 2026, decision #16) */
  const openNew = (pol: boolean, push = true) => {
    if (push) {
      toAddress("new", true);
      pushed.current = true;
    }
    dirty.current = false;
    setDraft({ no: ++openings, id: "new", legal: null, pol, type: pol ? 2 : 0, title: "", published: false, footer: true, auto: false, address: "" });
    window.scrollTo({ top: 0 });
  };

  /* his pages as he puts them in order: shown at once, sent when he drops one (or presses an arrow) */
  const [order, setOrder] = useState<InfoPage[] | null>(null);
  const orderSent = useRef<number[] | null>(null);
  const keepOrder = async (next: InfoPage[]) => {
    const was = orderSent.current ?? pages.map((p) => p.id);
    const set = next.map((p) => p.id);
    if (was.join() === set.join()) return setOrder(null);
    orderSent.current = set;
    const r = await sendPage({ op: "order", kind: "pages", id: "order", was, set });
    /* another one was dropped meanwhile: that one's answer says it */
    if (orderSent.current !== set) return;
    orderSent.current = null;
    setOrder(null);
    if (r.result === "ok") toast({ key: "pg-order", title: c.orderSaved });
    else notKeptToast(lang, r);
  };

  if (draft)
    return (
      <Shell screen={screen}>
        <Editor
          key={draft.no}
          draft={draft}
          setDraft={setDraft}
          lang={lang}
          textLang={tl}
          both={storeLang === "both"}
          page={typeof draft.id === "number" ? pages.find((p) => p.id === draft.id) : undefined}
          pagesNow={pagesNow}
          onMade={(id) => toAddress(String(id), false)}
          liveSlug={liveSlug}
          close={closeEditor}
          tryClose={askThenClose}
          onDirty={(d) => {
            dirty.current = d;
          }}
          leaveThen={leaveThen}
          setLeaveThen={setLeaveThen}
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
        {kept.state === "failed" ? (
          <KindFailed lang={lang} kinds={["pages"]} />
        ) : !ready ? (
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
                          <span className="min-w-0 py-2.5">
                            <span className="block truncate text-base font-medium leading-6 text-fg">{p && !(sw.auto && p.auto) ? t(p.title) || c.untitled : tpl.title[lang] || tpl.title[other]}</span>
                            <span className="mt-0.5 block text-[12.5px] leading-5 text-muted">{c.polTip[k]}</span>
                          </span>
                          <span className="hidden text-[15px] leading-6 text-muted md:block">{p && sw.auto && p.auto ? c.auto : p ? missingChip(p) : ""}</span>
                          <Badge on={!!p && isShown(p)}>{p ? (isShown(p) ? c.visible : c.hidden) : c.empty}</Badge>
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
                        <Badge on={isShown(p)}>{isShown(p) ? c.visible : c.hidden}</Badge>
                        {CHEVRON}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </Reveal>
          </>
        )}
      </Shell>
    );
  }

  /* «الصفحات»: his pages, policies left out */
  const listed = order ?? pages;
  const mine = listed.filter((p) => !isPol(p));
  const q = query.trim();
  /* «ترتيب التذييل» / "Footer order": his pages as the store lists them (the order of the saved list: the footer's links
     and the phone menu's), which he changes here (pages test, 18 Dec 2026: the footer always showed the newest first) */
  const ordering = sort === 2;
  const found = mine.filter((p) => searchMatches([p.title.en, p.title.ar], q));
  const shown = ordering ? found : [...found].sort(sort === 0 ? (a, b) => b.created - a.created : (a, b) => t(a.title).localeCompare(t(b.title), lang));
  /* his pages in their new order, put back in the places his pages have in the whole list (the policies keep theirs) */
  const placed = (next: InfoPage[]): InfoPage[] | null => {
    const slots = listed.flatMap((p, i) => (isPol(p) ? [] : [i]));
    if (next.length !== slots.length) return null;
    const out = [...listed];
    slots.forEach((at, k) => (out[at] = next[k]));
    return out;
  };
  const reorderMine = (next: InfoPage[]) => setOrder((o) => placed(next) ?? o);
  /* the new order goes to the server as he drops the page, and he is told once it is kept there (the shared toast stack) */
  const orderKept = () => {
    if (order) void keepOrder(order);
  };
  const moveMine = (i: number, by: -1 | 1) => {
    const j = i + by;
    if (j < 0 || j >= mine.length) return;
    const next = [...mine];
    [next[i], next[j]] = [next[j], next[i]];
    const all = placed(next);
    if (!all) return;
    setOrder(all);
    void keepOrder(all);
  };
  /* two of his pages with the same name: each is marked in the list (the editor says so while he types) */
  const sameName = (p: InfoPage) => sameNamePage(mine, p.id, tl, p.title[tl] ?? "");
  return (
    <Shell screen={screen}>
      {/* PARITY: the mock-up's ghost «تخصيص» (gear) button opens «تخصيص الصفحات» (shared.md §18), a screen the app does not
          have yet: left out until that screen is built, so it never leads nowhere */}
      <Head eyebrow={c.group} title={[c.yours, ""]} lead={c.yoursLead} right={ready && mine.length === 0 ? undefined : <button type="button" onClick={() => openNew(false)} className={`${btnInk} h-10 px-4`}>+ {c.newPage}</button>} />
      {kept.state === "failed" ? (
        <KindFailed lang={lang} kinds={["pages"]} />
      ) : !ready ? (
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
          {ordering && <p className="border-b border-dk-line bg-dk-soft px-4 py-2.5 text-[12.5px] leading-relaxed text-muted">{c.orderHint}</p>}
          {shown.length === 0 ? (
            <div className="p-3">
              <EmptyState compact live icon="mypages" hint={c.noMatch} />
            </div>
          ) : ordering && !q ? (
            <Reorder.Group axis="y" values={mine} onReorder={reorderMine} className="grid gap-0.5 p-1.5">
              {mine.map((p, i) => (
                <OrderRow key={p.id} page={p} first={i === 0} last={i === mine.length - 1} onUp={() => moveMine(i, -1)} onDown={() => moveMine(i, 1)} onDrop={orderKept} words={c}>
                  <button type="button" onClick={() => openPage(p)} className="flex min-w-0 flex-1 items-center justify-between gap-2.5 rounded-xl px-2 py-[13px] text-start transition-colors duration-200 hover:bg-dk-soft">
                    <PageName title={t(p.title) || c.untitled} same={sameName(p) ? c.sameTag : ""} />
                    <Badge on={isShown(p)}>{isShown(p) ? c.visible : c.hidden}</Badge>
                  </button>
                </OrderRow>
              ))}
            </Reorder.Group>
          ) : (
            <ul className="grid gap-0.5 p-1.5">
              {shown.map((p) => (
                <li key={p.id}>
                  <button type="button" onClick={() => openPage(p)} className="flex w-full items-center justify-between gap-2.5 rounded-xl px-4 py-[13px] text-start transition-colors duration-200 hover:bg-dk-soft">
                    <PageName title={t(p.title) || c.untitled} same={sameName(p) ? c.sameTag : ""} />
                    <span className="flex shrink-0 items-center gap-2">
                      {missingChip(p)}
                      <Badge on={isShown(p)}>{isShown(p) ? c.visible : c.hidden}</Badge>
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

/* a page's name in the list, marked when another of his pages has the same one */
function PageName({ title, same }: { title: string; same: string }) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <b className="min-w-0 truncate text-sm font-semibold">{title}</b>
      {same && <span className="shrink-0 whitespace-nowrap rounded-lg bg-amber-50 px-2 py-0.5 text-[11.5px] font-semibold text-amber-800">{same}</span>}
    </span>
  );
}

/* a row of the «ترتيب التذييل» list: pulled by its handle (the rest of the row opens the page), or moved by its arrows */
function OrderRow({ page, first, last, onUp, onDown, onDrop, words, children }: { page: InfoPage; first: boolean; last: boolean; onUp: () => void; onDown: () => void; onDrop: () => void; words: (typeof copy)["en"]; children: React.ReactNode }) {
  const drag = useDragControls();
  const arrow = "grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted transition hover:bg-dk-soft hover:text-fg disabled:pointer-events-none disabled:opacity-30";
  return (
    <Reorder.Item value={page} dragListener={false} dragControls={drag} onDragEnd={onDrop} className="relative flex items-center gap-1 rounded-xl bg-white ps-1" whileDrag={{ scale: 1.01, boxShadow: "0 10px 24px -12px rgb(var(--dark) / .35)", zIndex: 2 }}>
      <span
        role="img"
        aria-label={words.drag}
        title={words.drag}
        onPointerDown={(e) => {
          e.preventDefault();
          drag.start(e);
        }}
        className="grid h-9 w-7 shrink-0 cursor-grab touch-none place-items-center text-muted active:cursor-grabbing"
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden><circle cx="9" cy="6" r="1.5" /><circle cx="15" cy="6" r="1.5" /><circle cx="9" cy="12" r="1.5" /><circle cx="15" cy="12" r="1.5" /><circle cx="9" cy="18" r="1.5" /><circle cx="15" cy="18" r="1.5" /></svg>
      </span>
      {children}
      <button type="button" onClick={onUp} disabled={first} aria-label={words.up} title={words.up} className={arrow}>
        <svg {...s18} width={16} height={16}><path d="M12 19V5M6 11l6-6 6 6" /></svg>
      </button>
      <button type="button" onClick={onDown} disabled={last} aria-label={words.down} title={words.down} className={arrow}>
        <svg {...s18} width={16} height={16}><path d="M12 5v14M6 13l6 6 6-6" /></svg>
      </button>
    </Reorder.Item>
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
  page: pageNow,
  pagesNow,
  onMade,
  liveSlug,
  close,
  tryClose,
  onDirty,
  leaveThen,
  setLeaveThen,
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
  /* a new page was made by its first save: its id */
  onMade: (id: number) => void;
  liveSlug: string;
  /* closes it at once (saved or deleted) */
  close: () => void;
  /* the back arrow and Cancel: asks first when there are changes not saved */
  tryClose: () => void;
  /* whether he changed something since it opened or was last saved */
  onDirty: (dirty: boolean) => void;
  /* the leave question is showing: what happens if he leaves */
  leaveThen: (() => void) | null;
  setLeaveThen: (then: (() => void) | null) => void;
}) {
  const c = copy[lang];
  /* the page as last seen in the list: deleted meanwhile in another tab, his Save brings it back instead of being lost */
  const pageSeen = useRef(pageNow);
  if (pageNow) pageSeen.current = pageNow;
  const page = pageNow ?? (typeof draft.id === "number" ? pageSeen.current : undefined);
  /* the page his changes start from: as it opened, then as his last Save left it (or as it is now, once he was told it was
     changed elsewhere); and the number of a new one, the same for each press of Save */
  const saw = useRef(pageNow);
  const madeId = useRef<number | null>(null);
  /* the language of the words he writes here: it starts as the dashboard's (or his store's one language, storeEnglish.ts);
     a store in both languages switches it here, without leaving the page (owner, 22 Dec 2026) */
  const [tl, setTl] = useState<Lang>(textLang);
  /* what he wrote in the language not showing now, and what it was when it opened: one Save keeps both */
  const [stash, setStash] = useState<Partial<Record<Lang, { title: string; doc: RichDoc; from: { title: string; doc: string } }>>>({});
  const other = tl === "ar" ? "en" : "ar";
  const ps = usePublicSettings();
  const sw = ps.info_pages;
  const returnDays = useReturnDays();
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
  /* the address the link box opened with: only a typed change of it is kept by Save */
  const urlWas = useRef("");
  const [marks, setMarks] = useState({ bold: false, italic: false, underline: false, ul: false, ol: false, align: "", block: "p" });
  const [asking, setAsking] = useState(false);
  /* the links of his store that lead to this page, worked out when they are shown: while hiding it or before deleting it */
  const linksHere = useMemo(
    () => (typeof draft.id === "number" && (asking || !draft.published) ? linksToPage(draft.id, pagesNow.current, lang) : { names: [] as string[], count: 0 }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [draft.id, draft.published, asking, lang],
  );
  /* PARITY: use <Toast> («تم حفظ الصفحة» + title on save, «عاد نص قالب بسطة» / «يمكنك تعديل النص الآن» on the switch;
     built on build-shared-2026-12-13). Until then the switch says it in its own hint line below. */
  const saving = useSending();
  /* what he had when it opened (or last saved): the side panel's choices and the text as the box reads it back */
  const startDraft = useRef(JSON.stringify(draft));
  const [textChanged, setTextChanged] = useState(false);
  const kept = stash[other];
  /* the title showing as it came when the editor (or this language) opened, or was last saved */
  const openedTitle = () => (JSON.parse(startDraft.current) as Draft).title;
  const keptTitle = !!kept && kept.title !== kept.from.title;
  const keptText = !!kept && JSON.stringify(kept.doc) !== kept.from.doc;
  const dirty = pageChanged({ lock, draft: JSON.stringify(draft), start: startDraft.current, words: textChanged || keptTitle || keptText });
  useEffect(() => {
    onDirty(dirty);
  }, [dirty, onDirty]);
  /* «احفظ ثم غادر» in the leave question: where to go once the page is saved */
  const thenLeave = useRef<(() => void) | null>(null);
  /* (nothing changes in it from Save until it closes: what was typed meanwhile would be lost) */
  const formRef = useSaveHold<HTMLFormElement>(saving.state === "loading" || saving.state === "success");
  /* a title cut to its last whole word as he pasted or typed past the limit */
  const [titleCut, setTitleCut] = useState(false);
  /* the selection inside the box when he went to the link box or a button, put back before a command runs */
  const range = useRef<Range | null>(null);

  /* the template's text, as Bastah's staff wrote it in Diwan, for this language */
  const tplDoc = (k: LegalPage, l: Lang = tl): { title: string; doc: RichDoc } => {
    const tp = shownTpl(k);
    const o: Lang = l === "ar" ? "en" : "ar";
    const title = tp.title[l] || tp.title[o];
    return { title, doc: plainToRich(tp.body[l] || tp.body[o], title) };
  };

  /* the page's words in a language he has not opened yet */
  const wordsIn = (l: Lang): { title: string; doc: RichDoc } => {
    if (lock && draft.legal) return tplDoc(draft.legal, l);
    if (!page) return { title: draft.legal ? publicSettings().store_legal_templates[draft.legal].title[l] ?? "" : "", doc: [] };
    return { title: page.title[l] ?? "", doc: page.content[l] || page.rich?.[l]?.length ? richOf(page.rich, page.content[l], l, page.title[l]) : [] };
  };
  /* «العربية | English»: the words showing are put aside as they are, and the other language's come in */
  const writeIn = (l: Lang) => {
    const el = box.current;
    if (l === tl || !el) return;
    const opened = JSON.parse(startDraft.current) as typeof draft;
    const here = { title: draft.title, doc: readEditor(el), from: { title: opened.title, doc: startDoc.current } };
    const there = stash[l];
    const next = there ?? wordsIn(l);
    fillEditor(el, next.doc);
    const read = JSON.stringify(readEditor(el));
    startDoc.current = there ? there.from.doc : read;
    startDraft.current = JSON.stringify({ ...opened, title: there ? there.from.title : next.title });
    range.current = null;
    setStash({ [tl]: here });
    setTl(l);
    setDoc(next.doc);
    setTextChanged(read !== startDoc.current);
    setDraft({ ...draft, title: next.title });
    setErrors({});
    setTitleCut(false);
    setLinkOpen(false);
    if (!next.title && !lock) setTimeout(() => titleRef.current?.focus({ preventScroll: true }), 0);
  };

  /* his store's languages changed while the editor is open (the account menu's «لغات المتجر», another tab): a store in one
     language is written in that one; the words of the other are put aside, not lost. The dashboard's language changes
     only the page around the boxes. */
  useEffect(() => {
    if (!both && tl !== textLang) writeIn(textLang);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [both, textLang]);
  /* a mistake's words are in the dashboard's language as it was */
  useEffect(() => setErrors({}), [lang]);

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
  /* the automatic return policy again once his return days are read, or change */
  useEffect(() => {
    if (!box.current || !lock || draft.legal !== "returns") return;
    const start = tplDoc("returns").doc;
    fillEditor(box.current, start);
    setDoc(start);
    startDoc.current = JSON.stringify(readEditor(box.current));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [returnDays]);

  const len = richLength(doc);
  const sync = () => {
    if (!box.current) return;
    const now = readEditor(box.current);
    setDoc(now);
    setTextChanged(JSON.stringify(now) !== startDoc.current);
    if (errors.content) setErrors((e) => ({ ...e, content: undefined }));
  };

  /* the buttons that are on (bold, italic, underline, a list, the alignment) and the text style, as the cursor moves */
  useEffect(() => {
    const onSel = () => {
      const el = box.current;
      const s = document.getSelection();
      if (!el || !s || !s.rangeCount) return;
      const r = s.getRangeAt(0);
      if (!el.contains(r.commonAncestorContainer)) return;
      range.current = r.cloneRange();
      const v = String(document.queryCommandValue("formatBlock") || "p").toLowerCase();
      /* the side the line is drawn on, whether he chose it or it is the language's own */
      const at = s.anchorNode instanceof Element ? s.anchorNode : s.anchorNode?.parentElement;
      const cs = getComputedStyle(at && el.contains(at) ? at : el);
      const ta = cs.textAlign.replace("-webkit-", "");
      const align = ta === "center" ? "center" : ta === "left" || ta === "right" ? ta : (ta === "end") === (cs.direction === "rtl") ? "left" : "right";
      const on = (cmd: string) => document.queryCommandState(cmd);
      setMarks({ bold: on("bold"), italic: on("italic"), underline: on("underline"), ul: on("insertUnorderedList"), ol: on("insertOrderedList"), align, block: v === "h2" || v === "h3" ? v : "p" });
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
    urlWas.current = a && box.current?.contains(a) ? a.getAttribute("href") ?? "" : "";
    setUrl(urlWas.current);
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
      return false;
    }
    setLinkOpen(false);
    restore();
    const s = document.getSelection();
    if (!s || !s.rangeCount || s.getRangeAt(0).collapsed) {
      /* nothing selected: the link's own words go in, as a link */
      document.execCommand("insertHTML", false, docHtml([{ k: "p", r: [{ t: v.replace(/^(mailto|tel):/i, ""), href: v }] }]).replace(/^<p>|<\/p>$/g, ""));
    } else document.execCommand("createLink", false, v);
    sync();
    return true;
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
      if (box.current) setTextChanged(JSON.stringify(readEditor(box.current)) !== startDoc.current);
      setDraft({ ...draft, auto: true, title: tp.title });
      setStash({});
      setErrors({});
    } else {
      setDraft({ ...draft, auto: false });
      /* the other language starts from the template's text too, his to change from now on */
      const was = publicSettings().store_legal_templates[draft.legal];
      setStash(both && was.title[other] && was.body[other] ? { [other]: { ...tplDoc(draft.legal, other), from: { title: "", doc: "" } } } : {});
    }
  };

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (saving.state === "loading" || saving.state === "success") return;
    /* a link typed but not added with its button yet is added first, never dropped */
    if (linkOpen && !lock && url.trim() && url.trim() !== urlWas.current && !addLink()) {
      thenLeave.current = null;
      return;
    }
    const now = box.current ? readEditor(box.current) : doc;
    const next: typeof errors = {};
    /* A page written only in the other language can still be saved from this one (to hide it, say): with both of this
       language's boxes empty they stay empty (the other language's text shows faded) and the page is checked by the
       other language's text. */
    const oth = kept ?? wordsIn(other);
    const othLen = richLength(oth.doc);
    const othWritten = isNew ? !!kept && sideWritten({ title: kept.title, text: othLen, opened: kept.from.title }, true) : visibleLength(oth.title) + othLen > 0;
    const byOther = !sideWritten({ title: draft.title, text: richLength(now), opened: openedTitle() }, isNew) && othWritten;
    if (!lock) {
      if (visibleLength(byOther ? oth.title : draft.title) < 2) next.title = c.errTitle;
      const n = byOther ? othLen : richLength(now);
      if (n < 5) next.content = c.errContent;
      else if (!byOther && n > RICH_MAX) next.content = c.errLong;
    }
    /* its readable address: unique among his pages, never a number alone or a word the store uses */
    const address = keptPageAddress(draft.address);
    const addrProblem = pageAddressProblem(address, pagesNow.current, draft.id);
    if (addrProblem) next.address = c.addressErr[addrProblem];
    /* what to fix is in the other language: it opens, so the message stands by the right box */
    const tooLong = !lock && keptText && othLen > RICH_MAX && !next.title && !next.content;
    if (tooLong) next.content = c.errLong;
    if (both && (tooLong || (byOther && (next.title || next.content)))) writeIn(other);
    setErrors(next);
    if (next.title || next.content || next.address) {
      /* «احفظ ثم غادر» with something to fix: he stays, at the field to fix */
      thenLeave.current = null;
      /* the first wrong field takes the focus, in the middle of the screen */
      const el = next.title ? titleRef.current : next.content ? box.current : addressRef.current;
      el?.focus({ preventScroll: true });
      el?.scrollIntoView({ block: "center", behavior: "smooth" });
      return;
    }

    if (draft.id !== "new" && !saw.current && !page) return;
    const tp = lock && draft.legal ? ps.store_legal_templates[draft.legal] : null;
    const plain = cleanLines(richPlain(now), RICH_MAX + 2000);
    /* this language's words; the other language's stay as they are */
    const wordsHere = (saved: InfoPage | null): Pick<InfoPage, "title" | "content" | "rich"> => {
      if (tp) return { title: { ...tp.title }, content: { ...tp.body } };
      /* An automated policy he turns off here keeps, in the other language, the template's words as customers read them
         until now (pages test 18 Dec 2026, POL-01): the copy saved with it can be older than Diwan's template */
      const was = saved && draft.legal && sw.auto && saved.auto === true ? shownTpl(draft.legal) : null;
      const p: InfoPage | null =
        saved && was && (was.title[other] || was.body[other])
          ? { ...saved, title: { ...saved.title, [other]: was.title[other] || saved.title[other] }, content: { ...saved.content, [other]: was.body[other] || saved.content[other] }, ...(saved.rich ? { rich: Object.fromEntries(Object.entries(saved.rich).filter(([k]) => k !== other)) as RichBi } : {}) }
          : saved;
      if (byOther && p) return { title: p.title, content: p.content, ...(p.rich ? { rich: p.rich } : {}) };
      const title = { ...(p?.title ?? { en: "", ar: "" }), [tl]: byOther ? "" : cleanLine(fitPageTitle(draft.title), PAGE_TITLE_MAX) };
      /* with the formatting switched off in Diwan, text he did not touch stays exactly as saved, formatted copy and all
         (it shows again once the formatting is back on) */
      if (!rich && p && JSON.stringify(now) === startDoc.current) return { title, content: p.content, ...(p.rich ? { rich: p.rich } : {}) };
      const content = { ...(p?.content ?? { en: "", ar: "" }), [tl]: plain };
      const r: RichBi = { ...(p?.rich ?? {}) };
      if (rich && now.length) r[tl] = now;
      else delete r[tl];
      return { title, content, ...(r.en || r.ar ? { rich: r } : {}) };
    };
    /* and what he wrote in the other language before switching; a new page's title there too when he left it as it came
       (a policy opens with the template's title), or the page would not be in the store in that language */
    const words = (saved: InfoPage | null): Pick<InfoPage, "title" | "content" | "rich"> => {
      const w = wordsHere(saved);
      if (tp || !kept || (saved ? !keptTitle && !keptText : !othWritten)) return w;
      const title = keptTitle || !saved ? { ...w.title, [other]: cleanLine(fitPageTitle(kept.title), PAGE_TITLE_MAX) } : w.title;
      if (!keptText) return { ...w, title };
      const r: RichBi = { ...(w.rich ?? {}) };
      if (rich && kept.doc.length) r[other] = kept.doc;
      else r[other] = undefined;
      return { title, content: { ...w.content, [other]: cleanLines(richPlain(kept.doc), RICH_MAX + 2000) }, ...(r.en || r.ar ? { rich: r } : {}) };
    };
    const meta = {
      published: draft.published,
      footer: draft.footer,
      ...(draft.legal ? { legal: draft.legal } : {}),
      ...(lock ? { auto: true } : {}),
      ...(!draft.legal && draft.pol && sw.ownPolicies ? { pol: true } : {}),
      ...(address ? { address } : {}),
    };
    let stay = draft;
    const value = (p: Omit<InfoPage, "id" | "created">) => JSON.parse(JSON.stringify(p)) as object;
    /* `did`: a Save before this one had no answer and turned out to be done, so he goes on from what it made of the page */
    const makeOp = (did: readonly PageOp[]): PageOp | null => {
      const l = did.length ? kindNow("pages")?.list ?? [] : pagesNow.current;
      const last = did.at(-1);
      const there = last && l.find((p) => String(p.id) === last.id);
      if (there) {
        const mine = last.op === "set" && saw.current ? putPageDiff(saw.current, last) : there;
        saw.current = typeof mine === "string" ? there : mine;
      }
      const made = draft.id === "new" && !!there;
      const was = saw.current ?? page;
      if (was && (draft.id !== "new" || made)) {
        const id = made ? was.id : draft.id;
        /* the address it leaves keeps working: the server keeps it with the page (pageAddress.ts keptOldAddresses) */
        const { rich: _r, auto: _a, pol: _p, address: _ad, was: _w, id: _id, created: _c, ...rest } = was;
        const now = { ...rest, ...words(made ? null : was), ...meta };
        /* deleted meanwhile: his Save brings it back */
        if (!l.some((p) => p.id === id)) return { op: "add", kind: "pages", id: String(id), value: value(now) };
        const diff = pageDiff(was, { ...now, id: was.id, created: was.created });
        return diff && { op: "set", kind: "pages", id: String(id), ...diff };
      }
      /* a policy made from its empty row takes its starting page's id when no page has it (so it is known as that
         policy everywhere); any other new page never takes the id of a deleted one (links to that page would open this
         one): above every id in the list and above the starting pages (1 to 3), and at least the seconds since 2026
         began, which only grow */
      const st = draft.legal ? legalStarter(draft.legal) : null;
      const id = (madeId.current ??= st && !l.some((p) => p.id === st.id) ? st.id : newPageId(l));
      /* from now on this editor edits that page */
      stay = { ...draft, id, title: byOther ? "" : draft.title };
      return { op: "add", kind: "pages", id: String(id), value: value({ type: st ? st.type : draft.type, ...words(null), ...meta }) };
    };
    const first = makeOp([]);
    const after = thenLeave.current;
    thenLeave.current = null;
    void saving.send(async (): Promise<Outcome> => sendOnLast("pages", first?.id ?? String(draft.id), makeOp, designMine), (r) => r.result === "ok").then((r) => {
      if (!r) return;
      const there = kindNow("pages")?.list?.find((p) => p.id === stay.id);
      if (r.result === "ok" || r.result === "changed") saw.current = there ?? saw.current;
      /* made by a try whose answer was lost: his next Save changes that page */
      if (there && stay !== draft) {
        if (r.result !== "ok") startDraft.current = JSON.stringify({ ...(JSON.parse(startDraft.current) as Draft), id: stay.id });
        setDraft(stay);
        onMade(stay.id as number);
      }
      if (r.result !== "ok") {
        if (r.result === "refused" && r.code === "address") {
          setErrors({ address: c.addressErr.taken });
          addressRef.current?.focus();
        } else notKeptToast(lang, r);
        return;
      }
      /* kept: nothing is left to lose by leaving */
      startDraft.current = JSON.stringify(stay);
      startDoc.current = JSON.stringify(now);
      if (kept) setStash(isNew && !othWritten ? {} : { [other]: { ...kept, from: { title: kept.title, doc: JSON.stringify(kept.doc) } } });
      setTextChanged(false);
      onDirty(false);
      /* saving takes him back to the list (owner, 9 Dec), once the button says Saved (or where he was going: «احفظ ثم غادر») */
      saving.afterSaved(after ?? close);
    });
  };

  const removing = useSending();
  const remove = async () => {
    if (typeof draft.id !== "number") return;
    const op: DesignOp = { op: "remove", kind: "pages", id: String(draft.id) };
    const r = await removing.send(() => sendPage(op), (x) => x.result === "ok");
    if (!r) return;
    if (r.result === "ok") close();
    else notKeptToast(lang, r);
  };

  const heading = (policy ? (isNew ? c.addPol : c.editPol) : isNew ? c.addPage : c.editPage) as [string, string];
  const placeholder = page && !page.content[tl] && page.content[other] ? page.content[other].slice(0, 400) : draft.legal ? c.polPh : draft.pol ? c.ownPh : c.contentPh;
  const hasText = len > 0;
  /* a store in both languages: what the page is missing in one of them, as it stands in the boxes now (missingIn's rule) */
  const has: Record<Lang, { title: boolean; text: boolean }> = {
    [tl]: { title: !!draft.title.trim() && (!isNew || sideWritten({ title: draft.title, text: len, opened: openedTitle() }, true)), text: hasText },
    [other]: kept
      ? { title: !!kept.title.trim() && (!isNew || sideWritten({ title: kept.title, text: richLength(kept.doc), opened: kept.from.title }, true)), text: richLength(kept.doc) > 0 }
      : { title: !!page?.title[other]?.trim(), text: !!page?.content[other]?.trim() || !richEmpty(page?.rich?.[other]) },
  } as Record<Lang, { title: boolean; text: boolean }>;
  const lacks = (l: Lang): "title" | "text" | null => {
    const o = has[l === "ar" ? "en" : "ar"];
    return !(o.title || o.text) ? null : !has[l].title ? "title" : o.text && !has[l].text ? "text" : null;
  };
  const lackL = both && !lock ? ([other, tl] as Lang[]).find((l) => lacks(l)) ?? null : null;
  const rtl = lang === "ar";
  /* the alignment buttons: the reading side first («محاذاة لليمين» in Arabic, "Align left" in English) */
  const AL = {
    left: <path d="M4 6h16M4 12h10M4 18h14" />,
    center: <path d="M4 6h16M7 12h10M5 18h14" />,
    right: <path d="M4 6h16M10 12h10M6 18h14" />,
  };
  const startSide = rtl ? "right" : "left";
  const endSide = rtl ? "left" : "right";
  const justify = { left: "justifyLeft", center: "justifyCenter", right: "justifyRight" };
  const alignItem = (side: "left" | "center" | "right", label: string) => ({ id: side, label, on: marks.align === side, press: () => run(justify[side]), face: <svg {...s18}>{AL[side]}</svg> });

  return (
    <>
      <div className="mb-3 flex items-center gap-2.5">
        <button type="button" onClick={tryClose} aria-label={policy ? c.back : c.backPages} className="grid h-[38px] w-[38px] place-items-center rounded-full border border-dk-line bg-white transition hover:-translate-y-px">
          {rtl ? "→" : "←"}
        </button>
        <span className="text-muted">{policy ? c.pathPol : c.pathPages}</span>
      </div>
      {/* PARITY: use the shared top bar's crumb (build-shared-2026-12-13): the mock-up puts the policy's title there while
          its editor is open (mps.js pgEditor); the app's top bar has no crumb yet */}
      <Head
        eyebrow={policy ? c.policies : c.pagesTab}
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

      <form ref={formRef} onSubmit={save} noValidate className="grid grid-cols-1 items-start gap-[22px] min-[1100px]:grid-cols-[minmax(0,1fr)_300px]">
        <div className="flex min-w-0 flex-col gap-3.5">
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
            {both && (
              <div className="flex flex-wrap items-center gap-3">
                <PillGroup
                  variant="segment"
                  size="sm"
                  aria-label={c.pageLang}
                  className="!bg-silver"
                  value={tl}
                  onChange={(v) => writeIn(v as Lang)}
                  options={[
                    { value: "ar", label: "العربية" },
                    { value: "en", label: "English" },
                  ]}
                />
                {lackL && <MissingChip>{c.missing[lackL]}</MissingChip>}
              </div>
            )}
            <div>
              <label htmlFor="pg-title" className="mb-1.5 flex items-center gap-1 text-[13px] font-semibold">
                {c.titleL}
                <span aria-hidden className="text-[#c0362c]">*</span>
                {/* how much room is left, like the content's count beside it (pages test: a long title stopped with no sign) */}
                {!lock && <span dir="ltr" className={`ms-auto text-xs tabular-nums ${draft.title.length >= PAGE_TITLE_MAX ? "font-semibold text-amber-800" : "font-medium text-muted"}`}>{`${draft.title.length} / ${PAGE_TITLE_MAX}`}</span>}
              </label>
              <input
                id="pg-title"
                ref={titleRef}
                dir={tl === "ar" ? "rtl" : "ltr"}
                lang={tl}
                value={draft.title}
                readOnly={lock}
                onChange={(e) => {
                  /* at the limit one more letter is not taken (the count and the line under the box say why); a longer
                     paste ends at its last whole word, and he is told */
                  const v = e.target.value;
                  const kept = typedPageTitle(v, draft.title);
                  if (kept === null) return;
                  setTitleCut(kept !== v);
                  setDraft({ ...draft, title: kept });
                  if (errors.title) setErrors((x) => ({ ...x, title: undefined }));
                }}
                placeholder={kept?.title || page?.title[other] || (policy ? c.polTitlePh : c.titlePh)}
                autoComplete="off"
                aria-required
                aria-invalid={!!errors.title}
                className={`${field} h-[46px] text-sm ${lock ? "!bg-dk-cream text-dk-ink-2" : ""} ${errors.title ? "!border-[#c0362c] shadow-[0_0_0_3px_rgba(192,54,44,.18)]" : ""}`}
              />
              <AnimatePresence>{errors.title && <motion.p key="t" initial={{ x: -3 }} animate={{ x: [3, -3, 0] }} className="mt-1.5 text-xs text-[#c0362c]" role="alert">{errors.title}</motion.p>}</AnimatePresence>
              {!errors.title && !lock && sameNamePage(pagesNow.current, draft.id, tl, draft.title) && <p role="status" className="mt-1.5 text-xs font-semibold text-amber-800">{SAME_NAME_WORDS[lang]}</p>}
              {!lock && titleHasDroppedSigns(draft.title) && <p role="status" className="mt-1.5 text-xs font-semibold text-amber-800">{TITLE_SIGNS_WORDS[lang]}</p>}
              {!lock && (titleCut || draft.title.length >= PAGE_TITLE_MAX) && <p aria-live="polite" className="mt-1.5 text-xs font-semibold text-amber-800">{titleCut ? c.titleCut : c.titleFull}</p>}
            </div>

            <div>
              <span id="pg-content-l" className="mb-1.5 flex items-center gap-1 text-[13px] font-semibold">
                {c.contentL}
                <span aria-hidden className="text-[#c0362c]">*</span>
                <span dir="ltr" className="ms-auto text-xs font-medium text-muted">{`${countNum(len)} / ${countNum(RICH_MAX)}`}</span>
              </span>
              <div className={`overflow-hidden rounded-[14px] border bg-white transition focus-within:border-fg focus-within:shadow-[0_0_0_3px_rgb(var(--dark)/.1)] ${errors.content ? "border-[#c0362c]" : "border-control"} ${lock ? "!bg-dk-cream" : ""}`}>
                {rich && (
                  <>
                    <div className="border-b border-dk-line bg-dk-cream p-2">
                      <ToggleGroup
                        label={c.tools}
                        disabled={lock}
                        lead={
                          /* PARITY: use <GooeyDropdown> for «نوع النص» (built on build-shared-2026-12-13): in the mock-up it is a
                             full-width pill on its own row above the buttons */
                          <select disabled={lock} value={marks.block} aria-label={c.blockType} onChange={(e) => run("formatBlock", e.target.value)} className="dk-tg-select">
                            <option value="p">{c.para}</option>
                            <option value="h2">{c.h2}</option>
                            <option value="h3">{c.h3}</option>
                          </select>
                        }
                        sets={[
                          {
                            id: "style",
                            items: [
                              { id: "bold", label: c.bold, on: marks.bold, press: () => run("bold"), face: <b>B</b> },
                              { id: "italic", label: c.italic, on: marks.italic, press: () => run("italic"), face: <i className="font-serif">I</i> },
                              { id: "underline", label: c.underline, on: marks.underline, press: () => run("underline"), face: <u>U</u> },
                            ],
                          },
                          { id: "align", one: c.align, items: [alignItem(startSide, c.aStart), alignItem("center", c.aCenter), alignItem(endSide, c.aEnd)] },
                          {
                            id: "insert",
                            items: [
                              { id: "link", label: c.link, press: openLink, face: <svg {...s18}><path d="M8.19 18.44a3.63 3.63 0 0 1-5.13-5.13l5.13-5.12a3.63 3.63 0 0 1 5.12 5.12M15.81 5.56a3.63 3.63 0 0 1 5.13 5.13l-5.13 5.12a3.63 3.63 0 0 1-5.12-5.12" /></svg> },
                              { id: "ul", label: c.ul, on: marks.ul, press: () => run("insertUnorderedList"), mirror: true, face: <svg {...s18}><circle cx="3.5" cy="5" r="1.5" fill="currentColor" stroke="none" /><circle cx="3.5" cy="12" r="1.5" fill="currentColor" stroke="none" /><circle cx="3.5" cy="19" r="1.5" fill="currentColor" stroke="none" /><path d="M8 5h13M8 12h13M8 19h13" /></svg> },
                              { id: "ol", label: c.ol, on: marks.ol, press: () => run("insertOrderedList"), mirror: true, face: <svg {...s18}><path d="M10 6h10M10 12h10M10 18h10M4 4.5 5.5 3.5V9M3.6 13.6a1.5 1.5 0 1 1 2.4 1.7L3.6 18.5H6.5" /></svg> },
                            ],
                          },
                          { id: "clear", items: [{ id: "clear", label: c.clear, press: clear, face: <svg {...s18}><circle cx="12" cy="12" r="8" /><path d="m6.5 17.5 11-11" /></svg> }] },
                        ]}
                      />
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

            {/* under the boxes, so nothing moves while he types */}
            {lackL && (
              <div role="note" className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl bg-dk-warn-tint px-4 py-3 text-[13px] leading-relaxed text-fg">
                <span className="min-w-0 flex-1 basis-52">{c.missingHint(lackL, isNew && draft.legal && !has[lackL].text ? "policy" : lacks(lackL) ?? "title")}</span>
                {lackL !== tl && <button type="button" onClick={() => writeIn(lackL)} className={`${btnGhost} h-8 px-3 text-xs`}>{c.writeIn[lackL]}</button>}
              </div>
            )}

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
              <button type="button" onClick={tryClose} className={`${btnGhost} h-11 basis-full`}>{c.cancel}</button>
              <AnimatePresence mode="wait" initial={false}>
                {!isNew &&
                  (asking ? (
                    <motion.div key="ask" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }} className="mt-1.5 flex basis-full flex-wrap items-center gap-2 text-[12.5px] text-[#c0362c]">
                      <span>{c.deleteAsk}</span>
                      {/* the links of his store that lead here: he is told before it goes */}
                      {linksHere.count > 0 && <span className="basis-full rounded-lg bg-amber-50 px-3 py-2 text-[12.5px] font-semibold text-amber-800">{c.linksHere(linksHere.names, linksHere.count)}</span>}
                      <button type="button" onClick={() => void remove()} disabled={removing.busy} className="h-8 rounded-full bg-[#c0362c] px-3 text-xs font-semibold text-white">{c.deleteYes}</button>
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

      {/* the leave question, drawn like the store designer's (Designer.tsx): save and leave, keep editing, or leave */}
      <AnimatePresence>
        {leaveThen && (
          <motion.div key="leave" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }} className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4" onMouseDown={(e) => e.target === e.currentTarget && setLeaveThen(null)}>
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="pg-leave-t"
              initial={{ opacity: 0, y: 10, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.98 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.preventDefault();
                  setLeaveThen(null);
                }
              }}
              className="w-full max-w-sm rounded-3xl bg-white p-6 text-center text-fg shadow-2xl ring-1 ring-fg/10 sm:p-7"
            >
              <span aria-hidden className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-amber-500/15 text-amber-600 ring-8 ring-amber-500/5">
                <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 9v4M12 17h.01" /><path d="M10.3 3.9 2.4 17.6A2 2 0 0 0 4.1 20.6h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" /></svg>
              </span>
              <h2 id="pg-leave-t" className="mt-4 text-lg font-bold">{c.leaveTitle}</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">{c.leaveBody}</p>
              <button
                type="button"
                onClick={() => {
                  thenLeave.current = leaveThen;
                  setLeaveThen(null);
                  formRef.current?.requestSubmit();
                }}
                className="mt-6 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-ink px-4 text-sm font-bold text-onink shadow-sm transition hover:bg-deep"
              >
                {c.leaveSave}
              </button>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button type="button" autoFocus onClick={() => setLeaveThen(null)} className="h-11 whitespace-nowrap rounded-xl border border-fg/15 px-3 text-sm font-semibold transition hover:bg-dk-soft">{c.leaveStay}</button>
                <button type="button" onClick={() => leaveThen()} className="h-11 whitespace-nowrap rounded-xl px-3 text-sm font-semibold text-[#c0362c] transition hover:bg-[#fbe6e4]">{c.leaveGo}</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

/* the editor's own words for the designer's page panel (components/designer/PageEditor.tsx): a page with formatting or an
   automated policy is edited here, not in the designer's plain box */
export const formattedIn = (p: InfoPage, l: Lang): boolean => !!p.auto || !!p.rich?.[l]?.length;
