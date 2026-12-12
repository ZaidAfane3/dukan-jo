"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { brandName, content, dateLocale, type Lang } from "./content";
import { DashboardBar } from "./DashboardBar";
import { pushNotification, refreshServerNotifications, serverMode } from "./notifications";
import { usePrefs } from "./Prefs";
import { cleanLine, cleanLines, imageRules, uploadProblemFor, visibleLength, type FileKind } from "./safe";
import { hasErrors, RequiredMark, RequiredNote, requiredNote } from "./Required";
import { ACCOUNT_LIMITS, cleanTickets, ticketKind, TICKET_MIN, TICKET_PICTURES, type Ticket } from "./safeAccount";
import { pickPicture } from "./designer/image";
import {
  createTicket, fetchThread, fetchTickets, newAttempt, pictureUrl, replyTicket, sendable, setTicketOpen,
  type MerchantStatus, type Sent, type ServerTicket, type Thread,
} from "./ticketsApi";
import { usePageTitle } from "./pageTitle";
import { Skeleton } from "./Skeleton";
import { draftOwner, dropDraft, HeldSendBar, heldWords, keepDraft, takeDraft, useHeldSend } from "./heldSend";
import { pageText, useMerchant } from "./FromDukkan";
import type { MerchantPage } from "./dukkanPages";
import { replyWithin, usePublicSettings } from "./platformPublic";
import { leaveUnasked } from "./serverSync";
import { DRAFTS_MAX, loadDrafts, newDraftId, putDraft, removeDraft, type TicketDraft } from "./ticketDrafts";
import { useTicketStream } from "./ticketStream";

/* Support tickets. Signed in (and not in the tour), tickets go to Dukkan (app/api/tickets): the list comes from the
   server, a ticket opens as a conversation with Dukkan's replies, and the merchant answers there. In the tour or signed
   out, tickets stay in this browser as before. */

const KEY = "seen-tickets";
/** The bell asks Support to open a ticket when the page is already open (detail: the ticket number) */
export const OPEN_TICKET_EVENT = "dukkan-open-ticket";
const card = "rounded-2xl bg-card p-5 shadow-sm ring-1 ring-fg/10";
const field =
  "w-full rounded-xl border border-fg/15 bg-card px-4 text-sm outline-none transition placeholder:text-muted/70 focus:border-primary focus:ring-2 focus:ring-primary/25";
const kindBadge = (kind: "bug" | "idea") =>
  `rounded-full px-2 py-0.5 text-[11px] font-bold ${kind === "bug" ? "bg-rose-500/10 text-rose-700 dark:text-rose-400" : "bg-amber-500/15 text-amber-800 dark:text-amber-400"}`;
const statusTone: Record<MerchantStatus, string> = {
  open: "bg-primary/15 text-deep dark:text-primary",
  reply: "bg-amber-500/15 text-amber-800 dark:text-amber-300",
  solved: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  closed: "bg-fg/10 text-muted",
};

function loadTickets(): Ticket[] {
  try {
    const raw = sessionStorage.getItem(KEY);
    /* anything can be written into this browser storage: only well-formed tickets are kept */
    return raw ? cleanTickets(JSON.parse(raw)) : [];
  } catch {
    return [];
  }
}

/* The help articles block: Dukkan's published pages for merchants (the From Dukkan pages, /from-dukkan) */
const helpWords = {
  en: { title: "Help articles", search: "Search help articles", searchPh: "Search by title", none: "No article matches this search." },
  ar: { title: "مقالات المساعدة", search: "ابحث في مقالات المساعدة", searchPh: "ابحث بالعنوان", none: "لا توجد مقالة تطابق هذا البحث." },
};

const clockIcon = <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>;
const searchIcon = <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>;

const xIcon = <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg>;
const picIcon = <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="3" y="3" width="18" height="18" rx="3" /><circle cx="9" cy="9" r="2" /><path d="m21 15-5-5L5 21" /></svg>;

/* A new ticket is held for a moment before it goes to Dukkan, with an Undo (like an email's "undo send", heldSend.tsx):
   the form closes at once, a bar says it is being sent, and Undo opens the form again with everything still in it. */
/* a ticket on its way: kept for this browser session BEFORE it is sent (heldSend.tsx keepDraft), and crossed out only
   once the server says it has it. A page that is closed or reloaded while it is on its way may never hear the answer, so
   the next time the Support page is opened the form opens with it, unless the list shows it arrived after all.
   Each account's draft has its own key ("seen-ticket-draft:<email>") and names the account that wrote it ("" signed out
   or in the tour): it is only ever brought back for that account (heldSend.tsx draftOwner). */
const DRAFT_KEY = "seen-ticket-draft";
/* tickets of this page still on their way (kept across the app's own page changes): while one is, its kept draft is not
   brought back, it may still arrive */
let onTheirWay = 0;
/* autoId, savedId: the drafts (ticketDrafts.ts) the ticket was written in, deleted once it has arrived */
type HeldDraft = { owner: string; subject: string; category: number; message: string; pictures: string[]; autoId?: string; savedId?: string };

const keepHeld = (d: HeldDraft) => void keepDraft(DRAFT_KEY, d, d.owner);
const dropHeld = (owner: string) => dropDraft(DRAFT_KEY, owner);

/** This account's ticket kept on its way (keepHeld), taken out (its key is removed), or null */
function takeHeld(owner: string): HeldDraft | null {
  const d = takeDraft(DRAFT_KEY, owner);
  /* never another account's words (takeDraft checks the owner), nor a broken draft */
  if (!d || typeof d.subject !== "string" || typeof d.message !== "string") return null;
  return {
    owner,
    subject: d.subject.slice(0, ACCOUNT_LIMITS.subject),
    message: d.message.slice(0, ACCOUNT_LIMITS.message),
    category: typeof d.category === "number" && Number.isInteger(d.category) && d.category >= 0 ? d.category : 0,
    pictures: Array.isArray(d.pictures) ? d.pictures.filter((p): p is string => typeof p === "string" && p.startsWith("data:image/")).slice(0, TICKET_PICTURES) : [],
    autoId: typeof d.autoId === "string" ? d.autoId : undefined,
    savedId: typeof d.savedId === "string" ? d.savedId : undefined,
  };
}

/* The kept ticket reached Dukkan after all: the list has a ticket with its subject and first words */
const arrived = (d: HeldDraft, list: ServerTicket[]) => {
  const subject = cleanLine(d.subject, ACCOUNT_LIMITS.subject);
  const words = cleanLines(d.message, ACCOUNT_LIMITS.message).slice(0, 140).trim();
  return list.some((t) => t.subject === subject && t.preview.trim().startsWith(words));
};
/* Drafts (components/ticketDrafts.ts), and what is asked when the form is left with words not sent */
const draftWords = {
  en: {
    title: "Drafts",
    note: "Drafts stay in this browser only, until you send or delete them.",
    noSubject: "No subject",
    unsaved: "Unsaved draft",
    noPictures: "Saved without its pictures",
    noPicturesHint: "This draft was saved without its pictures: they did not fit in this browser's storage. Add them again if you need them.",
    continue: "Continue",
    delete: "Delete",
    save: "Save as draft",
    saved: "Draft saved.",
    savedNoPictures: "Draft saved without its pictures: they did not fit in this browser's storage.",
    full: `You have ${DRAFTS_MAX} drafts. Delete one to save another.`,
    failed: "The draft could not be saved in this browser.",
    leaveAsk: "Leave this ticket?",
    leaveBody: "You wrote something that is not sent yet. Save it as a draft to finish it later.",
    discard: "Discard",
    keep: "Keep writing",
    deleteAsk: "Delete this draft?",
    deleteBody: "It can't be brought back.",
    deleteYes: "Delete draft",
    deleteKeep: "Keep it",
  },
  ar: {
    title: "مسودات",
    note: "تبقى المسودات في هذا المتصفح فقط، حتى ترسلها أو تحذفها.",
    noSubject: "بلا موضوع",
    unsaved: "مسودة غير محفوظة",
    noPictures: "حُفظت دون صورها",
    noPicturesHint: "حُفظت هذه المسودة دون صورها: لم تتّسع لها مساحة التخزين في هذا المتصفح. أضفها مرة أخرى إن احتجت إليها.",
    continue: "متابعة",
    delete: "حذف",
    save: "حفظ كمسودة",
    saved: "حُفظت المسودة.",
    savedNoPictures: "حُفظت المسودة دون صورها: لم تتّسع لها مساحة التخزين في هذا المتصفح.",
    full: `لديك ${DRAFTS_MAX} مسودات. احذف واحدة لتحفظ غيرها.`,
    failed: "تعذّر حفظ المسودة في هذا المتصفح.",
    leaveAsk: "مغادرة هذه التذكرة؟",
    leaveBody: "كتبتَ شيئاً لم يُرسل بعد. احفظه كمسودة لتكمله لاحقاً.",
    discard: "تجاهل",
    keep: "متابعة الكتابة",
    deleteAsk: "حذف هذه المسودة؟",
    deleteBody: "لا يمكن استعادتها بعد حذفها.",
    deleteYes: "حذف المسودة",
    deleteKeep: "إبقاؤها",
  },
};
/* the form's words as one value, to tell whether they changed since the draft was opened */
type FormWords = { subject: string; category: number; message: string; pictures: string[] };
const snap = (f: FormWords) => JSON.stringify([f.subject, f.category, f.message, f.pictures]);
const EMPTY_FORM = snap({ subject: "", category: 0, message: "", pictures: [] });
/* how long typing pauses before the words are kept by themselves (an auto draft) */
const AUTOSAVE_MS = 800;

