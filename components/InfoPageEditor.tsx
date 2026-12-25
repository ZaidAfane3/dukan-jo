"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { cleanLine, cleanLines, visibleLength } from "./safe";
import { pageChanged, sideWritten } from "./pageWords";
import { publicSettings, usePublicSettings } from "./platformPublic";
import { legalStarter, type LegalPage } from "./diwan/platformSettings";
import { StatefulButton } from "./StatefulButton";
import { useSending } from "./useSending";
import { useSaveHold } from "./saveHold";
import type { Lang } from "./content";
import { designMine, pageDiff, putPageDiff, type DesignOp } from "./store/design";
import { kindNow, sendOnLast, type Outcome } from "./store/memory";
import { storeUrl } from "./siteAddress";
import { keptPageAddress, pageAddressProblem, pageParam, PAGE_ADDRESS_MAX, typedPageAddress } from "./pageAddress";
import { PillGroup } from "./dash/PillGroup";
import { loadConfig, loadDesignDraft } from "./storefront/storage";
import { MissingChip } from "./MissingWords";
import { myOnlyLang } from "./storefront/storeLanguageNow";
import { designLinksTo } from "./storefront/categoryLinks";
import { plainToRich, richEmpty, richLength, richOf, richPlain, RICH_MAX, type RichBi, type RichDoc } from "./richDoc";
import { docHtml, fillEditor, readEditor, readPastedHtml } from "./richText";
import { ToggleGroup } from "./dash/ToggleGroup";
import { returnsBoth } from "./returnsPromise";
import { returnDaysNow, useReturnDays } from "./storeReturnsNow";
import { countNum } from "./arCount";
import { btnInk, type Draft, field, fitPageTitle, Head, Icon2, type InfoPage, newPageId, notKeptToast, PAGE_TITLE_MAX, Reveal, s18, SAME_NAME_WORDS, sameNamePage, sendPage, SHIELD, TITLE_SIGNS_WORDS, titleHasDroppedSigns, typedPageTitle } from "./infoPageParts";
import { copy } from "./infoPagesWords";

/* The full-page editor of the Info pages (InfoPages.tsx) */

const btnGhost = "inline-flex items-center justify-center gap-2 rounded-full border border-dk-line bg-white px-4 text-[13px] font-semibold text-fg transition hover:-translate-y-px dk-press";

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

/* one change of his pages (store/design.ts) */
type PageOp = Extract<DesignOp, { kind: "pages" }>;

/* Bastah's template as his store shows it: the return one with his days (returnsPromise.ts) */
const shownTpl = (k: LegalPage) => {
  const t = publicSettings().store_legal_templates[k];
  return k === "returns" ? { ...t, body: returnsBoth(t.body, returnDaysNow()) } : t;
};

/* ---------------------------------------------------------------- the full-page editor */

