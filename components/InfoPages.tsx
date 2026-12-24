"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Reorder, useDragControls } from "framer-motion";
import { SEARCH_OPEN } from "./searchSources";
import { searchMatches } from "./foldText";
import { brandName } from "./content";
import { DashboardBar } from "./DashboardBar";
import { usePrefs } from "./Prefs";
import { publicSettings, usePublicSettings } from "./platformPublic";
import { LEGAL_PAGES, legalOf, legalStarter, type LegalPage } from "./diwan/platformSettings";
import { useOwnLeave } from "./leaveGuard";
import { leaveUnasked } from "./session";
import { toast } from "./dash/Toast";
import type { Lang } from "./content";
import { usePageTitle } from "./pageTitle";
import { onServer } from "./merchantApi";
import { useKind } from "./store/memory";
import { KindFailed } from "./store/words";
import { storeIsLive } from "./storefront/storage";
import { MissingChip } from "./MissingWords";
import { useStoreLanguage, useStoreLanguageKnown } from "./storefront/storeLanguageNow";
import { pageMissingIn, shownLangs } from "./storefront/pageLanguage";
import { richEmpty } from "./richDoc";
import { EmptyState } from "./dash/EmptyState";
import { starterPages } from "./infoPagesStore";
import { type Bi, btnInk, type Draft, field, Head, Icon2, type InfoPage, notKeptToast, Reveal, s18, sameNamePage, sendPage, SHIELD } from "./infoPageParts";
import { Editor } from "./InfoPageEditor";
import { copy } from "./infoPagesWords";

/* The info pages, as the mock-up draws them: two screens, «السياسات» (Bastah's return, terms and privacy policies, then his own) and «الصفحات»
   (his other pages), each opening a full-page editor with a formatting bar and a side panel.

   Policies start empty (owner, 9 Dec): a store has no return, terms or privacy page until he turns on «استخدم السياسة
   التلقائية» (the text then follows the template Bastah's staff write in Diwan, store_legal_templates, and is locked) or
   writes his own. A store that started before this keeps the pages it has (their old plain text reads as before).
   Each part of the editor can be switched off in Diwan (platform setting info_pages; the server keeps to it too). */

export { type InfoPage, PAGE_TITLE_MAX, fitPageTitle, typedPageTitle, titleHasDroppedSigns, TITLE_SIGNS_WORDS, newPageId, sameNamePage, SAME_NAME_WORDS } from "./infoPageParts";

/* His unsaved changes to the pages (the designer's draft keeps these): see pageChanges.ts */
export { keptPageChanges, pageChanges, withPageChanges, type PageChanges } from "./pageChanges";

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
      ar: "نوصّل إلى إربد وعمّان والسلط. نجهّز الطلبات خلال يوم أو يومَي عمل، ويستغرق التوصيل عادةً من يوم إلى 3 أيام بعد ذلك.\n\nستصلك رسالة عندما يكون طلبك في الطريق. اكتب هنا أسعار التوصيل وأي عرض توصيل مجاني.",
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
const CHEVRON = (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="justify-self-end text-muted ltr:-scale-x-100">
    <path d="M10 3.5L5.5 8l4.5 4.5" />
  </svg>
);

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
      {/* the mock-up's «تخصيص» (gear) button opens «تخصيص الصفحات», a screen the app does not have yet:
          left out until that screen is built, so it never leads nowhere */}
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

/* the editor's own words for the designer's page panel (components/designer/PageEditor.tsx): a page with formatting or an
   automated policy is edited here, not in the designer's plain box */
export const formattedIn = (p: InfoPage, l: Lang): boolean => !!p.auto || !!p.rich?.[l]?.length;