/* said in the form when it opens with a ticket kept on its way (see DRAFT_KEY) */
const maybeSentWords = {
  en: "This ticket may not have been sent when you left the page. Check that it is not in your tickets, then send it again.",
  ar: "ربما لم تُرسل هذه التذكرة عند مغادرتك الصفحة. تأكّد أنها ليست ضمن تذاكرك، ثم أرسلها مرة أخرى.",
};

/* A ticket's pictures from the files picked: each checked from its bytes, shrunk and drawn again (designer/image.ts).
   Signed in, only what the server takes (PNG, JPG or WebP: a moving GIF stays a GIF, which can't be sent), so nothing
   is dropped later without a word. Gives the pictures and, when some were refused, why (the first reason, with the real
   kinds and limits). */
async function readTicketPictures(files: File[], server: boolean, lang: Lang): Promise<{ urls: string[]; problem: string }> {
  const rule = server ? { ...imageRules.photo, kinds: ["png", "jpeg", "webp"] as FileKind[] } : imageRules.photo;
  const picked = await Promise.all(files.map((f) => pickPicture(f, rule, 1200, "image/jpeg", 0.78)));
  const urls: string[] = [];
  let problem = "";
  for (const p of picked) {
    if ("url" in p && (!server || sendable([p.url]).length)) urls.push(p.url);
    else if (!problem) problem = uploadProblemFor("problem" in p ? p.problem : "type", rule, lang);
  }
  return { urls, problem };
}