export function Editor({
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
                <span aria-hidden className="text-dk-bad">*</span>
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
                className={`${field} h-[46px] text-sm ${lock ? "!bg-dk-cream text-dk-ink-2" : ""} ${errors.title ? "!border-dk-bad shadow-[0_0_0_3px_rgba(192,54,44,.18)]" : ""}`}
              />
              <AnimatePresence>{errors.title && <motion.p key="t" initial={{ x: -3 }} animate={{ x: [3, -3, 0] }} className="mt-1.5 text-xs text-dk-bad" role="alert">{errors.title}</motion.p>}</AnimatePresence>
              {!errors.title && !lock && sameNamePage(pagesNow.current, draft.id, tl, draft.title) && <p role="status" className="mt-1.5 text-xs font-semibold text-amber-800">{SAME_NAME_WORDS[lang]}</p>}
              {!lock && titleHasDroppedSigns(draft.title) && <p role="status" className="mt-1.5 text-xs font-semibold text-amber-800">{TITLE_SIGNS_WORDS[lang]}</p>}
              {!lock && (titleCut || draft.title.length >= PAGE_TITLE_MAX) && <p aria-live="polite" className="mt-1.5 text-xs font-semibold text-amber-800">{titleCut ? c.titleCut : c.titleFull}</p>}
            </div>

            <div>
              <span id="pg-content-l" className="mb-1.5 flex items-center gap-1 text-[13px] font-semibold">
                {c.contentL}
                <span aria-hidden className="text-dk-bad">*</span>
                <span dir="ltr" className="ms-auto text-xs font-medium text-muted">{`${countNum(len)} / ${countNum(RICH_MAX)}`}</span>
              </span>
              <div className={`overflow-hidden rounded-[14px] border bg-white transition focus-within:border-fg focus-within:shadow-[0_0_0_3px_rgb(var(--dark)/.1)] ${errors.content ? "border-dk-bad" : "border-control"} ${lock ? "!bg-dk-cream" : ""}`}>
                {rich && (
                  <>
                    <div className="border-b border-dk-line bg-dk-cream p-2">
                      <ToggleGroup
                        label={c.tools}
                        disabled={lock}
                        lead={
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
                        {errors.url && <p role="alert" className="m-0 basis-full text-xs text-dk-bad">{errors.url}</p>}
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
              <AnimatePresence>{errors.content && <motion.p key="c" initial={{ x: -3 }} animate={{ x: [3, -3, 0] }} className="mt-1.5 text-xs text-dk-bad" role="alert">{errors.content}</motion.p>}</AnimatePresence>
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
                className={`${field} h-[42px] text-sm ${errors.address ? "!border-dk-bad shadow-[0_0_0_3px_rgba(192,54,44,.18)]" : ""}`}
              />
              {liveSlug && (
                <p dir="ltr" className="mt-1.5 truncate text-start text-xs text-muted">{`${storeUrl(liveSlug)}?page=${keptPageAddress(draft.address) || (typeof draft.id === "number" ? draft.id : "…")}`}</p>
              )}
              <small id="pg-address-h" className="mt-1 block text-xs leading-relaxed text-muted">{c.addressHint}</small>
              {/* a new address: the old one keeps opening the page (pages test #6) */}
              {page?.address && keptPageAddress(draft.address) !== page.address && <p role="status" className="mt-1.5 text-xs font-semibold leading-relaxed text-amber-800">{c.addressMoved(page.address)}</p>}
              {errors.address && <p role="alert" className="mt-1.5 text-xs text-dk-bad">{errors.address}</p>}
            </section>
            {/* the footer link only means something for a visible page (owner, 9 Dec) */}
            {draft.published && (
              <section className="border-b border-dk-line py-4">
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
                    <motion.div key="ask" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }} className="mt-1.5 flex basis-full flex-wrap items-center gap-2 text-[12.5px] text-dk-bad">
                      <span>{c.deleteAsk}</span>
                      {/* the links of his store that lead here: he is told before it goes */}
                      {linksHere.count > 0 && <span className="basis-full rounded-lg bg-amber-50 px-3 py-2 text-[12.5px] font-semibold text-amber-800">{c.linksHere(linksHere.names, linksHere.count)}</span>}
                      <button type="button" onClick={() => void remove()} disabled={removing.busy} className="h-8 rounded-full bg-dk-bad px-3 text-xs font-semibold text-white">{c.deleteYes}</button>
                      <button type="button" autoFocus onClick={() => setAsking(false)} className="h-8 rounded-full border border-dk-line px-3 text-xs font-semibold text-fg">{c.cancel}</button>
                    </motion.div>
                  ) : (
                    <motion.button key="del" type="button" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setAsking(true)} className="mt-1.5 h-10 basis-full rounded-full border border-dk-bad/45 px-4 text-[12.5px] font-semibold text-dk-bad transition hover:bg-dk-bad-tint">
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
                <button type="button" onClick={() => leaveThen()} className="h-11 whitespace-nowrap rounded-xl px-3 text-sm font-semibold text-dk-bad transition hover:bg-dk-bad-tint">{c.leaveGo}</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
