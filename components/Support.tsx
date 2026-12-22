"use client";

import { planTicket } from "./plans";
import Link from "next/link";
import { FileDrop } from "./FileDrop";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { brandName, content, dateLocale, type Lang } from "./content";
import { DashboardBar } from "./DashboardBar";
import { pushNotification, refreshServerNotifications, serverMode } from "./notifications";
import { usePrefs } from "./Prefs";
import { cleanLine, cleanLines, imageRules, uploadProblemFor, visibleLength } from "./safe";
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
import { pageText, useMerchant } from "./FromBastah";
import type { MerchantPage } from "./bastahPages";
import { replyWithin, usePublicSettings } from "./platformPublic";
import { leaveUnasked } from "./serverSync";
import { DRAFTS_MAX, loadDrafts, newDraftId, putDraft, removeDraft, type TicketDraft } from "./ticketDrafts";
import { useTicketStream } from "./ticketStream";
import { PageHead } from "./dash/PageHead";
import { Button, dkBtn } from "./dash/Button";
import { Drawer } from "./dash/Drawer";
import { EmptyState } from "./dash/EmptyState";
import { PillGroup } from "./dash/PillGroup";
import { Select } from "./dash/Select";
import { DkIcon } from "./dash/Icon";
import { toast } from "./dash/Toast";
import { BastahLogo } from "./BastahLogo";

/* Support tickets. Signed in (and not in the tour), tickets go to Bastah (app/api/tickets): the list comes from the
   server, a ticket opens as a conversation with Bastah's replies, and the merchant answers there. In the tour or signed
   out, tickets stay in this browser as before. */

const KEY = "seen-tickets";
/** The bell asks Support to open a ticket when the page is already open (detail: the ticket number) */
export const OPEN_TICKET_EVENT = "bastah-open-ticket";
const field =
  "w-full rounded-xl border border-control bg-white px-[14px] text-sm text-dk-ink outline-none transition placeholder:text-dk-muted focus:border-primary focus:ring-[3px] focus:ring-[rgb(var(--primary)/0.18)]";
/* a field's name over it (mock-up .mpf .l: 13px, semibold, in the titles' face) */
const label = "mb-[7px] flex items-center gap-2 font-display text-[13px] font-semibold leading-snug text-dk-ink";
/* bug or idea, and «رد جديد»: small round badges beside the subject (mock-up mps.js .mp-kb) */
const kindBadge = (kind: "bug" | "idea" | "new") =>
  `rounded-full px-2 font-display text-[10.5px] font-bold leading-[1.7] ${kind === "bug" ? "bg-dk-bad-tint text-dk-bad" : kind === "idea" ? "bg-dk-info-tint text-dk-info" : "bg-[rgb(var(--brand))] text-onink"}`;
/* the status as a solid tag with 7px corners and no dot (owner's «Option D», 10 Dec; mock-up mps.js:462-463) */
const statusTag: Record<MerchantStatus, string> = {
  open: "dk-tag bg-[#F6B27A] text-[#4A2206]",
  reply: "dk-tag bg-[#F0CE5E] text-[#3F3000]",
  solved: "dk-tag bg-success-fill text-dk-ink",
  closed: "dk-tag bg-silver text-dk-ink-2",
};
/* how long a changed row stays Lavender wash (the flash itself is 2.4s, .dk-flash) */
const FLASH_MS = 2600;

/** «اليوم · 5:53 م» / "Today · 5:53 PM" for today, «11 ديسمبر · 6:33 م» for other days (mock-up mps.js:1482-1487,
    owner 10 Dec) */
function ticketWhen(ts: number, lang: Lang) {
  const d = new Date(ts);
  const loc = dateLocale(lang);
  const time = d.toLocaleTimeString(loc, { hour: "numeric", minute: "2-digit" });
  const day = d.toDateString() === new Date().toDateString() ? content[lang].support.today : d.toLocaleDateString(loc, { day: "numeric", month: "short" });
  return `${day} · ${time}`;
}

/* Bastah's own replies carry Bastah's B (mock-up mps.js:1597): an avatar is a square spot, so the B alone
   (components/BastahLogo.tsx), Purple on the white chat */
function BastahAvatar({ label }: { label: string }) {
  return (
    <span role="img" aria-label={label} className="grid h-8 w-8 shrink-0 place-items-center">
      <BastahLogo variant="mark" height={32} hidden />
    </span>
  );
}

function loadTickets(): Ticket[] {
  try {
    const raw = sessionStorage.getItem(KEY);
    /* anything can be written into this browser storage: only well-formed tickets are kept */
    return raw ? cleanTickets(JSON.parse(raw)) : [];
  } catch {
    return [];
  }
}