export function Support() {
  const { lang } = usePrefs();
  const s = content[lang].support;
  const sv = s.server;
  const locale = dateLocale(lang);

  /* null until the page knows whether a merchant is signed in (the first render matches the server's) */
  const [server, setServer] = useState<boolean | null>(null);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [remote, setRemote] = useState<ServerTicket[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [ready, setReady] = useState(false);
  const [creating, setCreating] = useState(false);
  const [subject, setSubject] = useState("");
  const [category, setCategory] = useState(0);
  const [message, setMessage] = useState("");
  const [pictures, setPictures] = useState<string[]>([]);
  const [pictureNote, setPictureNote] = useState("");
  /* pictures still being read: Send waits for them, so a ticket never goes without them (nor do they turn up in the next
     one). pictureRound: which form they were picked in; a form started again meanwhile drops them */
  const [reading, setReading] = useState(0);
  const pictureRound = useRef(0);
  const [errors, setErrors] = useState<{ subject?: string; message?: string }>({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  /* bugs, ideas or every ticket (the filter shows once a ticket is one or the other) */
  const [show, setShow] = useState<"all" | "bug" | "idea">("all");
  /* the ticket open as a conversation (signed in only) */
  const [openNo, setOpenNo] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const subjectRef = useRef<HTMLInputElement>(null);
  /* a new ticket held before it is sent (heldSend.tsx: leaving the page sends it at once, closing the tab asks first),
     and the send as the newest render made it */
  const deliverRef = useRef<() => Promise<void> | void>(() => {});
  /* alive: false once the page was left during the hold (it was sent then); leaving: the tab was closed or reloaded
     during it (sent to outlive the page, its draft kept until the server confirms, see deliver). Once Send is pressed
     the form is closed, so no draft question is asked any more (see dirty) */
  const held = useHeldSend(() => deliverRef.current());
  const holding = held.holding;
  const alive = held.alive;
  const leaving = held.leaving;
  /* Drafts: this account's list, the drafts the open form writes to (autoId: kept by itself while typing; savedId: the
     saved draft being continued), the words the form opened with (a change from them is something to save), what
     leaving the form waits for while "Save as draft / Discard / Keep writing" is asked, and the draft to delete. */
  const dw = draftWords[lang];
  const [drafts, setDrafts] = useState<TicketDraft[]>([]);
  const autoId = useRef<string | null>(null);
  const savedId = useRef<string | null>(null);
  const baseline = useRef(EMPTY_FORM);
  const [leaveAsk, setLeaveAsk] = useState<{ then: () => void } | null>(null);
  const [deleteAsk, setDeleteAsk] = useState<TicketDraft | null>(null);
  const [draftNote, setDraftNote] = useState("");
  const [draftError, setDraftError] = useState("");
  /* a link clicked again on purpose after the question was answered: let through */
  const passing = useRef(false);
  /* a ticket kept on its way when the page was left (DRAFT_KEY): once the list is in, it is crossed out when it arrived
     after all, else the form opens with it and says so (the list could not load: it opens, as it may not have) */
  const heldChecked = useRef(false);
  useEffect(() => {
    if (heldChecked.current || server === null || (server && remote === null && !loadError) || onTheirWay > 0) return;
    heldChecked.current = true;
    const owner = draftOwner();
    const d = takeHeld(owner);
    if (!d) return;
    if (server && remote && arrived(d, remote)) {
      removeDraft(d.autoId);
      removeDraft(d.savedId);
      setDrafts(loadDrafts());
      return;
    }
    /* the form goes on writing to the drafts it was written in */
    autoId.current = d.autoId ?? null;
    savedId.current = d.savedId ?? null;
    const saved = d.savedId ? loadDrafts().find((x) => x.id === d.savedId) : undefined;
    baseline.current = saved ? snap(saved) : EMPTY_FORM;
    setSubject(d.subject);
    setMessage(d.message);
    if (d.category < content[lang].support.categories.length) setCategory(d.category);
    setPictures(d.pictures);
    setFormError(maybeSentWords[lang]);
    setCreating(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [server, remote, loadError]);
  /* how soon Dukkan usually answers: set in Diwan (platform setting support_reply_hours) */
  const replyHours = usePublicSettings().support_reply_hours;

  usePageTitle(`${brandName(lang)} | ${s.title}`);

  const reload = useCallback(async () => {
    const r = await fetchTickets();
    if (r.ok) {
      setRemote(r.data.tickets);
      setLoadError(false);
    } else setLoadError(true);
  }, []);

  useEffect(() => {
    const on = serverMode();
    setServer(on);
    if (on) {
      void reload();
      /* the bell (or a link) can name a ticket to open: /support?ticket=1001 */
      const n = Number(new URLSearchParams(window.location.search).get("ticket"));
      if (Number.isInteger(n) && n > 0) setOpenNo(n);
    } else setTickets(loadTickets());
    setDrafts(loadDrafts());
    setReady(true);
  }, [reload]);

  useEffect(() => {
    if (!server) return;
    const onOpen = (e: Event) => {
      const n = Number((e as CustomEvent).detail);
      if (Number.isInteger(n) && n > 0) setOpenNo(n);
    };
    window.addEventListener(OPEN_TICKET_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_TICKET_EVENT, onOpen);
  }, [server]);

  /* Signed out or in the tour, tickets are kept for this browser session only. */
  useEffect(() => {
    if (!ready || server) return;
    try {
      sessionStorage.setItem(KEY, JSON.stringify(tickets));
    } catch {
      /* storage unavailable */
    }
  }, [tickets, ready, server]);

  useEffect(() => {
    if (!creating) return;
    subjectRef.current?.focus();
    /* Escape closes the question first, then the form (asking first when something is written, see closeForm) */
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (leaveAskRef.current) setLeaveAsk(null);
      else closeFormRef.current();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [creating]);

  /* Each picture is checked and shrunk (components/designer/image.ts) before it is kept; never more than 5 */
  const addPictures = async (files: FileList | null) => {
    if (!files) return;
    const list = Array.from(files);
    const take = list.slice(0, Math.max(0, TICKET_PICTURES - pictures.length - reading));
    setPictureNote(list.length > take.length ? s.picturesFull : "");
    if (!take.length) return;
    const round = pictureRound.current;
    setReading((n) => n + take.length);
    const read = await readTicketPictures(take, !!server, lang);
    if (pictureRound.current !== round) return;
    setReading((n) => Math.max(0, n - take.length));
    /* a refused file is said, never dropped without a word */
    if (read.problem) setPictureNote(read.problem);
    setPictures((p) => [...p, ...read.urls].slice(0, TICKET_PICTURES));
  };

  /* ---------------- drafts ---------------- */

  const words: FormWords = { subject, category, message, pictures };
  const now = useMemo(() => snap({ subject, category, message, pictures }), [subject, category, message, pictures]);
  const hasWords = !!(subject.trim() || message.trim() || pictures.length);
  /* the open form has words that are not kept anywhere yet: leaving it asks, and they are kept by themselves meanwhile */
  const dirty = creating && hasWords && now !== baseline.current;

  /** Starts a new, empty ticket (the last form's words were saved or discarded when it was left) */
  const resetForm = () => {
    setSubject("");
    setMessage("");
    setPictures([]);
    setPictureNote("");
    pictureRound.current++;
    setReading(0);
    setCategory(0);
    setErrors({});
    setFormError("");
    setDraftError("");
    autoId.current = null;
    savedId.current = null;
    baseline.current = EMPTY_FORM;
    /* at once, not at the next render: a link followed right after "Save as draft" or "Discard" must not keep the old
       words again as the page goes (saveAuto) */
    dirtyRef.current = false;
  };
  const openNew = () => {
    resetForm();
    setDraftNote("");
    setCreating(true);
  };

  /** Keeps the words by themselves (an auto draft, "Unsaved draft"): while typing, and when the page is being left */
  const saveAuto = () => {
    if (!dirtyRef.current) return;
    const id = autoId.current ?? newDraftId();
    const r = putDraft({ id, ...words, at: Date.now(), auto: true, of: savedId.current ?? undefined });
    if (r === "ok" || r === "no-pictures") autoId.current = id;
    if (alive.current) setDrafts(loadDrafts());
  };

  /** "Save as draft": kept as a saved draft (in place of the one being continued), and the form closes. False when it
      could not be kept (the form stays open and says why). */
  const saveAsDraft = (): boolean => {
    const id = savedId.current ?? newDraftId();
    const r = putDraft({ id, ...words, at: Date.now(), auto: false });
    if (r === "full" || r === "error") {
      setDraftError(r === "full" ? dw.full : dw.failed);
      return false;
    }
    if (autoId.current && autoId.current !== id) removeDraft(autoId.current);
    resetForm();
    setCreating(false);
    setDraftNote(r === "no-pictures" ? dw.savedNoPictures : dw.saved);
    setDrafts(loadDrafts());
    return true;
  };

  /** "Discard": the words kept by themselves go too (a saved draft being continued stays as it was saved) */
  const discard = () => {
    removeDraft(autoId.current);
    resetForm();
    setCreating(false);
    setDrafts(loadDrafts());
  };

  /** Cancel, Escape or a click outside the form: asks first when something written would be lost */
  const closeForm = () => {
    if (dirty) setLeaveAsk({ then: () => {} });
    else setCreating(false);
  };

  /** Opens a draft in the form. A saved one: the changes go to a new auto draft that points at it, so it stays as saved
      until he saves again. An auto one: it goes on being written. */
  const continueDraft = (d: TicketDraft) => {
    const saved = d.auto ? loadDrafts().find((x) => x.id === d.of && !x.auto) : d;
    resetForm();
    setDraftNote("");
    savedId.current = saved?.id ?? null;
    autoId.current = d.auto ? d.id : null;
    const f = { subject: d.subject, category: d.category < s.categories.length ? d.category : 0, message: d.message, pictures: d.pictures };
    baseline.current = saved ? snap({ ...saved, category: saved.category < s.categories.length ? saved.category : 0 }) : EMPTY_FORM;
    setSubject(f.subject);
    setMessage(f.message);
    setCategory(f.category);
    setPictures(f.pictures);
    if (d.noPictures) setPictureNote(dw.noPicturesHint);
    setCreating(true);
  };

  const deleteDraft = (d: TicketDraft) => {
    removeDraft(d.id);
    setDeleteAsk(null);
    setDrafts(loadDrafts());
  };

  /* the newest of these for the listeners below, which are added once */
  const saveAutoRef = useRef(saveAuto);
  saveAutoRef.current = saveAuto;
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  const closeFormRef = useRef(closeForm);
  closeFormRef.current = closeForm;
  const leaveAskRef = useRef(leaveAsk);
  leaveAskRef.current = leaveAsk;

  /* Kept by itself a moment after typing stops, so a closed tab or a crash never loses his words. Back to the words the
     form opened with: nothing new to keep, the auto draft goes. */
  useEffect(() => {
    if (!creating) return;
    if (!dirty) {
      if (autoId.current) {
        removeDraft(autoId.current);
        autoId.current = null;
        setDrafts(loadDrafts());
      }
      return;
    }
    const t = setTimeout(() => saveAutoRef.current(), AUTOSAVE_MS);
    return () => clearTimeout(t);
  }, [creating, dirty, now]);

  /* Leaving with words not kept yet. A link of the app (a menu item, the bell, "Log out"): the page asks "Save as draft /
     Discard / Keep writing" first, then follows it. The tab closing or reloading: the words are kept at once, and the
     browser asks too (a page can't show its own question then). The app moving to another page any other way (the
     browser's Back button): kept as it goes (below). */
  useEffect(() => {
    if (!dirty) return;
    const onClick = (e: MouseEvent) => {
      if (passing.current || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]");
      if (!(a instanceof HTMLAnchorElement)) return;
      /* a new tab, a download or another site: this page stays (another site in this tab: the browser asks, below) */
      if ((a.target && a.target !== "_self") || a.hasAttribute("download") || new URL(a.href, window.location.href).origin !== window.location.origin) return;
      e.preventDefault();
      e.stopPropagation();
      setLeaveAsk({
        then: () => {
          passing.current = true;
          try {
            a.click();
          } finally {
            passing.current = false;
          }
        },
      });
    };
    const onUnload = (e: BeforeUnloadEvent) => {
      saveAutoRef.current();
      /* signed out by another tab, or the page reloading itself on purpose: nothing to ask (the words are kept) */
      if (leaveUnasked()) return;
      e.preventDefault();
      e.returnValue = "";
    };
    const onHide = () => saveAutoRef.current();
    document.addEventListener("click", onClick, true);
    window.addEventListener("beforeunload", onUnload);
    window.addEventListener("pagehide", onHide);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("beforeunload", onUnload);
      window.removeEventListener("pagehide", onHide);
    };
  }, [dirty]);
  /* the page goes away inside the app with words not kept yet: kept now */
  useEffect(
    () => () => {
      if (dirtyRef.current) saveAutoRef.current();
    },
    [],
  );

  const keepRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (leaveAsk || deleteAsk) keepRef.current?.focus();
  }, [leaveAsk, deleteAsk]);
  useEffect(() => {
    if (!deleteAsk) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setDeleteAsk(null);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [deleteAsk]);

  const failText = (r: Sent<unknown>) =>
    r.ok ? "" : r.why === "too-many" ? sv.tooMany : r.why === "pictures-full" ? sv.picturesRoom : r.field === "pictures" ? sv.picturesBad : sv.sendFailed;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    if (visibleLength(subject) < TICKET_MIN.subject) next.subject = s.errSubject;
    if (visibleLength(message) < TICKET_MIN.message) next.message = s.errMessage;
    setErrors(next);
    setFormError("");
    if (Object.keys(next).length) return;
    if (busy || holding) return;
    /* pictures still being read would be left out: it waits for them */
    if (reading > 0) return setFormError(s.picturesLoading);
    /* held for a moment before it is sent (deliver below); the form's words stay as they are until then. From here it
       is a ticket on its way, not a draft: nothing is asked when leaving (its own path keeps it, see DRAFT_KEY) */
    setDraftError("");
    setDraftNote("");
    setCreating(false);
    held.hold();
  };

  /** Undo, while the ticket is held: nothing was sent, and the form opens again as he left it */
  const undoSend = () => {
    /* too late: the time is over and it is being sent */
    if (!held.undo()) return;
    setCreating(true);
  };

  /** Sends the held ticket (the time to undo is over, or the page is being left) */
  const deliver = async () => {
    let id: string;
    /* the drafts it was written in: deleted once it is sent */
    const fromDrafts = { autoId: autoId.current ?? undefined, savedId: savedId.current ?? undefined };
    if (server) {
      /* the account it is sent as, taken now: the browser may be signed out (or into another account) by the time the
         answer comes */
      const owner = draftOwner();
      /* kept before it goes, and crossed out only when the server says it has it: a page closed or reloaded meanwhile
         may never hear the answer (see DRAFT_KEY) */
      keepHeld({ owner, subject, category, message, pictures, ...fromDrafts });
      setBusy(true);
      onTheirWay++;
      const r = await createTicket(
        { subject: cleanLine(subject, ACCOUNT_LIMITS.subject), category, message: cleanLines(message, ACCOUNT_LIMITS.message), pictures, kind: "support" },
        { leaving: leaving.current },
      );
      onTheirWay--;
      setBusy(false);
      if (r.ok) dropHeld(owner);
      else {
        /* not sent, and he has left the page meanwhile (or it is closing): his words stay kept, and the form opens with
           them next time */
        if (!alive.current || leaving.current) return;
        /* not sent: the form comes back with his words and says why (nothing left to bring back later) */
        dropHeld(owner);
        setCreating(true);
        return setFormError(failText(r));
      }
      id = `#${r.data.number}`;
      /* the new ticket is in the list at once (so nobody sends it twice while the list is fetched again), then the
         server's copy replaces it */
      const now = Date.now();
      const sent: ServerTicket = { number: r.data.number, kind: "support", category, subject: cleanLine(subject, ACCOUNT_LIMITS.subject), status: "open", created: now, updated: now, preview: cleanLines(message, ACCOUNT_LIMITS.message).slice(0, 140), pictures: [], unread: false };
      setRemote((list) => [sent, ...(list ?? []).filter((t) => t.number !== sent.number)]);
      void reload();
    } else {
      /* the next number after the highest one, so a number is never used twice */
      id = `#${tickets.reduce((m, t) => Math.max(m, Number(t.id.slice(1))), 1000) + 1}`;
      const list = [{ id, subject: cleanLine(subject, ACCOUNT_LIMITS.subject), category, message: cleanLines(message, ACCOUNT_LIMITS.message), status: 0 as const, created: Date.now(), pictures }, ...tickets];
      setTickets(list);
      /* written here too: when the page was left during the hold, the effect that keeps the list no longer runs */
      try {
        sessionStorage.setItem(KEY, JSON.stringify(list));
      } catch {
        /* storage unavailable */
      }
    }
    pushNotification("ticketCreated", { id });
    /* sent: it is no longer a draft */
    removeDraft(fromDrafts.autoId);
    removeDraft(fromDrafts.savedId);
    if (!alive.current) return;
    setDrafts(loadDrafts());
    setSubject("");
    setMessage("");
    setPictures([]);
    setPictureNote("");
    pictureRound.current++;
    setReading(0);
    setCategory(0);
    autoId.current = null;
    savedId.current = null;
    baseline.current = EMPTY_FORM;
    setCreating(false);
  };

  deliverRef.current = deliver;

  const toggle = (id: string) => setTickets((list) => list.map((t) => (t.id === id ? { ...t, status: t.status === 0 ? 1 : 0 } : t)));

  /* a close or reopen that was not saved: a message under that row's buttons; the status shown stays the server's */
  const [rowError, setRowError] = useState<{ number: number; text: string } | null>(null);
  const toggleRemote = async (t: ServerTicket) => {
    setRowError(null);
    const r = await setTicketOpen(t.number, t.status === "closed");
    if (r.ok) setRemote((list) => list?.map((x) => (x.number === t.number ? { ...x, status: r.data.status, updated: Date.now() } : x)) ?? list);
    else setRowError({ number: t.number, text: r.why === "too-many" ? sv.tooMany : sv.saveFailed });
  };

  const kindOfRemote = (t: ServerTicket) => (t.kind === "support" ? undefined : t.kind);
  const count = server ? (remote ?? []).length : tickets.length;
  const kinded = server ? (remote ?? []).some((t) => kindOfRemote(t)) : tickets.some((t) => ticketKind(t));
  const shown = show === "all" || !kinded ? tickets : tickets.filter((t) => ticketKind(t) === show);
  const shownRemote = show === "all" || !kinded ? remote ?? [] : (remote ?? []).filter((t) => kindOfRemote(t) === show);
  const shownCount = server ? shownRemote.length : shown.length;
  const when = (ts: number) => new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(ts));

  const th = "px-4 py-3 text-start text-xs font-bold text-muted";
  const td = "px-4 py-4 text-sm";

  return (
    <div className="dash min-h-screen bg-page">
      <DashboardBar
        active="support"
        subtabs={[s.title]}
        activeSub={0}
      />

      <main data-lang-fade className="mx-auto max-w-[1720px] space-y-6 px-5 py-8 md:px-10">
        <section className={card}>
          <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-lg font-extrabold">{s.title}</h1><button type="button" disabled={holding || busy} onClick={openNew} className="shrink-0 rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-onink transition hover:bg-deep disabled:opacity-50"> + {s.newTicket} </button></div>
          <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-soft px-3 py-1 text-xs font-semibold text-fg">{clockIcon}{replyWithin(replyHours, lang)}</p>
          {server !== null && <p className="mt-2 text-xs text-muted">{server ? sv.note : s.note}</p>}

          <HelpArticles />

          {draftNote && <p role="status" className="mt-4 rounded-xl bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700 dark:text-emerald-300">{draftNote}</p>}
          {!!drafts.length && (
            <section aria-labelledby="ticket-drafts" className="mt-5 border-t border-fg/10 pt-5">
              <h2 id="ticket-drafts" className="flex items-center gap-2 text-base font-bold">
                {dw.title}
                <span dir="ltr" className="rounded-full bg-soft px-2 py-0.5 text-[11px] font-semibold tabular-nums text-muted">{drafts.length}/{DRAFTS_MAX}</span>
              </h2>
              <p className="mt-1 text-xs text-muted">{dw.note}</p>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {drafts.map((d) => (
                  <li key={d.id} className="flex min-w-0 flex-col rounded-xl bg-soft/50 px-4 py-3 ring-1 ring-fg/10">
                    <p className="flex flex-wrap items-center gap-2">
                      <span dir="auto" className={`min-w-0 break-words text-sm font-semibold ${d.subject.trim() ? "" : "text-muted"}`}>{d.subject.trim() || dw.noSubject}</span>
                      {d.auto && <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-800 dark:text-amber-400">{dw.unsaved}</span>}
                    </p>
                    {d.message.trim() && <p dir="auto" className="mt-0.5 line-clamp-2 break-words text-xs text-muted">{d.message}</p>}
                    <p className="mt-1 text-[11px] text-muted">
                      {when(d.at)}
                      {!!d.pictures.length && ` · ${d.pictures.length} ${s.picturesCount}`}
                      {d.noPictures && ` · ${dw.noPictures}`}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button type="button" disabled={holding || busy} onClick={() => continueDraft(d)} className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-deep disabled:opacity-50">{dw.continue}</button>
                      <button type="button" onClick={() => setDeleteAsk(d)} className="rounded-lg border border-rose-500/50 px-3 py-1.5 text-xs font-semibold text-rose-600 transition hover:bg-rose-500/10">{dw.delete}</button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {kinded && (
            <div role="radiogroup" aria-label={s.filterLabel} className="mt-4 flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-muted">{s.filterLabel}</span>
              {(["all", "bug", "idea"] as const).map((k) => (
                <button key={k} type="button" role="radio" aria-checked={show === k} onClick={() => setShow(k)} className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${show === k ? "bg-ink text-onink" : "bg-soft text-fg hover:bg-fg/10"}`}>
                  {/* the gap keeps the count apart from the word in both directions (a margin on the dir="ltr" count
                      lands on its far side in Arabic: "الكل7") */}
                  {s.filters[k]}
                  <span dir="ltr" className="tabular-nums opacity-70">
                    {k === "all" ? count : server ? (remote ?? []).filter((t) => kindOfRemote(t) === k).length : tickets.filter((t) => ticketKind(t) === k).length}
                  </span>
                </button>
              ))}
            </div>
          )}

          <div className="mt-5 overflow-x-auto rounded-xl border border-fg/10">
            <table className="w-full min-w-[40rem] border-collapse">
              <thead className="bg-soft/70">
                <tr>{(server ? sv.cols : s.cols).map((c) => <th key={c} className={th}>{c}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-fg/10">
                {server
                  ? shownRemote.map((t) => {
                      const kind = kindOfRemote(t);
                      return (
                        <tr key={t.number} onClick={() => setOpenNo(t.number)} className="cursor-pointer transition-colors hover:bg-soft/40">
                          <td className={td}>
                            <p className="flex flex-wrap items-center gap-2 font-semibold">
                              {t.subject}
                              {kind && <span className={kindBadge(kind)}>{s.kinds[kind]}</span>}
                              {t.unread && <span className="rounded-full bg-primary px-2 py-0.5 text-[11px] font-bold text-white">{sv.newReply}</span>}
                            </p>
                            <p className="mt-0.5 line-clamp-1 text-xs text-muted"><span dir="ltr">#{t.number}</span> · {t.preview}</p>
                            {!!t.pictures.length && (
                              <div className="mt-2 flex gap-1.5" aria-label={`${t.pictures.length} ${s.picturesCount}`}>
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                {t.pictures.map((p) => <img key={p} src={pictureUrl(t.number, p)} alt="" loading="lazy" className="h-9 w-9 rounded-md object-cover ring-1 ring-fg/10" />)}
                              </div>
                            )}
                          </td>
                          <td className={`${td} text-muted`}>{s.categories[t.category] ?? ""}</td>
                          <td className={td}>
                            <span className={`inline-flex items-center gap-2 whitespace-nowrap rounded-full px-3 py-1 text-xs font-bold ${statusTone[t.status]}`}>
                              <span className="h-2 w-2 rounded-full bg-current opacity-70" />
                              {sv.statuses[t.status]}
                            </span>
                          </td>
                          <td className={`${td} text-muted`}>{when(t.updated)}</td>
                          <td className={td} onClick={(e) => e.stopPropagation()}>
                            <div className="flex flex-wrap gap-2">
                              <button type="button" onClick={() => setOpenNo(t.number)} className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-deep">{sv.view}</button>
                              <button type="button" onClick={() => void toggleRemote(t)} className="rounded-lg border border-primary/50 px-3 py-1.5 text-xs font-semibold text-primary transition hover:bg-primary hover:text-white">
                                {t.status === "closed" ? s.reopen : s.close}
                              </button>
                            </div>
                            {rowError?.number === t.number && <p role="alert" className="mt-1.5 text-xs text-rose-600">{rowError.text}</p>}
                          </td>
                        </tr>
                      );
                    })
                  : shown.map((t) => {
                      const kind = ticketKind(t);
                      return (
                        <tr key={t.id} className="transition-colors hover:bg-soft/40">
                          <td className={td}>
                            <p className="flex flex-wrap items-center gap-2 font-semibold">
                              {t.subject}
                              {kind && <span className={kindBadge(kind)}>{s.kinds[kind]}</span>}
                            </p>
                            <p className="mt-0.5 line-clamp-1 text-xs text-muted"><span dir="ltr">{t.id}</span> · {t.message}</p>
                            {!!t.pictures?.length && (
                              <div className="mt-2 flex gap-1.5" aria-label={`${t.pictures.length} ${s.picturesCount}`}>
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                {t.pictures.map((p, i) => <img key={i} src={p} alt="" className="h-9 w-9 rounded-md object-cover ring-1 ring-fg/10" />)}
                              </div>
                            )}
                          </td>
                          <td className={`${td} text-muted`}>{s.categories[t.category]}</td>
                          <td className={td}>
                            <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-bold ${t.status === 0 ? "bg-primary/15 text-deep dark:text-primary" : "bg-fg/10 text-muted"}`}>
                              <span className="h-2 w-2 rounded-full bg-current opacity-70" />
                              {s.statuses[t.status]}
                            </span>
                          </td>
                          <td className={`${td} text-muted`}>{when(t.created)}</td>
                          <td className={td}>
                            <button type="button" onClick={() => toggle(t.id)} className="rounded-lg border border-primary/50 px-3 py-1.5 text-xs font-semibold text-primary transition hover:bg-primary hover:text-white">
                              {t.status === 0 ? s.close : s.reopen}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
              </tbody>
            </table>
            {server && remote === null && !loadError && (
              <div className="space-y-3 px-4 py-5" aria-busy="true" aria-label={sv.loading}>{[0, 1, 2].map((i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
            )}
            {server && loadError && (
              <p role="alert" className="px-4 py-10 text-center text-sm text-rose-600">
                {sv.loadFailed}{" "}
                <button type="button" onClick={() => void reload()} className="font-semibold underline">{sv.retry}</button>
              </p>
            )}
            {count > 0 && shownCount === 0 && <p className="px-4 py-10 text-center text-sm text-muted">{s.noneOfKind}</p>}
            {ready && count === 0 && (!server || remote !== null) && (
              <div className="px-4 py-14 text-center">
                <p className="font-bold">{s.empty}</p>
                <p className="mx-auto mt-1 max-w-sm text-sm text-muted">{s.emptyHint}</p>
                <button type="button" disabled={holding || busy} onClick={openNew} className="mt-5 rounded-xl border border-primary/60 px-5 py-2.5 text-sm font-semibold text-primary transition hover:bg-primary hover:text-white disabled:opacity-50">
                  {s.newTicket}
                </button>
              </div>
            )}
          </div>
        </section>
      </main>

      {holding && <HeldSendBar text={heldWords[lang].ticket} undo={heldWords[lang].undo} onUndo={undoSend} />}
      {creating && (
        <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/60 p-4" onMouseDown={(e) => e.target === e.currentTarget && closeForm()}>
          <form onSubmit={submit} noValidate role="dialog" aria-modal="true" aria-label={s.newTicket} className="dash my-8 w-full max-w-lg rounded-3xl bg-card p-6 text-fg shadow-2xl ring-1 ring-fg/10">
            <h2 className="text-lg font-bold">{s.newTicket}</h2>
            {hasErrors(errors) && <div className="mt-2"><RequiredNote text={requiredNote[lang]} show /></div>}
            <div className="mt-5 space-y-5">
              <div>
                <label htmlFor="t-subject" className="mb-2 block text-sm font-semibold">{s.subject}<RequiredMark /></label>
                <input id="t-subject" ref={subjectRef} value={subject} onChange={(e) => setSubject(e.target.value)} placeholder={s.subjectPh} dir="auto" maxLength={80} aria-required aria-invalid={!!errors.subject} className={`${field} h-11`} />
                {errors.subject && <p className="mt-1.5 text-xs text-rose-600">{errors.subject}</p>}
              </div>
              <div>
                <label htmlFor="t-category" className="mb-2 block text-sm font-semibold">{s.category}</label>
                <select id="t-category" value={category} onChange={(e) => setCategory(Number(e.target.value))} className={`${field} h-11`}>
                  {s.categories.map((c, i) => <option key={c} value={i}>{c}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="t-message" className="mb-2 block text-sm font-semibold">{s.message}<RequiredMark /></label>
                <textarea id="t-message" value={message} onChange={(e) => setMessage(e.target.value)} placeholder={s.messagePh} dir="auto" rows={5} maxLength={1000} aria-required aria-invalid={!!errors.message} className={`${field} resize-none py-3`} />
                {errors.message && <p className="mt-1.5 text-xs text-rose-600">{errors.message}</p>}
              </div>
              <div>
                <p className="mb-1 flex items-center gap-2 text-sm font-semibold">
                  {s.pictures}
                  <span className="rounded-full bg-soft px-2 py-0.5 text-[11px] font-semibold text-muted">{s.optional}</span>
                  <span dir="ltr" className="ms-auto text-xs font-normal tabular-nums text-muted">{pictures.length}/{TICKET_PICTURES}</span>
                </p>
                <p className="mb-3 text-xs text-muted">{s.picturesHint}</p>
                <div className="flex flex-wrap gap-2">
                  {pictures.map((p, i) => (
                    <span key={i} className="relative h-20 w-20 overflow-hidden rounded-xl ring-1 ring-fg/15">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={p} alt="" className="h-full w-full object-cover" />
                      <button type="button" onClick={() => setPictures((list) => list.filter((_, j) => j !== i))} aria-label={s.removePicture} title={s.removePicture} className="absolute end-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-black/60 text-white transition hover:bg-rose-600">
                        {xIcon}
                      </button>
                    </span>
                  ))}
                  {pictures.length + reading < TICKET_PICTURES && (
                    <button type="button" onClick={() => fileRef.current?.click()} className="grid h-20 w-20 place-items-center rounded-xl border-2 border-dashed border-fg/20 text-muted transition hover:border-primary hover:text-primary">
                      <span className="grid justify-items-center gap-1 text-[11px] font-semibold">
                        {picIcon}
                        {s.addPicture}
                      </span>
                    </button>
                  )}
                </div>
                <input ref={fileRef} type="file" accept={server ? "image/png,image/jpeg,image/webp" : "image/png,image/jpeg,image/webp,image/gif"} multiple hidden onChange={(e) => { void addPictures(e.target.files); e.target.value = ""; }} />
                {pictureNote && <p className="mt-1.5 text-xs text-amber-700 dark:text-amber-400">{pictureNote}</p>}
              </div>
            </div>
            <p className="mt-4 text-xs text-muted">{server ? sv.note : s.note}</p>
            {formError && <p role="alert" className="mt-3 rounded-xl bg-rose-500/10 px-3 py-2 text-sm text-rose-700 dark:text-rose-300">{formError}</p>}
            {draftError && !leaveAsk && <p role="alert" className="mt-3 rounded-xl bg-rose-500/10 px-3 py-2 text-sm text-rose-700 dark:text-rose-300">{draftError}</p>}
            <div className="mt-6 flex flex-wrap gap-3">
              <button type="submit" disabled={busy} className="h-12 flex-1 rounded-xl bg-ink px-4 text-sm font-semibold text-onink transition hover:-translate-y-0.5 hover:bg-deep disabled:opacity-60">{busy ? sv.sending : s.send}</button>
              <button type="button" disabled={!hasWords} onClick={() => void saveAsDraft()} className="h-12 rounded-xl border border-primary/50 px-5 text-sm font-semibold text-primary transition hover:bg-primary/10 disabled:opacity-50">{dw.save}</button>
              <button type="button" onClick={closeForm} className="h-12 rounded-xl border border-fg/20 px-6 text-sm font-semibold transition hover:bg-soft">{s.cancel}</button>
            </div>
          </form>
        </div>
      )}

      {/* leaving the form with words not sent: asked in the page (the dashboard never uses the browser's own windows) */}
      {leaveAsk && (
        <div className="fixed inset-0 z-[60] grid place-items-center overflow-y-auto bg-black/60 p-4" onMouseDown={(e) => e.target === e.currentTarget && setLeaveAsk(null)}>
          <div role="alertdialog" aria-modal="true" aria-labelledby="leave-ask" aria-describedby="leave-body" className="dash my-8 w-full max-w-md rounded-3xl bg-card p-6 text-fg shadow-2xl ring-1 ring-fg/10">
            <p id="leave-ask" className="text-base font-bold leading-relaxed">{dw.leaveAsk}</p>
            <p id="leave-body" className="mt-1 text-sm text-muted">{dw.leaveBody}</p>
            {draftError && <p role="alert" className="mt-3 rounded-xl bg-rose-500/10 px-3 py-2 text-sm text-rose-700 dark:text-rose-300">{draftError}</p>}
            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => {
                  const then = leaveAsk.then;
                  if (!saveAsDraft()) return;
                  setLeaveAsk(null);
                  then();
                }}
                className="h-11 flex-1 whitespace-nowrap rounded-xl bg-ink px-4 text-sm font-semibold text-onink transition hover:bg-deep"
              >
                {dw.save}
              </button>
              <button
                type="button"
                onClick={() => {
                  const then = leaveAsk.then;
                  discard();
                  setLeaveAsk(null);
                  then();
                }}
                className="h-11 flex-1 whitespace-nowrap rounded-xl border border-rose-500/50 px-4 text-sm font-semibold text-rose-600 transition hover:bg-rose-500/10"
              >
                {dw.discard}
              </button>
              <button ref={keepRef} type="button" onClick={() => setLeaveAsk(null)} className="h-11 flex-1 whitespace-nowrap rounded-xl border border-fg/20 px-4 text-sm font-semibold transition hover:bg-soft">{dw.keep}</button>
            </div>
          </div>
        </div>
      )}
      {deleteAsk && (
        <div className="fixed inset-0 z-[60] grid place-items-center overflow-y-auto bg-black/60 p-4" onMouseDown={(e) => e.target === e.currentTarget && setDeleteAsk(null)}>
          <div role="alertdialog" aria-modal="true" aria-labelledby="delete-draft-ask" aria-describedby="delete-draft-body" className="dash my-8 w-full max-w-md rounded-3xl bg-card p-6 text-fg shadow-2xl ring-1 ring-fg/10">
            <p id="delete-draft-ask" className="text-base font-bold leading-relaxed">{dw.deleteAsk}</p>
            <p id="delete-draft-body" className="mt-1 text-sm text-muted">
              <span dir="auto" className="font-semibold text-fg">{deleteAsk.subject.trim() || dw.noSubject}</span> · {dw.deleteBody}
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <button ref={keepRef} type="button" onClick={() => setDeleteAsk(null)} className="h-11 flex-1 rounded-xl bg-ink px-6 text-sm font-semibold text-onink transition hover:bg-deep">{dw.deleteKeep}</button>
              <button type="button" onClick={() => deleteDraft(deleteAsk)} className="h-11 flex-1 rounded-xl border border-rose-500/50 px-6 text-sm font-semibold text-rose-600 transition hover:bg-rose-500/10">{dw.deleteYes}</button>
            </div>
          </div>
        </div>
      )}

      {server && openNo !== null && (
        <ThreadView
          number={openNo}
          onClose={() => {
            setOpenNo(null);
            /* the address no longer names a ticket, so a reload shows the list */
            if (window.location.search.includes("ticket=")) window.history.replaceState(null, "", window.location.pathname);
          }}
          onChanged={() => void reload()}
        />
      )}
    </div>
  );
}

/* ====================================================================
   Help articles: Dukkan's published pages (signed in only), searched by title
   ==================================================================== */

function HelpArticles() {
  const { lang } = usePrefs();
  const w = helpWords[lang];
  const [q, setQ] = useState("");
  /* the same list as /from-dukkan (app/api/dukkan-pages); signed out, in the tour, failed or empty: no block */
  const st = useMerchant("/api/dukkan-pages", (d) => (Array.isArray(d.pages) ? (d.pages as MerchantPage[]) : []), 0);
  const pages = st.kind === "ok" ? st.data : null;
  const shown = useMemo(() => {
    if (!pages) return [];
    const needle = q.trim().toLowerCase();
    if (!needle) return pages;
    /* the title in either language, so a merchant reading Arabic still finds a page by its English name */
    return pages.filter((p) => `${p.titleEn} ${p.titleAr}`.toLowerCase().includes(needle));
  }, [pages, q]);

  if (st.kind === "loading")
    return (
      <div className="mt-5 border-t border-fg/10 pt-5" aria-busy="true">
        <div className="h-4 w-32 animate-pulse rounded-full bg-fg/10 motion-reduce:animate-none" />
        <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => <div key={i} className="h-16 animate-pulse rounded-xl bg-soft ring-1 ring-fg/10 motion-reduce:animate-none" />)}
        </div>
      </div>
    );
  if (!pages?.length) return null;

  return (
    <section aria-labelledby="help-articles" className="mt-5 border-t border-fg/10 pt-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="help-articles" className="text-base font-bold">{w.title}</h2>
        <label className="relative block w-full sm:w-72">
          <span className="sr-only">{w.search}</span>
          <span className="pointer-events-none absolute inset-y-0 start-3 grid place-items-center text-muted">{searchIcon}</span>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={w.searchPh} dir="auto" maxLength={80} className={`${field} h-10 ps-9`} />
        </label>
      </div>
      {shown.length ? (
        <ul className="mt-3 grid max-h-[26rem] gap-2 overflow-y-auto sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((p) => {
            const x = pageText(p, lang);
            return (
              <li key={p.slug} className="min-w-0">
                <Link href={`/from-dukkan/${p.slug}`} className="block h-full rounded-xl bg-soft/50 px-4 py-3 ring-1 ring-fg/10 transition hover:ring-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                  <p dir="auto" className="break-words text-sm font-semibold">{x.title}</p>
                  {x.summary && <p dir="auto" className="mt-0.5 line-clamp-2 break-words text-xs text-muted">{x.summary}</p>}
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-3 rounded-xl bg-soft/50 px-4 py-6 text-center text-sm text-muted">{w.none}</p>
      )}
    </section>
  );
}

/* ====================================================================
   One ticket as a conversation (signed in only)
   ==================================================================== */

/* The open conversation is live (owner 2026-11-24: like a real chat): a stream from the server says the moment Dukkan
   writes, and it loads again at once (components/ticketStream.ts). It also checks by itself every THREAD_SLOW_MS while
   the stream is open, and every THREAD_REFRESH_MS (as before the stream) while it can't be. */
const THREAD_REFRESH_MS = 3_000;
const THREAD_SLOW_MS = 30_000;

/* Closing a conversation with a reply written but not sent: asked in the page first */
const replyLeaveWords: Record<Lang, { ask: string; keep: string; leave: string }> = {
  en: { ask: "Your reply is not sent yet. Close without sending it?", keep: "Keep writing", leave: "Close without sending" },
  ar: { ask: "ردّك لم يُرسل بعد. هل تريد الإغلاق دون إرساله؟", keep: "متابعة الكتابة", leave: "الإغلاق دون إرسال" },
};

function ThreadView({ number, onClose, onChanged }: { number: number; onClose: () => void; onChanged: () => void }) {
  const { lang } = usePrefs();
  const s = content[lang].support;
  const sv = s.server;
  const locale = dateLocale(lang);
  const [t, setT] = useState<Thread | null>(null);
  const [failed, setFailed] = useState<"none" | "error" | "">("");
  const [text, setText] = useState("");
  const [pics, setPics] = useState<string[]>([]);
  /* pictures still being read: the reply waits for them (see the new ticket's form) */
  const [reading, setReading] = useState(0);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [toggleError, setToggleError] = useState("");
  const [busy, setBusy] = useState(false);
  const [big, setBig] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  /* only the newest answer is used; what the last one held, to tell the list only when something changed */
  const asked = useRef(0);
  const last = useRef<string | null>(null);
  const atBottom = useRef(true);

  /* Loads the conversation: on opening, after each change, and each time the live stream (or its fallback check) says
     something changed while it is open and the tab is in view, so Dukkan's replies show up without closing it. The text being written and its pictures
     are never touched. Once the conversation shows, a failed load says nothing and the next one tries again. */
  const load = useCallback(async () => {
    const n = ++asked.current;
    const r = await fetchThread(number);
    if (n !== asked.current) return;
    if (r.ok) {
      const next = r.data.ticket;
      setT(next);
      setFailed("");
      const mark = `${next.status}|${next.messages.length}|${next.messages[next.messages.length - 1]?.id ?? ""}`;
      /* opening it marks Dukkan's replies as seen: the list and the bell catch up */
      if (mark !== last.current) onChanged();
      last.current = mark;
      /* a reply marked read by this load: the bell, woken by the same reply, may have read its list just before, and
         would show it as new for this open ticket until its next minute */
      if (r.data.seen) void refreshServerNotifications({ again: true });
    } else if (last.current === null) setFailed(r.why === "none" ? "none" : "error");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [number]);

  useEffect(() => {
    setT(null);
    last.current = null;
    atBottom.current = true;
    void load();
  }, [load]);
  useTicketStream(`/api/tickets/${number}/events`, () => void load(), { fastMs: THREAD_REFRESH_MS, slowMs: THREAD_SLOW_MS });

  /* follows each new message only while the conversation is scrolled to the bottom: reading higher up is left alone */
  const onScroll = () => {
    const el = listRef.current;
    if (el) atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  };
  useEffect(() => {
    if (atBottom.current) endRef.current?.scrollIntoView({ block: "end" });
  }, [t?.messages.length]);

  /* Escape, a click outside and the close button: asks first when a reply is written but not sent (tryClose, below) */
  const [leaving, setLeaving] = useState(false);
  const tryCloseRef = useRef(onClose);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (big) setBig(null);
      else if (leaving) setLeaving(false);
      else tryCloseRef.current();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [big, leaving]);

  const add = async (files: FileList | null) => {
    if (!files) return;
    const list = Array.from(files);
    const take = list.slice(0, Math.max(0, TICKET_PICTURES - pics.length - reading));
    setNote(list.length > take.length ? s.picturesFull : "");
    if (!take.length) return;
    setReading((n) => n + take.length);
    const read = await readTicketPictures(take, true, lang);
    setReading((n) => Math.max(0, n - take.length));
    if (read.problem) setNote(read.problem);
    setPics((p) => [...p, ...read.urls].slice(0, TICKET_PICTURES));
  };

  /* his reply is held for a moment with an Undo, like a new ticket (heldSend.tsx); closing the conversation meanwhile
     sends it at once. Kept as a draft until it went, so one that could not be sent after it was closed comes back here. */
  const draft = `seen-reply-draft-${number}`;
  /* the reply being written is one attempt (ticketsApi.ts replyTicket): sent again unchanged, the server keeps it once */
  const attempt = useRef("");
  /* The draft is looked at once the conversation has loaded: a reply sent as the page reloaded (keepalive) may have
     reached Dukkan after all, and its draft is then dropped rather than brought back to be sent twice. Only a message of
     his with the same words written since the draft was kept counts (an earlier "ok" is not this one). */
  const restored = useRef("");
  useEffect(() => {
    if ((!t && !failed) || restored.current === draft) return;
    restored.current = draft;
    const d = takeDraft(draft);
    if (!d || typeof d.text !== "string") return;
    const words = cleanLines(d.text, ACCOUNT_LIMITS.message);
    const keptAt = typeof d.at === "number" ? d.at : 0;
    if (t?.messages.some((m) => m.from === "me" && m.body === words && m.at >= keptAt - 2 * 60_000)) return;
    setText(d.text.slice(0, ACCOUNT_LIMITS.message));
    if (Array.isArray(d.pictures)) setPics(d.pictures.filter((p): p is string => typeof p === "string" && p.startsWith("data:image/")).slice(0, TICKET_PICTURES));
    if (typeof d.attempt === "string") attempt.current = d.attempt;
    setError(sv.sendFailed);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, t, failed]);
  const deliver = async () => {
    /* the account it is sent as, taken now (the answer may come after a sign-out). While it goes up the box and the
       picture buttons are locked (busy), so what is cleared after is exactly what was sent. */
    if (!attempt.current) attempt.current = newAttempt();
    const owner = keepDraft(draft, { text, pictures: pics, attempt: attempt.current, at: Date.now() });
    setBusy(true);
    setError("");
    const r = await replyTicket(number, cleanLines(text, ACCOUNT_LIMITS.message), pics, { leaving: held.leaving.current, attempt: attempt.current });
    setBusy(false);
    if (!r.ok) {
      /* still open: the box keeps his words and says why; closed meanwhile: the draft brings them back next time */
      if (held.alive.current && !held.leaving.current) dropDraft(draft, owner);
      return setError(r.why === "too-many" ? sv.tooMany : r.why === "pictures-full" ? sv.picturesRoom : r.field === "pictures" ? sv.picturesBad : sv.sendFailed);
    }
    dropDraft(draft, owner);
    attempt.current = "";
    setText("");
    setPics([]);
    setNote("");
    /* his own message is shown at the bottom, wherever he had scrolled */
    atBottom.current = true;
    await load();
  };
  const held = useHeldSend(deliver);
  /* words or pictures not sent yet (one held with its Undo goes out as the conversation closes, so nothing to ask) */
  const unsent = !held.holding && (visibleLength(text) > 0 || pics.length > 0);
  const tryClose = () => (unsent ? setLeaving(true) : onClose());
  tryCloseRef.current = tryClose;
  const leaveKeepRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (leaving) leaveKeepRef.current?.focus();
  }, [leaving]);
  /* the tab closing or reloading with a reply not sent: the browser asks first */
  useEffect(() => {
    if (!unsent) return;
    const onUnload = (e: BeforeUnloadEvent) => {
      if (leaveUnasked()) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onUnload);
    return () => window.removeEventListener("beforeunload", onUnload);
  }, [unsent]);
  const send = (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || held.holding || (visibleLength(text) < 1 && !pics.length)) return;
    /* pictures still being read would be left out: it waits for them */
    if (reading > 0) return setError(s.picturesLoading);
    setError("");
    held.hold();
  };

  const toggle = async () => {
    if (!t) return;
    setToggleError("");
    const r = await setTicketOpen(number, t.status === "closed");
    /* not saved: a message by the button, and the status shown stays the server's (loaded again, quietly) */
    if (!r.ok) setToggleError(r.why === "too-many" ? sv.tooMany : sv.saveFailed);
    await load();
  };

  const systemText = (body: string) =>
    body === "merchant:closed" ? sv.system.closedByYou : body === "merchant:reopened" ? sv.system.reopenedByYou : body === "status:resolved" ? sv.system.solved : body === "status:closed" ? sv.system.closed : "";
  const when = (ts: number) => new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(ts));

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && tryClose()}>
      {leaving && (
        <div className="fixed inset-0 z-[60] grid place-items-center overflow-y-auto bg-black/60 p-4" onMouseDown={(e) => e.target === e.currentTarget && setLeaving(false)}>
          <div role="alertdialog" aria-modal="true" aria-labelledby="reply-leave-ask" className="dash my-8 w-full max-w-md rounded-3xl bg-card p-6 text-fg shadow-2xl ring-1 ring-fg/10">
            <p id="reply-leave-ask" className="text-base font-bold leading-relaxed">{replyLeaveWords[lang].ask}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <button ref={leaveKeepRef} type="button" onClick={() => setLeaving(false)} className="h-11 flex-1 rounded-xl bg-ink px-6 text-sm font-semibold text-onink transition hover:bg-deep">{replyLeaveWords[lang].keep}</button>
              <button type="button" onClick={() => { setLeaving(false); onClose(); }} className="h-11 flex-1 rounded-xl border border-rose-500/50 px-6 text-sm font-semibold text-rose-600 transition hover:bg-rose-500/10">{replyLeaveWords[lang].leave}</button>
            </div>
          </div>
        </div>
      )}
      <section role="dialog" aria-modal="true" aria-label={t ? t.subject : `#${number}`} className="dash flex h-full w-full max-w-2xl flex-col overflow-hidden bg-card text-fg shadow-2xl ring-1 ring-fg/10 sm:h-[min(90vh,52rem)] sm:rounded-3xl">
        <header className="flex items-start gap-3 border-b border-fg/10 px-5 py-4">
          <div className="min-w-0 flex-1">
            <p className="text-xs text-muted"><span dir="ltr">#{number}</span>{t && <> · {s.categories[t.category] ?? ""}</>}</p>
            <h2 className="mt-0.5 break-words text-lg font-extrabold">{t?.subject ?? ""}</h2>
            {t && (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-bold ${statusTone[t.status]}`}>
                  <span className="h-2 w-2 rounded-full bg-current opacity-70" />
                  {sv.statuses[t.status]}
                </span>
                {t.kind !== "support" && <span className={kindBadge(t.kind)}>{s.kinds[t.kind]}</span>}
                <button type="button" onClick={() => void toggle()} className="rounded-lg border border-primary/50 px-3 py-1 text-xs font-semibold text-primary transition hover:bg-primary hover:text-white">
                  {t.status === "closed" ? s.reopen : s.close}
                </button>
              </div>
            )}
            {toggleError && <p role="alert" className="mt-1.5 text-xs text-rose-600">{toggleError}</p>}
          </div>
          <button type="button" onClick={tryClose} aria-label={sv.back} title={sv.back} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted transition hover:bg-soft hover:text-fg">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
        </header>

        <div ref={listRef} onScroll={onScroll} className="flex-1 space-y-4 overflow-y-auto bg-page/40 px-5 py-5">
          {!t && !failed && (
            <div className="space-y-4" aria-busy="true" aria-label={sv.loading}>
              <Skeleton className="h-16 w-3/4" />
              <Skeleton className="ms-auto h-16 w-2/3" />
              <Skeleton className="h-12 w-1/2" />
            </div>
          )}
          {failed && <p role="alert" className="py-10 text-center text-sm text-rose-600">{failed === "none" ? sv.notFound : sv.loadFailed}</p>}
          {t?.where && <p className="rounded-xl bg-soft px-3 py-2 text-xs text-muted"><span className="font-semibold">{sv.where}:</span> {t.where}</p>}
          {t?.messages.map((m) => {
            if (m.from === "system") {
              const line = systemText(m.body);
              return line ? <p key={m.id} className="text-center text-xs text-muted">{line} · {when(m.at)}</p> : null;
            }
            const mine = m.from === "me";
            return (
              /* the same chat look as Diwan's side: the merchant's own messages on his side, Dukkan's replies on the other,
                 each with a small round mark of who wrote it */
              <div key={m.id} className={`flex items-end gap-2 ${mine ? "flex-row-reverse" : ""}`}>
                <span aria-hidden className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-[11px] font-bold ${mine ? "bg-fg/10 text-fg" : "bg-primary text-white dark:text-page"}`}>
                  {(mine ? sv.you : sv.dukkan).trim().charAt(0).toUpperCase()}
                </span>
                <div className={`max-w-[80%] rounded-2xl px-4 py-3 ${mine ? "rounded-ee-md bg-primary/10" : "rounded-es-md bg-card ring-1 ring-fg/10"}`}>
                  <p className={`text-xs font-bold ${mine ? "text-deep dark:text-primary" : "text-fg"}`}>{mine ? sv.you : sv.dukkan}</p>
                  {/* each message in its own direction (an Arabic message reads right in the English page too), as in Diwan */}
                  {m.body && <p dir="auto" className="mt-1 whitespace-pre-wrap break-words text-start text-sm">{m.body}</p>}
                  {!!m.pictures.length && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {m.pictures.map((p) => (
                        <button key={p} type="button" onClick={() => setBig(pictureUrl(number, p))} aria-label={sv.enlarge} title={sv.enlarge} className="overflow-hidden rounded-lg ring-1 ring-fg/15 transition hover:ring-primary">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={pictureUrl(number, p)} alt="" loading="lazy" className="h-16 w-16 object-cover" />
                        </button>
                      ))}
                    </div>
                  )}
                  <p className="mt-1.5 text-[11px] text-muted">{when(m.at)}</p>
                </div>
              </div>
            );
          })}
          <div ref={endRef} />
        </div>

        {t && (
          <form onSubmit={send} className="border-t border-fg/10 px-5 py-4">
            {t.status === "closed" && <p className="mb-2 text-xs text-muted">{sv.closedNote}</p>}
            <label htmlFor="t-reply" className="sr-only">{sv.replyLabel}</label>
            <textarea id="t-reply" value={text} disabled={held.holding || busy} onChange={(e) => setText(e.target.value)} placeholder={sv.replyPh} dir="auto" rows={3} maxLength={1000} className={`${field} resize-none py-3`} />
            {!!pics.length && (
              <div className="mt-2 flex flex-wrap gap-2">
                {pics.map((p, i) => (
                  <span key={i} className="relative h-14 w-14 overflow-hidden rounded-lg ring-1 ring-fg/15">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p} alt="" className="h-full w-full object-cover" />
                    <button type="button" disabled={held.holding || busy} onClick={() => setPics((list) => list.filter((_, j) => j !== i))} aria-label={s.removePicture} title={s.removePicture} className="absolute end-0.5 top-0.5 grid h-5 w-5 place-items-center rounded-full bg-black/60 text-white transition hover:bg-rose-600">
                      {xIcon}
                    </button>
                  </span>
                ))}
              </div>
            )}
            {note && <p className="mt-1.5 text-xs text-amber-700 dark:text-amber-400">{note}</p>}
            {error && <p role="alert" className="mt-1.5 text-xs text-rose-600">{error}</p>}
            <div className="mt-3 flex items-center gap-2">
              <button type="button" onClick={() => fileRef.current?.click()} disabled={held.holding || busy || pics.length + reading >= TICKET_PICTURES} className="flex h-10 items-center gap-2 rounded-xl border border-fg/20 px-3 text-xs font-semibold transition hover:bg-soft disabled:opacity-40">
                {picIcon}
                {s.addPicture}
                <span dir="ltr" className="tabular-nums text-muted">{pics.length}/{TICKET_PICTURES}</span>
              </button>
              <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" multiple hidden onChange={(e) => { void add(e.target.files); e.target.value = ""; }} />
              <button type="submit" disabled={busy || held.holding || (visibleLength(text) < 1 && !pics.length)} className="ms-auto h-10 rounded-xl bg-ink px-5 text-sm font-semibold text-onink transition hover:bg-deep disabled:opacity-50">
                {busy ? sv.sending : sv.sendReply}
              </button>
            </div>
          </form>
        )}
      </section>

      {held.holding && <HeldSendBar text={heldWords[lang].reply} undo={heldWords[lang].undo} onUndo={() => held.undo()} />}
      {big && (
        <div className="fixed inset-0 z-[60] grid place-items-center bg-black/85 p-4" onMouseDown={() => setBig(null)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={big} alt="" className="max-h-full max-w-full rounded-lg object-contain shadow-2xl" />
        </div>
      )}
    </div>
  );
}