/* The help articles block: Bastah's published pages for merchants (the From Bastah pages, /from-bastah) */
const helpWords = {
  en: { title: "Help articles", search: "Search help articles", searchPh: "Search by title", none: "No article matches this search." },
  ar: { title: "مقالات المساعدة", search: "ابحث في مقالات المساعدة", searchPh: "ابحث بالعنوان", none: "لا توجد مقالة تطابق هذا البحث." },
};

const clockIcon = <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>;
const searchIcon = <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>;

const xIcon = <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg>;

/* A new ticket is held for a moment before it goes to Bastah, with an Undo (like an email's "undo send", heldSend.tsx):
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

/* The kept ticket reached Bastah after all: the list has a ticket with its subject and first words */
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
   Signed in, only what the server takes (safe.ts imageRules.ticket: PNG, JPG or WebP, a moving one only as big as the
   server takes, else its first frame), so nothing
   is dropped later without a word. Gives the pictures and, when some were refused, why (the first reason, with the real
   kinds and limits). */
async function readTicketPictures(files: File[], server: boolean, lang: Lang): Promise<{ urls: string[]; problem: string }> {
  const rule = server ? imageRules.ticket : imageRules.photo;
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
  /* the conversation drawn while it slides out after closing (its drawer needs a moment to leave) */
  const [threadNo, setThreadNo] = useState<number | null>(null);
  useEffect(() => {
    if (openNo !== null) return setThreadNo(openNo);
    const t = window.setTimeout(() => setThreadNo(null), 500);
    return () => window.clearTimeout(t);
  }, [openNo]);
  /* the row just created, closed or reopened turns Lavender wash and fades back (mock-up mps.js:1587, :1620): a server
     ticket by its number, a browser one by its "#id" */
  const [flash, setFlash] = useState<number | string | null>(null);
  const flashRow = (key: number | string) => {
    setFlash(key);
    window.setTimeout(() => setFlash((f) => (f === key ? null : f)), FLASH_MS);
  };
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
  /* how soon Bastah usually answers: set in Diwan (platform setting support_reply_hours) */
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
    /* "Choose a plan", "Renew" and "Ask to upgrade" (components/plans.ts askPlanHref): a new ticket with its words
       written, for him to read, change and send himself. The address is cleaned, so a reload doesn't write it again. */
    const q = new URLSearchParams(window.location.search);
    const ask = planTicket(q.get("plan"), q.get("about"), lang);
    if (ask) {
      setSubject(ask.subject);
      setMessage(ask.message);
      setCategory(1); /* Payments */
      setCreating(true);
      window.history.replaceState(window.history.state, "", window.location.pathname);
    }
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

  /* the form's drawer puts the keyboard in the subject itself (components/dash/Drawer.tsx); Escape, the × and the page
     behind it close the question first, then the form (asking first when something is written: closeDrawer, below) */

  /* Each picture is checked and shrunk (components/designer/image.ts) before it is kept; never more than 5 */
  const addPictures = async (list: File[]) => {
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
  const closeDrawer = () => (leaveAskRef.current ? setLeaveAsk(null) : closeFormRef.current());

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
    /* said in the corner on any dashboard page (the toasts live in the dashboard bar): «تذكرة جديدة» «#n» */
    toast({ title: s.newTicket, sub: <span dir="ltr">{id}</span> });
    if (!alive.current) return;
    flashRow(server ? Number(id.slice(1)) : id);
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

  const toggle = (id: string) => {
    setTickets((list) => list.map((t) => (t.id === id ? { ...t, status: t.status === 0 ? 1 : 0 } : t)));
    flashRow(id);
  };

  /* a close or reopen that was not saved: a message under that row's buttons; the status shown stays the server's */
  const [rowError, setRowError] = useState<{ number: number; text: string } | null>(null);
  const toggleRemote = async (t: ServerTicket) => {
    setRowError(null);
    const r = await setTicketOpen(t.number, t.status === "closed");
    if (r.ok) {
      setRemote((list) => list?.map((x) => (x.number === t.number ? { ...x, status: r.data.status, updated: Date.now() } : x)) ?? list);
      flashRow(t.number);
    }
    else setRowError({ number: t.number, text: r.why === "too-many" ? sv.tooMany : sv.saveFailed });
  };

  const kindOfRemote = (t: ServerTicket) => (t.kind === "support" ? undefined : t.kind);
  const count = server ? (remote ?? []).length : tickets.length;
  const kinded = server ? (remote ?? []).some((t) => kindOfRemote(t)) : tickets.some((t) => ticketKind(t));
  const shown = show === "all" || !kinded ? tickets : tickets.filter((t) => ticketKind(t) === show);
  const shownRemote = show === "all" || !kinded ? remote ?? [] : (remote ?? []).filter((t) => kindOfRemote(t) === show);
  const shownCount = server ? shownRemote.length : shown.length;
  const when = (ts: number) => ticketWhen(ts, lang);

  /* the table as the mock-up's (.mp-t): soft heading row, 14px cells */
  const th = "whitespace-nowrap border-b border-dk-line bg-dk-soft px-[14px] py-3 text-start font-display text-xs font-semibold text-dk-muted";
  const td = "px-[14px] py-[14px] align-middle text-sm";

  return (
    <div className="dash min-h-screen bg-page">
      <DashboardBar
        active="support"
        subtabs={[s.title]}
        activeSub={0}
      />

      <main data-lang-fade className="mx-auto max-w-[1720px] px-5 py-8 md:px-10">
        {/* the page header (mock-up mps.js:1515-1519): eyebrow «الدعم», «تذاكر الدعم» with the accent word, the note as the
            line under it, «+ تذكرة جديدة» on the far side */}
        <PageHead
          icon="support"
          eyebrow={s.eyebrow}
          title={s.h1[0]}
          accent={s.h1[1]}
          note={server === null ? undefined : server ? sv.note : s.note}
          action={
            /* with no ticket at all, «+ تذكرة جديدة» is in the empty card instead (as Discounts) */
            ready && count === 0 && (!server || remote !== null) ? undefined : (
              <Button disabled={holding || busy} onClick={openNew}>
                + {s.newTicket}
              </Button>
            )
          }
        />

        <section className="dk-card dk-reveal mt-6 p-[18px]">
          {/* the reply time, help articles and drafts are the app's own (kept: the owner's choice) */}
          <p className="inline-flex items-center gap-1.5 rounded-full bg-dk-soft px-3 py-1 text-xs font-semibold text-dk-ink">{clockIcon}{replyWithin(replyHours, lang)}</p>

          <HelpArticles />

          {draftNote && <p role="status" className="mt-4 rounded-xl bg-dk-good-tint px-3 py-2 text-sm text-dk-good">{draftNote}</p>}
          {!!drafts.length && (
            <section aria-labelledby="ticket-drafts" className="mt-5 border-t border-dk-line pt-5">
              <h2 id="ticket-drafts" className="flex items-center gap-2 font-display text-base font-semibold">
                {dw.title}
                <span dir="ltr" className="rounded-full bg-dk-soft px-2 py-0.5 text-[11px] font-semibold tabular-nums text-dk-muted">{drafts.length}/{DRAFTS_MAX}</span>
              </h2>
              <p className="mt-1 text-xs text-dk-muted">{dw.note}</p>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {drafts.map((d) => (
                  <li key={d.id} className="flex min-w-0 flex-col rounded-[14px] border border-dk-line bg-white px-4 py-3">
                    <p className="flex flex-wrap items-center gap-2">
                      <span dir="auto" className={`min-w-0 break-words text-sm font-semibold ${d.subject.trim() ? "" : "text-dk-muted"}`}>{d.subject.trim() || dw.noSubject}</span>
                      {d.auto && <span className="dk-tag bg-[#F0CE5E] text-[#3F3000]">{dw.unsaved}</span>}
                    </p>
                    {d.message.trim() && <p dir="auto" className="mt-0.5 line-clamp-2 break-words text-xs text-dk-muted">{d.message}</p>}
                    <p className="mt-1 text-[11px] text-dk-muted">
                      {when(d.at)}
                      {!!d.pictures.length && ` · ${d.pictures.length} ${s.picturesCount}`}
                      {d.noPictures && ` · ${dw.noPictures}`}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button size="row" disabled={holding || busy} onClick={() => continueDraft(d)}>{dw.continue}</Button>
                      <Button size="row" variant="bad" onClick={() => setDeleteAsk(d)}>{dw.delete}</Button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* the kinds filter: chips on the shared gliding pill, the chosen one Dark, each with its count */}
          {kinded && count > 0 && (
            <PillGroup
              variant="chips"
              size="sm"
              lead={s.filterLabel}
              aria-label={s.filterLabel}
              className="mt-5"
              value={show}
              onChange={(v) => setShow(v as typeof show)}
              options={(["all", "bug", "idea"] as const).map((k) => ({
                value: k,
                label: s.filters[k],
                count: k === "all" ? count : server ? (remote ?? []).filter((t) => kindOfRemote(t) === k).length : tickets.filter((t) => ticketKind(t) === k).length,
              }))}
            />
          )}

          {(count > 0 || (server && (remote === null || loadError))) && (
            <div className="mt-4 overflow-x-auto rounded-[18px] border border-dk-line">
              {shownCount > 0 && (
                <table className="w-full min-w-[760px] border-collapse">
                  <thead>
                    <tr>{(server ? sv.cols : s.cols).map((c) => <th key={c} className={th}>{c}</th>)}</tr>
                  </thead>
                  <tbody className="divide-y divide-dk-line">
                    {server
                      ? shownRemote.map((t) => {
                          const kind = kindOfRemote(t);
                          return (
                            <tr key={t.number} onClick={() => setOpenNo(t.number)} className={`cursor-pointer transition-colors hover:bg-dk-soft/60 ${flash === t.number ? "dk-flash" : ""}`}>
                              <td className={td}>
                                <p className="flex flex-wrap items-center gap-1.5">
                                  <b className="font-display text-[13.5px] font-semibold">{t.subject}</b>
                                  {kind && <span className={kindBadge(kind)}>{s.kinds[kind]}</span>}
                                  {t.unread && <span className={kindBadge("new")}>{sv.newReply}</span>}
                                </p>
                                <p className="mt-[3px] max-w-[420px] truncate text-xs text-dk-muted"><span dir="ltr">#{t.number}</span> · {t.preview}</p>
                                {!!t.pictures.length && (
                                  <div className="mt-2 flex flex-wrap gap-1.5" aria-label={`${t.pictures.length} ${s.picturesCount}`}>
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    {t.pictures.map((p) => <img key={p} src={pictureUrl(t.number, p)} alt="" loading="lazy" className="h-9 w-9 rounded-[9px] object-cover shadow-[0_0_0_1px_rgb(var(--dk-line))]" />)}
                                  </div>
                                )}
                              </td>
                              <td className={`${td} text-dk-muted`}>{s.categories[t.category] ?? ""}</td>
                              <td className={td}><span className={statusTag[t.status]}>{sv.statuses[t.status]}</span></td>
                              <td className={`${td} whitespace-nowrap text-dk-muted`}>{when(t.updated)}</td>
                              <td className={td} onClick={(e) => e.stopPropagation()}>
                                <div className="flex items-center gap-1.5">
                                  <Button size="row" onClick={() => setOpenNo(t.number)}>{sv.view}</Button>
                                  <Button size="row" variant="line" onClick={() => void toggleRemote(t)}>{t.status === "closed" ? s.reopen : s.close}</Button>
                                </div>
                                {rowError?.number === t.number && <p role="alert" className="mt-1.5 text-xs text-dk-bad">{rowError.text}</p>}
                              </td>
                            </tr>
                          );
                        })
                      : shown.map((t) => {
                          const kind = ticketKind(t);
                          return (
                            <tr key={t.id} className={`transition-colors hover:bg-dk-soft/60 ${flash === t.id ? "dk-flash" : ""}`}>
                              <td className={td}>
                                <p className="flex flex-wrap items-center gap-1.5">
                                  <b className="font-display text-[13.5px] font-semibold">{t.subject}</b>
                                  {kind && <span className={kindBadge(kind)}>{s.kinds[kind]}</span>}
                                </p>
                                <p className="mt-[3px] max-w-[420px] truncate text-xs text-dk-muted"><span dir="ltr">{t.id}</span> · {t.message}</p>
                                {!!t.pictures?.length && (
                                  <div className="mt-2 flex flex-wrap gap-1.5" aria-label={`${t.pictures.length} ${s.picturesCount}`}>
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    {t.pictures.map((p, i) => <img key={i} src={p} alt="" className="h-9 w-9 rounded-[9px] object-cover shadow-[0_0_0_1px_rgb(var(--dk-line))]" />)}
                                  </div>
                                )}
                              </td>
                              <td className={`${td} text-dk-muted`}>{s.categories[t.category]}</td>
                              <td className={td}><span className={statusTag[t.status === 0 ? "open" : "closed"]}>{s.statuses[t.status]}</span></td>
                              <td className={`${td} whitespace-nowrap text-dk-muted`}>{when(t.created)}</td>
                              <td className={td}>
                                <Button size="row" variant="line" onClick={() => toggle(t.id)}>{t.status === 0 ? s.close : s.reopen}</Button>
                              </td>
                            </tr>
                          );
                        })}
                  </tbody>
                </table>
              )}
              {server && remote === null && !loadError && (
                <div className="space-y-3 px-4 py-5" aria-busy="true" aria-label={sv.loading}>{[0, 1, 2].map((i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
              )}
              {server && loadError && (
                <p role="alert" className="px-4 py-10 text-center text-sm text-dk-bad">
                  {sv.loadFailed}{" "}
                  <button type="button" onClick={() => void reload()} className="font-semibold underline">{sv.retry}</button>
                </p>
              )}
              {count > 0 && shownCount === 0 && <EmptyState compact live icon="tickets" hint={s.noneOfKind} />}
            </div>
          )}
          {/* no tickets yet: the app's one empty state (as Discounts), with the page's «+ تذكرة جديدة» under the words
              (owner, 16 Dec 2026: «when the page is empty for anything use this») */}
          {ready && count === 0 && (!server || remote !== null) && (
            <EmptyState icon="headset" title={s.empty} hint={s.emptyHint} className="mt-4" action={{ label: <>+ {s.newTicket}</>, onClick: openNew, disabled: holding || busy }} />
          )}
        </section>
      </main>

      {holding && <HeldSendBar text={heldWords[lang].ticket} undo={heldWords[lang].undo} onUndo={undoSend} />}
      {/* the new ticket in the side drawer (mock-up mps.js:1527-1540): the ticket icon, «تذكرة جديدة» and the note, the
          fields, and the footer with «إنشاء التذكرة» (Dark) and «إلغاء» («حفظ كمسودة» is the app's own) */}
      <Drawer
        open={creating}
        onClose={closeDrawer}
        className="dash"
        icon="tickets"
        title={s.newTicket}
        note={server ? sv.note : s.note}
        footer={
          /* owner, 18 Dec 2026: «إنشاء التذكرة» sits in the form under the pictures; down here «حفظ كمسودة» at the start
             and Cancel as a bin icon at the end (its word stays its name for screen readers and its tooltip) */
          <div className="flex w-full items-center justify-between gap-2">
            <button type="button" disabled={!hasWords} onClick={() => void saveAsDraft()} className={dkBtn("line", "md", "h-[46px] px-[22px]")}>{dw.save}</button>
            <button type="button" onClick={closeForm} aria-label={s.cancel} title={s.cancel} className={dkBtn("line", "md", "h-[46px] w-[46px] shrink-0 !px-0 !text-rose-600")}>
              <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 6h18" /><path d="M8 6V4h8v2" /><path d="M19 6l-1 14H6L5 6" /><path d="M10 11v6M14 11v6" /></svg>
            </button>
          </div>
        }
      >
        <form id="t-form" onSubmit={submit} noValidate className="grid content-start gap-[18px]">
          {hasErrors(errors) && <RequiredNote text={requiredNote[lang]} show />}
          <div>
            <label htmlFor="t-subject" className={label}>{s.subject}<RequiredMark /></label>
            <input id="t-subject" ref={subjectRef} value={subject} onChange={(e) => setSubject(e.target.value)} placeholder={s.subjectPh} dir="auto" maxLength={80} autoComplete="off" aria-required aria-invalid={!!errors.subject} className={`${field} h-[46px] ${errors.subject ? "!border-dk-bad" : ""}`} />
            {errors.subject && <p className="mt-1.5 text-xs text-dk-bad">{errors.subject}</p>}
          </div>
          <div>
            <span id="t-category-l" className={label}>{s.category}</span>
            {/* the gooey dropdown (components/dash/Select.tsx, mock-up gooey.js) */}
            <Select aria-labelledby="t-category-l" id="t-category" value={String(category)} onChange={(v) => setCategory(Number(v))} options={s.categories.map((c, i) => ({ value: String(i), label: c }))} className="w-full" />
          </div>
          <div>
            <label htmlFor="t-message" className={label}>{s.message}<RequiredMark /></label>
            <textarea id="t-message" value={message} onChange={(e) => setMessage(e.target.value)} placeholder={s.messagePh} dir="auto" rows={5} maxLength={1000} aria-required aria-invalid={!!errors.message} className={`${field} min-h-[110px] resize-y py-3 leading-[1.7] ${errors.message ? "!border-dk-bad" : ""}`} />
            {errors.message && <p className="mt-1.5 text-xs text-dk-bad">{errors.message}</p>}
          </div>
          <div>
            <p className={label}>
              {s.pictures}
              <span className="rounded-full bg-dk-soft px-2 py-0.5 text-[11px] font-semibold text-dk-muted">{s.optional}</span>
              <span dir="ltr" className="ms-auto text-xs font-normal tabular-nums text-dk-muted">{pictures.length}/{TICKET_PICTURES}</span>
            </p>
            <p className="mb-2.5 text-xs leading-normal text-dk-muted">{s.picturesHint}</p>
            <FileDrop
              lang={lang}
              multiple
              compact={pictures.length > 0}
              accept={server ? "image/png,image/jpeg,image/webp" : "image/png,image/jpeg,image/webp,image/gif"}
              busy={reading > 0}
              full={pictures.length + reading >= TICKET_PICTURES}
              label={s.addPicture}
              onFiles={(files) => void addPictures(files)}
              tiles={pictures.length > 0 && (
                <>
              {pictures.map((p, i) => (
                <span key={i} className="relative aspect-square overflow-hidden rounded-xl shadow-[0_0_0_1px_rgb(var(--dk-line))]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p} alt="" className="h-full w-full object-cover" />
                  <button type="button" onClick={() => setPictures((list) => list.filter((_, j) => j !== i))} aria-label={s.removePicture} title={s.removePicture} className="absolute end-[5px] top-[5px] grid h-6 w-6 place-items-center rounded-full bg-dk-ink/[.72] text-white transition hover:bg-dk-bad">
                    {xIcon}
                  </button>
                </span>
              ))}
                </>
              )}
            />
            {pictureNote && <p className="mt-1.5 text-xs text-dk-warn">{pictureNote}</p>}
          </div>
          {formError && <p role="alert" className="rounded-xl bg-dk-bad-tint px-3 py-2 text-sm text-dk-bad">{formError}</p>}
          {draftError && !leaveAsk && <p role="alert" className="rounded-xl bg-dk-bad-tint px-3 py-2 text-sm text-dk-bad">{draftError}</p>}
          <button type="submit" disabled={busy} className={dkBtn("ink", "md", "mt-1 h-[46px] w-full px-[22px]")}>{busy ? sv.sending : s.send}</button>
        </form>
      </Drawer>

      {/* leaving the form with words not sent: asked in the page (the dashboard never uses the browser's own windows) */}
      {leaveAsk && (
        <div className="fixed inset-0 z-[90] grid place-items-center overflow-y-auto bg-dk-ink/40 p-4 backdrop-blur-[2px]" onMouseDown={(e) => e.target === e.currentTarget && setLeaveAsk(null)}>
          <div role="alertdialog" aria-modal="true" aria-labelledby="leave-ask" aria-describedby="leave-body" className="dash my-8 w-full max-w-md rounded-3xl bg-card p-6 text-fg shadow-2xl ring-1 ring-fg/10">
            <p id="leave-ask" className="text-base font-bold leading-relaxed">{dw.leaveAsk}</p>
            <p id="leave-body" className="mt-1 text-sm text-muted">{dw.leaveBody}</p>
            {draftError && <p role="alert" className="mt-3 rounded-xl bg-rose-500/10 px-3 py-2 text-sm text-rose-700">{draftError}</p>}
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
        <div className="fixed inset-0 z-[90] grid place-items-center overflow-y-auto bg-dk-ink/40 p-4 backdrop-blur-[2px]" onMouseDown={(e) => e.target === e.currentTarget && setDeleteAsk(null)}>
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

      {/* one ThreadView per conversation (key): opening another while the last one is still closing (500 ms) starts a
          fresh one, so the last one's held reply goes out to its own ticket as it leaves and its typed words never show
          up in the next ticket's box */}
      {server && threadNo !== null && (
        <ThreadView
          key={threadNo}
          number={threadNo}
          open={openNo !== null}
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
   Help articles: Bastah's published pages (signed in only), searched by title
   ==================================================================== */

function HelpArticles() {
  const { lang } = usePrefs();
  const w = helpWords[lang];
  const [q, setQ] = useState("");
  /* the same list as /from-bastah (app/api/dukkan-pages); signed out, in the tour, failed or empty: no block */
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
                <Link href={`/from-bastah/${p.slug}`} className="block h-full rounded-xl bg-soft/50 px-4 py-3 ring-1 ring-fg/10 transition hover:ring-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                  <p dir="auto" className="break-words text-sm font-semibold">{x.title}</p>
                  {x.summary && <p dir="auto" className="mt-0.5 line-clamp-2 break-words text-xs text-muted">{x.summary}</p>}
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyState compact live icon="book" hint={w.none} className="mt-3" />
      )}
    </section>
  );
}

/* ====================================================================
   One ticket as a conversation (signed in only)
   ==================================================================== */

/* The open conversation is live (owner 2026-11-24: like a real chat): a stream from the server says the moment Bastah
   writes, and it loads again at once (components/ticketStream.ts). It also checks by itself every THREAD_SLOW_MS while
   the stream is open, and every THREAD_REFRESH_MS (as before the stream) while it can't be. */
const THREAD_REFRESH_MS = 3_000;
const THREAD_SLOW_MS = 30_000;

/* Closing a conversation with a reply written but not sent: asked in the page first */
const replyLeaveWords: Record<Lang, { ask: string; keep: string; leave: string }> = {
  en: { ask: "Your reply is not sent yet. Close without sending it?", keep: "Keep writing", leave: "Close without sending" },
  ar: { ask: "ردّك لم يُرسل بعد. هل تريد الإغلاق دون إرساله؟", keep: "متابعة الكتابة", leave: "الإغلاق دون إرسال" },
};

function ThreadView({ number, open, onClose, onChanged }: { number: number; open: boolean; onClose: () => void; onChanged: () => void }) {
  const { lang } = usePrefs();
  const s = content[lang].support;
  const sv = s.server;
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
     something changed while it is open and the tab is in view, so Bastah's replies show up without closing it. The text being written and its pictures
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
      /* opening it marks Bastah's replies as seen: the list and the bell catch up */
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

  /* Escape, a click outside and the close button: asks first when a reply is written but not sent (tryClose and
     drawerClose, below) */
  const [leaving, setLeaving] = useState(false);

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
     reached Bastah after all, and its draft is then dropped rather than brought back to be sent twice. Only a message of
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
  const when = (ts: number) => ticketWhen(ts, lang);

  /* Escape, the × and the page behind: the big picture closes first, then the question, then the conversation (asking
     first when a reply is written but not sent) */
  const drawerClose = () => {
    if (big) setBig(null);
    else if (leaving) setLeaving(false);
    else tryClose();
  };

  /* the conversation in the side drawer (mock-up mps.js:1592-1618): the ticket's number, category, subject, status tag
     and close/reopen at the top; the messages; the reply box at the bottom */
  return (
    <>
      {leaving && (
        <div className="fixed inset-0 z-[90] grid place-items-center overflow-y-auto bg-dk-ink/40 p-4 backdrop-blur-[2px]" onMouseDown={(e) => e.target === e.currentTarget && setLeaving(false)}>
          <div role="alertdialog" aria-modal="true" aria-labelledby="reply-leave-ask" className="dash my-8 w-full max-w-md rounded-3xl bg-card p-6 text-fg shadow-2xl ring-1 ring-fg/10">
            <p id="reply-leave-ask" className="text-base font-bold leading-relaxed">{replyLeaveWords[lang].ask}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <button ref={leaveKeepRef} type="button" onClick={() => setLeaving(false)} className={dkBtn("ink", "md", "flex-1")}>{replyLeaveWords[lang].keep}</button>
              <button type="button" onClick={() => { setLeaving(false); onClose(); }} className={dkBtn("bad", "md", "flex-1")}>{replyLeaveWords[lang].leave}</button>
            </div>
          </div>
        </div>
      )}
      <Drawer
        open={open}
        onClose={drawerClose}
        title={t ? t.subject : `#${number}`}
        className="dash"
        bodyRef={listRef}
        onBodyScroll={onScroll}
        bodyClassName="flex flex-col gap-[14px] bg-white"
        footerClassName="!block !px-[22px] !pb-[18px] !pt-[14px]"
        head={
          <div className="min-w-0 flex-1">
            <p className="text-xs text-dk-muted"><span dir="ltr">#{number}</span>{t && <> · {s.categories[t.category] ?? ""}</>}</p>
            <h3 dir="auto" className="mb-2 mt-0.5 break-words font-display text-[17px] font-bold leading-[1.35]">{t?.subject ?? ""}</h3>
            {t && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className={statusTag[t.status]}>{sv.statuses[t.status]}</span>
                {t.kind !== "support" && <span className={kindBadge(t.kind)}>{s.kinds[t.kind]}</span>}
                <button type="button" onClick={() => void toggle()} className={dkBtn("line", "sm", "!h-[30px] !py-0 !text-xs")}>
                  {t.status === "closed" ? s.reopen : s.close}
                </button>
              </div>
            )}
            {toggleError && <p role="alert" className="mt-1.5 text-xs text-dk-bad">{toggleError}</p>}
          </div>
        }
        footer={
          t ? (
            <form onSubmit={send} className="grid gap-2.5">
              {t.status === "closed" && <p className="text-xs text-dk-muted">{sv.closedNote}</p>}
              <label htmlFor="t-reply" className="sr-only">{sv.replyLabel}</label>
              <textarea id="t-reply" value={text} disabled={held.holding || busy} onChange={(e) => setText(e.target.value)} placeholder={sv.replyPh} dir="auto" maxLength={1000} className={`${field} h-[76px] min-h-[76px] resize-none py-3 leading-relaxed`} />
              {!!pics.length && (
                <div className="grid grid-cols-[repeat(auto-fill,56px)] gap-2">
                  {pics.map((p, i) => (
                    <span key={i} className="relative aspect-square overflow-hidden rounded-xl shadow-[0_0_0_1px_rgb(var(--dk-line))]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={p} alt="" className="h-full w-full object-cover" />
                      <button type="button" disabled={held.holding || busy} onClick={() => setPics((list) => list.filter((_, j) => j !== i))} aria-label={s.removePicture} title={s.removePicture} className="absolute end-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-dk-ink/[.72] text-white transition hover:bg-dk-bad">
                        {xIcon}
                      </button>
                    </span>
                  ))}
                </div>
              )}
              {note && <p className="text-xs text-dk-warn">{note}</p>}
              {error && <p role="alert" className="text-xs text-dk-bad">{error}</p>}
              <div className="flex items-center gap-2">
                {/* «أضف صورة 0/5» as a round pill with the two-tone picture (mock-up .mp-addb) */}
                <button type="button" onClick={() => fileRef.current?.click()} disabled={held.holding || busy || pics.length + reading >= TICKET_PICTURES} className="inline-flex h-10 items-center gap-2 rounded-full border border-dk-line bg-white px-3.5 font-display text-xs font-semibold text-dk-ink transition hover:bg-dk-soft disabled:pointer-events-none disabled:opacity-45">
                  <DkIcon name="image" size={20} />
                  {s.addPicture}
                  <span dir="ltr" className="tabular-nums text-dk-muted">{pics.length}/{TICKET_PICTURES}</span>
                </button>
                <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" multiple hidden onChange={(e) => { void add(e.target.files); e.target.value = ""; }} />
                {/* the paper plane before «إرسال الرد» (mock-up mps.js:1610) */}
                <button type="submit" disabled={busy || held.holding || (visibleLength(text) < 1 && !pics.length)} className={dkBtn("ink", "md", "ms-auto h-10")}>
                  <DkIcon name="send" size={15} plain />
                  {busy ? sv.sending : sv.sendReply}
                </button>
              </div>
            </form>
          ) : undefined
        }
      >
        {!t && !failed && (
          <div className="space-y-4" aria-busy="true" aria-label={sv.loading}>
            <Skeleton className="h-16 w-3/4" />
            <Skeleton className="ms-auto h-16 w-2/3" />
            <Skeleton className="h-12 w-1/2" />
          </div>
        )}
        {failed && <p role="alert" className="py-10 text-center text-sm text-dk-bad">{failed === "none" ? sv.notFound : sv.loadFailed}</p>}
        {t?.where && <p className="rounded-xl bg-dk-soft px-3 py-[9px] text-xs text-dk-muted"><b className="font-semibold text-dk-ink-2">{sv.where}:</b> {t.where}</p>}
        {t?.messages.map((m) => {
          if (m.from === "system") {
            const line = systemText(m.body);
            return line ? <p key={m.id} className="self-center rounded-full bg-dk-soft px-3 py-1 text-center text-[11.5px] text-dk-muted">{line} · {when(m.at)}</p> : null;
          }
          const mine = m.from === "me";
          return (
            /* his own messages on his side with his letter on the pale tint; Bastah's on the other with the B mark */
            <div key={m.id} className={`flex max-w-[90%] gap-2.5 ${mine ? "flex-row-reverse self-end" : ""}`}>
              {mine ? (
                <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-dk-tint font-display text-xs font-bold text-dk-brand-ink">
                  {sv.you.trim().charAt(0).toUpperCase()}
                </span>
              ) : (
                <BastahAvatar label={sv.dukkan} />
              )}
              <div className={`min-w-0 rounded-[18px] border px-3.5 py-2.5 ${mine ? "border-transparent bg-dk-tint" : "border-dk-line bg-white"}`}>
                <p className={`font-display text-xs font-bold ${mine ? "text-dk-brand-ink" : "text-dk-ink"}`}>{mine ? sv.you : sv.dukkan}</p>
                {/* each message in its own direction (an Arabic message reads right in the English page too), as in Diwan */}
                {m.body && <p dir="auto" className="mt-1 whitespace-pre-wrap break-words text-start text-[13.5px] leading-[1.65]">{m.body}</p>}
                {!!m.pictures.length && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {m.pictures.map((p) => (
                      <button key={p} type="button" onClick={() => setBig(pictureUrl(number, p))} aria-label={sv.enlarge} title={sv.enlarge} className="cursor-zoom-in overflow-hidden rounded-[10px] shadow-[0_0_0_1px_rgb(var(--dk-line))] transition-shadow hover:shadow-[0_0_0_2px_rgb(var(--brand))]">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={pictureUrl(number, p)} alt="" loading="lazy" className="block h-[76px] w-[76px] object-cover" />
                      </button>
                    ))}
                  </div>
                )}
                <time className="mt-1.5 block text-[11px] text-dk-muted">{when(m.at)}</time>
              </div>
            </div>
          );
        })}
        <div ref={endRef} />
      </Drawer>

      {held.holding && <HeldSendBar text={heldWords[lang].reply} undo={heldWords[lang].undo} onUndo={() => held.undo()} />}
      {big && (
        <div className="fixed inset-0 z-[95] grid place-items-center bg-black/85 p-4" onMouseDown={() => setBig(null)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={big} alt="" className="max-h-full max-w-full rounded-lg object-contain shadow-2xl" />
        </div>
      )}
    </>
  );
}
