"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { arCount } from "./arCount";
import { brandName, content, type Lang } from "./content";
import { dropUndos, listUndo, offerUndo } from "./undo";
import { DashboardBar } from "./DashboardBar";
import { usePrefs } from "./Prefs";
import { searchMatches } from "./foldText";
import { REMINDER_MAX, cleanReminder, parseList, typedCount, type Reminder } from "./records";
import { cleanLine, visibleLength } from "./safe";
import { hasErrors, RequiredMark, RequiredNote, requiredNote } from "./Required";
import { usePageTitle } from "./pageTitle";
import { EmptyState } from "./dash/EmptyState";
import { storageEventIs } from "./demoSandbox";
import { InfoNote, marketingNotes } from "./dash/InfoNote";


const KEYS = { abandoned: "seen-reminders", repurchase: "seen-repurchase" };
const field =
  "w-full rounded-xl border border-control bg-card px-4 text-sm outline-none transition placeholder:text-muted/70 focus:border-primary focus:ring-2 focus:ring-primary/25";

/* The mock-up's colours for this page (redesign/work-in-progress-dashboard-diwan.html :root): the line, the soft fill, the
   muted text and the brand's tints. Kept in one place so the shared espresso tokens can replace them in one go.
   PARITY: use the shared espresso colour tokens once build-shared lands. */
const tone = {
  line: "border-dk-line",
  soft: "bg-dk-soft",
  muted: "text-muted",
  ink2: "text-dk-ink-2",
};

/* The page's icons, drawn like every Bastah icon: a Dark outline over one pale Lavender tint shape (the mock-up's two-tone
   icons, wip/marketing-pages-support.js P + TT). `tint` is that pale shape; an icon with none is a plain outline. */
const ICONS = {
  /* the repurchase page's own menu icon (an alarm clock), shown in the heading's eyebrow */
  alarm: { tint: <circle cx="12" cy="13" r="8" />, d: "M12 5C16.4183 5 20 8.5817 20 13C20 17.4183 16.4183 21 12 21C7.5817 21 4 17.4183 4 13C4 8.5817 7.5817 5 12 5ZM12 9L12 13L16 13M3 5.0627C4.1606 3.7467 5.5957 2.7013 7.2042 2M21 5.0627C19.8394 3.7467 18.4043 2.7013 16.7958 2M8 19.9282L6.8038 22M16 19.9282L17.1962 22" },
  /* the automatic reminders page is not in the side menu, so its eyebrow shows the mock-up's fallback, a link */
  link: { tint: null, d: "M8.1883 18.4383C7.5084 19.1181 6.5864 19.5 5.625 19.5C4.6636 19.5 3.7416 19.1181 3.0617 18.4383C2.3819 17.7584 2 16.8364 2 15.875C2 14.9136 2.3819 13.9916 3.0617 13.3117L8.1867 8.1867C8.8666 7.5069 9.7886 7.125 10.75 7.125C11.7114 7.125 12.6334 7.5069 13.3133 8.1867C13.9931 8.8666 14.375 9.7886 14.375 10.75C14.375 11.7114 13.9931 12.6334 13.3133 13.3133M15.8117 5.5617C16.4916 4.8819 17.4136 4.5 18.375 4.5C19.3364 4.5 20.2584 4.8819 20.9383 5.5617C21.6181 6.2416 22 7.1636 22 8.125C22 9.0864 21.6181 10.0084 20.9383 10.6883L15.8133 15.8133C15.1334 16.4931 14.2114 16.875 13.25 16.875C12.2886 16.875 11.3666 16.4931 10.6867 15.8133C10.0069 15.1334 9.625 14.2114 9.625 13.25C9.625 12.2886 10.0069 11.3666 10.6867 10.6867" },
  /* empty list: a turning-back arrow (buy again) or a bell (a nudge about a left cart) */
  back: { tint: <circle cx="12" cy="12" r="9" />, d: "M3.2117 10.0593C3.071 10.6966 3 11.3473 3 12C3 16.9706 7.0294 21 12 21C16.9706 21 21 16.9706 21 12C21 7.0294 16.9706 3 12 3C9.5169 3 7.1441 4.0259 5.4432 5.8349M4.2857 3L4.7293 6.105C4.7683 6.3784 5.0216 6.5683 5.295 6.5293L8.4 6.0857" },
  bell: { tint: <path d="M12 3C14.7614 3 17 5.23858 17 8C17 13 19 14 19 15C19 15.5523 18.5523 16 18 16H6C5.44772 16 5 15.5523 5 15C5 14 7 13 7 8C7 5.23858 9.23858 3 12 3Z" />, d: "M12 3C14.7614 3 17 5.23858 17 8C17 13 19 14 19 15C19 15.5523 18.5523 16 18 16H6C5.44772 16 5 15.5523 5 15C5 14 7 13 7 8C7 5.23858 9.23858 3 12 3ZM10.2679 20C10.6252 20.6188 11.2855 21 12 21C12.7145 21 13.3748 20.6188 13.7321 20M21 8C21 6.22 20.4722 4.48 19.4833 3M3 8C3 6.22 3.5278 4.48 4.5167 3" },
  search: { tint: <circle cx="10" cy="10" r="7" />, d: "M17 10C17 13.866 13.866 17 10 17C6.13401 17 3 13.866 3 10C3 6.13401 6.13401 3 10 3C13.866 3 17 6.13401 17 10ZM15 15L21 21" },
  /* the cells: a clock before the time, an envelope or a message bubble before the channel */
  clock: { tint: <circle cx="12" cy="12" r="10" />, d: "M12 6L12 12L17 12M12 2C17.5228 2 22 6.47715 22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2Z" },
  mail: { tint: <rect x="2" y="4" width="20" height="16" rx="3" />, d: "M5 4H19C20.6569 4 22 5.34315 22 7V17C22 18.6569 20.6569 20 19 20H5C3.34315 20 2 18.6569 2 17V7C2 5.34315 3.34315 4 5 4ZM2 7L11.2929 11C11.7154 11.2817 12.2846 11.2817 12.7071 11L22 7" },
  sms: { tint: <path d="M6 3L18 3C19.6569 3 21 4.3431 21 6L21 14C21 15.6569 19.6569 17 18 17L7 17L3 21L3 6C3 4.3431 4.3431 3 6 3Z" />, d: "M6 3L18 3C19.6569 3 21 4.3431 21 6L21 14C21 15.6569 19.6569 17 18 17L7 17L3 21L3 6C3 4.3431 4.3431 3 6 3Z" },
  info: { tint: <circle cx="12" cy="12" r="10" />, d: "M12 2C17.5228 2 22 6.47715 22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2ZM12 12V16M12 8V8.01" },
};
function Icon2({ name, size = 20 }: { name: keyof typeof ICONS; size?: number }) {
  const { tint, d } = ICONS[name];
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="var(--icon-line)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0">
      {tint && <g fill="var(--icon-tint)" stroke="none">{tint}</g>}
      <path d={d} />
    </svg>
  );
}
/* the row buttons' glyphs: one line in the button's own colour, like the mock-up's (pause, play, trash) */
const GLYPH = {
  pause: "M5 5C5 4.447715 5.447715 4 6 4L8 4C8.552285 4 9 4.447715 9 5L9 19C9 19.552285 8.552285 20 8 20L6 20C5.447715 20 5 19.552285 5 19ZM15 5C15 4.447715 15.447715 4 16 4L18 4C18.552285 4 19 4.447715 19 5L19 19C19 19.552285 18.552285 20 18 20L16 20C15.447715 20 15 19.552285 15 19Z",
  play: "M6 6C6 5.2291 6.4431 4.5268 7.1389 4.1949C7.8347 3.8629 8.6593 3.9605 9.2585 4.4456L17.6292 11.2228C17.8638 11.4127 18 11.6983 18 12C18 12.3017 17.8638 12.5873 17.6292 12.7772L9.2585 19.5544C8.6593 20.0395 7.8347 20.1371 7.1389 19.8051C6.4431 19.4732 6 18.7709 6 18Z",
  trash: "M10 2H14M4 7H20M6 7H18V19C18 20.6569 16.6569 22 15 22H9C7.34315 22 6 20.6569 6 19V7ZM10 11L10 18M14 11L14 18",
};
const Glyph = ({ d, size, width = 1.8 }: { d: string; size: number; width?: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0">
    <path d={d} />
  </svg>
);

const copy = {
  en: {
    title: "Automatic reminders",
    /* the heading: a small eyebrow, then the title with its last word in the accent colour */
    eyebrow: "Marketing",
    h1: ["Automatic ", "reminders"],
    newReminder: "New reminder",
    searchPh: "Search for a reminder",
    cols: ["Reminder name", "Cart left for", "Channel", "Discount", "Actions"],
    units: ["hours", "days"],
    channels: ["Email", "SMS"],
    none: "No discount",
    emptyTitle: "No reminders yet",
    emptyHint: "Create a reminder and Bastah sends it by itself when a customer leaves a cart.",
    /* nothing sends these reminders yet (abandoned carts have their own email reminder, sent by hand from the list) */
    soon: "Coming soon",
    soonNote: "Automatic reminders are coming soon: Bastah doesn't send them yet. Reminders you already made stay saved here.",
    noMatch: "No reminders match your search",
    formTitle: "New reminder",
    name: "Reminder name",
    namePh: "For example: First nudge",
    after: "Send after the cart has been left for",
    channel: "Send through",
    discount: "Discount offered (%)",
    discountHint: "Leave at 0 to send the reminder without a discount.",
    create: "Create reminder",
    cancel: "Cancel",
    errName: "Enter a name for the reminder",
    errAmount: "Enter a time above zero",
    errDiscount: "A discount can be 0 to 90",
    on: "Active",
    off: "Paused",
    pause: "Pause",
    resume: "Resume",
    delete: "Delete",
    deleteAsk: "Delete this reminder?",
    deleteYes: "Yes, delete",
    /* the undo note at the bottom (UndoToast.tsx) */
    /* a new reminder's note is its name and its state, as the mock-up's toast (title + "Active") */
    undoAdded: (n: string) => `${n} · Active`,
    undoDeleted: (n: string) => `Reminder “${n}” deleted`,
    undoPaused: (n: string) => `Reminder “${n}” paused`,
    undoResumed: (n: string) => `Reminder “${n}” turned on`,
  },
  ar: {
    title: "التذكيرات التلقائية",
    eyebrow: "التسويق",
    h1: ["التذكيرات ", "التلقائية"],
    newReminder: "تذكير جديد",
    searchPh: "ابحث عن تذكير",
    cols: ["اسم التذكير", "مدة ترك السلة", "قناة الإرسال", "الخصم", "إجراءات"],
    units: ["ساعة", "يوم"],
    channels: ["البريد الإلكتروني", "رسالة نصية"],
    none: "بدون خصم",
    emptyTitle: "لا توجد تذكيرات بعد",
    emptyHint: "أنشئ تذكيرًا وستُرسله بسطة تلقائيًا عندما يترك العميل سلته.",
    soon: "قريبًا",
    soonNote: "التذكيرات التلقائية قريبًا: لا تُرسلها بسطة بعد. التذكيرات التي أنشأتها تبقى محفوظة هنا.",
    noMatch: "لا توجد تذكيرات مطابقة لبحثك",
    formTitle: "تذكير جديد",
    name: "اسم التذكير",
    namePh: "مثال: التذكير الأول",
    after: "أرسل بعد ترك السلة لمدة",
    channel: "قناة الإرسال",
    discount: "الخصم المعروض (%)",
    discountHint: "اتركه 0 لإرسال التذكير بدون خصم.",
    create: "إنشاء التذكير",
    cancel: "إلغاء",
    errName: "أدخل اسمًا للتذكير",
    errAmount: "أدخل مدة أكبر من صفر",
    errDiscount: "الخصم من 0 إلى 90",
    on: "مفعّل",
    off: "متوقف",
    pause: "إيقاف",
    resume: "تفعيل",
    delete: "حذف",
    deleteAsk: "هل تريد حذف هذا التذكير؟",
    deleteYes: "نعم، احذف",
    undoAdded: (n: string) => `${n} · مفعّل`,
    undoDeleted: (n: string) => `حُذف التذكير «${n}»`,
    undoPaused: (n: string) => `أُوقف التذكير «${n}»`,
    undoResumed: (n: string) => `فُعّل التذكير «${n}»`,
  },
};

/* Wording for reminders that bring customers back to buy again. */
const repurchase = {
  en: {
    title: "Repurchase reminders",
    h1: ["Repurchase ", "reminders"],
    cols: ["Reminder name", "Send after delivery", "Channel", "Discount", "Actions"],
    emptyHint: "Create a reminder and Bastah sends it by itself to customers some time after their order is delivered.",
    soonNote: "Repurchase reminders are coming soon: Bastah doesn't send them yet. Reminders you already made stay saved here.",
    after: "Send after the order was delivered by",
  },
  ar: {
    title: "تذكيرات إعادة الشراء",
    h1: ["تذكيرات ", "إعادة الشراء"],
    cols: ["اسم التذكير", "الإرسال بعد التسليم", "قناة الإرسال", "الخصم", "إجراءات"],
    emptyHint: "أنشئ تذكيرًا وستُرسله بسطة تلقائيًا للعملاء بعد فترة من تسليم طلبهم.",
    soonNote: "تذكيرات إعادة الشراء قريبًا: لا تُرسلها بسطة بعد. التذكيرات التي أنشأتها تبقى محفوظة هنا.",
    after: "أرسل بعد تسليم الطلب بمدة",
  },
};

/* What is saved is checked again when it is read: storage can hold old, broken or hand-changed reminders */
function load(key: string): Reminder[] {
  try {
    return parseList(localStorage.getItem(key), cleanReminder);
  } catch {
    return [];
  }
}

/* how long a reminder waits: "1 hour", "3 days"; «ساعة واحدة», «يومان», «3 أيام», «30 يومًا» */
export const waitText = (n: number, unit: number, ar: boolean): string =>
  ar
    ? arCount(n, unit === 0 ? { one: "ساعة واحدة", two: "ساعتان", few: "ساعات", many: "ساعة" } : { one: "يوم واحد", two: "يومان", few: "أيام", many: "يومًا" })
    : `${n} ${unit === 0 ? "hour" : "day"}${n === 1 ? "" : "s"}`;

export function Reminders({ kind = "abandoned" }: { kind?: "abandoned" | "repurchase" }) {
  const { lang } = usePrefs();
  const KEY = KEYS[kind];
  const c = kind === "repurchase" ? { ...copy[lang], ...repurchase[lang] } : copy[lang];
  const m = content[lang].marketing;

  const [list, setList] = useState<Reminder[]>([]);
  const [ready, setReady] = useState(false);
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const [confirm, setConfirm] = useState<number | null>(null);

  const [name, setName] = useState("");
  const [amount, setAmount] = useState("1");
  const [unit, setUnit] = useState<0 | 1>(0);
  const [channel, setChannel] = useState<0 | 1>(0);
  const [discount, setDiscount] = useState("0");
  const [errors, setErrors] = useState<{ name?: string; amount?: string; discount?: string }>({});
  const nameRef = useRef<HTMLInputElement>(null);
  /* the row just added or switched on/off: it flashes orange for 2.4 s so his eye finds it (the mock-up's mp-flash).
     `n` changes on every flash, so the same row flashes again when he switches it twice. */
  const [flash, setFlash] = useState<{ id: number; n: number } | null>(null);
  const tbodyRef = useRef<HTMLTableSectionElement>(null);
  /* the delete question's "Cancel": it takes the focus when the question opens, as in the mock-up, so Enter never deletes */
  const askNoRef = useRef<HTMLButtonElement>(null);
  /* the list as it is now, for an undo (it checks nothing changed since) */
  const listNow = useRef<Reminder[]>([]);
  /* the list as read from storage: not saved back (only a change he makes is), so opening the page on a device with an
     older copy never sends that copy over a newer one */
  const loadedList = useRef<Reminder[] | null>(null);
  useEffect(() => {
    listNow.current = list;
  }, [list]);
  /* only this page can put its list back: its undos go when it closes */
  useEffect(() => () => dropUndos(KEY), [KEY]);
  /** A change to the reminders, saved like any edit (below), with an Undo at the bottom that puts back exactly the
      reminders it changed, unless one of them changed again since */
  const change = (next: Reminder[], label: (l: Lang) => string) => {
    const before = listNow.current;
    listNow.current = next;
    setList(next);
    offerUndo({
      scope: KEY,
      label,
      undo: listUndo({
        before,
        after: next,
        key: (x) => x.id,
        now: () => listNow.current,
        put: (l) => {
          listNow.current = l;
          setList(l);
          setConfirm(null);
        },
      }),
    });
  };

  usePageTitle(`${brandName(lang)} | ${c.title}`);

  useEffect(() => {
    const read = () => {
      const l = load(KEY);
      loadedList.current = l;
      setList(l);
    };
    read();
    setReady(true);
    /* His save was merged with another device's reminders (serverSync.ts mergeStale), or another tab changed them: take
       that list, so this page never writes its older one back over it */
    const onStorage = (e: StorageEvent) => storageEventIs(e, KEY) && read();
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [KEY]);

  useEffect(() => {
    if (!ready || list === loadedList.current) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(list));
    } catch {
      /* storage unavailable */
    }
  }, [list, ready, KEY]);

  useEffect(() => {
    if (!creating) return;
    nameRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setCreating(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [creating]);

  useEffect(() => {
    if (confirm !== null) askNoRef.current?.focus({ preventScroll: true });
  }, [confirm]);

  /* The flash: a fade from a light brand purple back to nothing, played on the row itself (no CSS file needed). A new row is
     also scrolled into the middle of the screen. Skipped when the device asks for less motion. */
  useEffect(() => {
    if (!flash) return;
    const row = tbodyRef.current?.querySelector<HTMLElement>(`tr[data-rem="${flash.id}"]`);
    if (!row) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!calm && row.animate) {
      /* the brand fill (globals.css --brand, Lavender), read here because the keyframes take a whole colour */
      const lit = `color-mix(in srgb, rgb(${getComputedStyle(row).getPropertyValue("--brand").trim()}) 13%, transparent)`;
      row.animate([{ backgroundColor: lit, offset: 0 }, { backgroundColor: lit, offset: 0.45 }, { backgroundColor: "transparent", offset: 1 }], { duration: 2400, easing: "cubic-bezier(.22,1,.36,1)" });
    }
  }, [flash]);
  const flashRow = (id: number, scroll = false) => {
    setFlash((f) => ({ id, n: (f?.n ?? 0) + 1 }));
    if (scroll)
      setTimeout(() => {
        const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        tbodyRef.current?.querySelector(`tr[data-rem="${id}"]`)?.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "center" });
      }, 80);
  };

  const shown = useMemo(() => {
    return list.filter((r) => searchMatches([r.name], query));
  }, [list, query]);

  /* typing in a box clears its own mistake, as in Settings */
  const fixed = (k: keyof typeof errors) => setErrors((x) => (x[k] ? { ...x, [k]: undefined } : x));
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    const amt = Number(amount);
    const disc = Number(discount || 0);
    if (visibleLength(cleanLine(name, REMINDER_MAX.name)) < 2) next.name = c.errName;
    if (!(amt > 0 && amt <= REMINDER_MAX.amount)) next.amount = c.errAmount;
    if (!(disc >= 0 && disc <= REMINDER_MAX.discount)) next.discount = c.errDiscount;
    setErrors(next);
    if (Object.keys(next).length) return;

    const l = listNow.current;
    const id = l.reduce((mx, r) => Math.max(mx, r.id), 0) + 1;
    const made = cleanLine(name, REMINDER_MAX.name);
    change([...l, { id, name: made, amount: Math.floor(amt), unit, channel, discount: Math.floor(disc), active: true }], (x) => copy[x].undoAdded(made));
    setName("");
    setAmount("1");
    setUnit(0);
    setChannel(0);
    setDiscount("0");
    setCreating(false);
    setQuery("");
    flashRow(id, true);
  };
  const toggle = (r: Reminder) => {
    change(listNow.current.map((x) => (x.id === r.id ? { ...x, active: !x.active } : x)), (x) => (r.active ? copy[x].undoPaused : copy[x].undoResumed)(r.name));
    setConfirm(null);
    flashRow(r.id);
  };
  const remove = (r: Reminder) => {
    change(listNow.current.filter((x) => x.id !== r.id), (x) => copy[x].undoDeleted(r.name));
    setConfirm(null);
  };

  /* Nothing sends these reminders yet (owner's decision, 23 Nov 2026): the "New reminder" button stays greyed with a
     "Coming soon" mark wherever the mock-up has it (the heading and the empty list), and the form never opens. The ones a
     merchant already saved stay as they are, and he can still pause or delete them. */
  const newButton = (
    <button type="button" disabled title={c.soon} className="inline-flex shrink-0 cursor-not-allowed items-center gap-2 whitespace-nowrap rounded-full bg-fg/[0.08] px-4 py-[9px] text-[13px] font-semibold text-muted">
      + {c.newReminder}
      <span className="rounded-full bg-dk-tint px-2 py-0.5 text-[11px] font-bold text-dk-brand-ink">{c.soon}</span>
    </button>
  );

  /* the table's cells, as the mock-up's mp-t: soft header, roomy rows, a line between rows only */
  const th = `whitespace-nowrap border-b ${tone.line} ${tone.soft} px-3.5 py-3 text-start text-xs font-medium ${tone.muted}`;
  const td = `border-b ${tone.line} p-3.5 align-middle`;
  /* a paused reminder fades its row, except the buttons, which stay full so he can turn it back on */
  const fade = (on: boolean) => (on ? "" : "opacity-50");

  return (
    <div className="dash min-h-screen bg-page">
      {/* The repurchase page has no tab row in the mock-up (it is in the side menu). The automatic reminders page keeps its
          two tabs (carts, reminders) in the bar for now. PARITY: use Pill (the gliding pill tabs above the heading). */}
      <DashboardBar
        active="marketing"
        subtabs={kind === "repurchase" ? [] : m.tabs}
        subHrefs={kind === "repurchase" ? undefined : ["/marketing/abandoned-carts", "/marketing/reminders"]}
        activeSub={kind === "repurchase" ? 0 : 1}
      />

      <main data-lang-fade className="mx-auto max-w-[1720px] px-5 py-8 md:px-10">
        {/* The heading sits on the page, above the card: the eyebrow with the page's menu icon, the title with its last
            words in the accent colour, the line under it, and the "New reminder" button on the other side.
            PARITY: use PageHead */}
        <span className="inline-flex items-center gap-2 rounded-full bg-dk-tint px-3.5 py-[7px] text-[12.5px] font-semibold leading-none text-dk-brand-ink">
          <Icon2 name={kind === "repurchase" ? "alarm" : "link"} size={15} />
          {c.eyebrow}
        </span>
        <div className="mb-[22px] mt-2.5 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[32px] font-bold leading-[1.2]">
              {c.h1[0]}
              <span className={`text-primary ${lang === "ar" ? "text-[1.12em] [font-family:var(--font-ruqaa),var(--font-sans)]" : "italic [font-family:var(--font-lp-calli),Georgia,serif]"}`}>{c.h1[1]}</span>
              {kind === "repurchase" && <InfoNote title={marketingNotes.repurchase.title[lang]} text={marketingNotes.repurchase[lang]} />}
            </h1>
            <p className={`mt-1.5 max-w-[620px] ${tone.muted}`}>{c.emptyHint}</p>
          </div>
          {newButton}
        </div>

        <section className={`rounded-[18px] border ${tone.line} bg-card p-[18px]`}>
          {/* the "Coming soon" line (owner's decision, 23 Nov 2026), in the mock-up's soft note */}
          <p className={`mb-4 flex items-start gap-2.5 rounded-xl ${tone.soft} px-4 py-3 text-[13px] leading-relaxed ${tone.muted}`}>
            <span className="mt-0.5"><Icon2 name="info" size={18} /></span>
            {c.soonNote}
          </p>

          {/* the search only once there are reminders to search (owner, 16 Dec 2026) */}
          {list.length > 0 && (
          <label className="relative mb-3.5 block">
            <span className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2"><Icon2 name="search" size={20} /></span>
            <input
              type="search"
              autoComplete="off"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={c.searchPh}
              aria-label={c.searchPh}
              className="h-11 w-full rounded-xl border border-control bg-card pe-3 ps-[42px] text-[13.5px] outline-none transition placeholder:text-muted/80 focus:border-primary focus:shadow-[0_0_0_3px_rgb(var(--primary)/.2)]"
            />
          </label>
          )}

          {list.length === 0 ? (
            /* nothing saved yet: the page's icon, a line on what reminders do, and the (coming soon) button */
            <EmptyState icon={<Icon2 name={kind === "repurchase" ? "back" : "bell"} size={48} />} title={c.emptyTitle} hint={c.emptyHint} action={newButton} />
          ) : shown.length === 0 ? (
            <EmptyState compact live icon={<Icon2 name={kind === "repurchase" ? "back" : "bell"} size={32} />} hint={c.noMatch} />
          ) : (
            <div className={`overflow-x-auto rounded-[18px] border ${tone.line}`}>
              <table className="w-full min-w-[680px] border-collapse text-[13px]">
                <thead>
                  <tr>{c.cols.map((h) => <th key={h} className={th}>{h}</th>)}</tr>
                </thead>
                <tbody ref={tbodyRef} className="[&>tr:last-child>td]:border-b-0">
                  {shown.map((r) => (
                    <tr key={r.id} data-rem={r.id} className="transition-colors duration-200 hover:bg-dk-soft">
                      <td className={td}>
                        <div className={`flex flex-wrap items-center gap-2.5 ${fade(r.active)}`}>
                          <b className="text-[13.5px] font-semibold">{r.name}</b>
                          {/* the state as a solid badge beside the name: green when on, grey when paused */}
                          <span className={`whitespace-nowrap rounded-[7px] px-[9px] py-0.5 text-xs font-semibold leading-[18px] ${r.active ? "bg-success-fill text-fg" : "bg-silver text-dk-ink-2"}`}>{r.active ? c.on : c.off}</span>
                        </div>
                      </td>
                      <td className={td}>
                        <span className={`inline-flex items-center gap-2 whitespace-nowrap ${tone.ink2} ${fade(r.active)}`}>
                          <Icon2 name="clock" />
                          <span>{waitText(r.amount, r.unit, lang === "ar")}</span>
                        </span>
                      </td>
                      <td className={td}>
                        <span className={`inline-flex items-center gap-2 whitespace-nowrap ${tone.ink2} ${fade(r.active)}`}>
                          <Icon2 name={r.channel ? "sms" : "mail"} />
                          {c.channels[r.channel]}
                        </span>
                      </td>
                      <td className={td}>
                        <span className={fade(r.active)}>
                          {r.discount ? (
                            <span dir="ltr" className="inline-block rounded-full bg-dk-tint px-2.5 py-[3px] text-xs font-bold text-dk-brand-ink">{r.discount}%</span>
                          ) : (
                            <span className={`text-[12.5px] ${tone.muted}`}>{c.none}</span>
                          )}
                        </span>
                      </td>
                      <td className={td}>
                        {confirm === r.id ? (
                          <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-[#c0362c]">
                            <span>{c.deleteAsk}</span>
                            <button type="button" onClick={() => remove(r)} className="h-8 rounded-full bg-[#c0362c] px-3 text-xs font-semibold text-white">{c.deleteYes}</button>
                            <button type="button" ref={askNoRef} onClick={() => setConfirm(null)} className={`h-8 rounded-full border ${tone.line} px-3 text-xs font-semibold text-fg`}>{c.cancel}</button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            {/* a round orange-outlined pause/turn-on button with its glyph, and a round trash button */}
                            <button type="button" onClick={() => toggle(r)} className="inline-flex h-[34px] items-center gap-1.5 whitespace-nowrap rounded-full border border-primary/55 px-3 text-[12.5px] font-semibold text-primary transition duration-200 hover:bg-ink hover:text-onink dk-press">
                              <Glyph d={r.active ? GLYPH.pause : GLYPH.play} size={14} width={2} />
                              {r.active ? c.pause : c.resume}
                            </button>
                            <button type="button" onClick={() => setConfirm(r.id)} aria-label={c.delete} title={c.delete} className={`grid h-[34px] w-[34px] place-items-center rounded-full border ${tone.line} bg-white text-[#c0362c] transition duration-200 hover:border-transparent hover:bg-[#fbe6e4] hover:text-[#c0362c]`}>
                              <Glyph d={GLYPH.trash} size={16} />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>

      {creating && (
        <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/60 p-4" onMouseDown={(e) => e.target === e.currentTarget && setCreating(false)}>
          <form onSubmit={submit} noValidate role="dialog" aria-modal="true" aria-label={c.formTitle} className="dash my-8 w-full max-w-lg rounded-3xl bg-card p-6 text-fg shadow-2xl ring-1 ring-fg/10">
            <h2 className="text-lg font-bold">{c.formTitle}</h2>
            {hasErrors(errors) && <div className="mt-2"><RequiredNote text={requiredNote[lang]} show /></div>}
            <div className="mt-5 space-y-5">
              <div>
                <label htmlFor="r-name" className="mb-2 block text-sm font-semibold">{c.name}<RequiredMark /></label>
                <input id="r-name" ref={nameRef} value={name} onChange={(e) => (setName(e.target.value), fixed("name"))} placeholder={c.namePh} maxLength={50} aria-required aria-invalid={!!errors.name} className={`${field} h-11`} />
                {errors.name && <p className="mt-1.5 text-xs text-rose-600">{errors.name}</p>}
              </div>
              <div>
                <label htmlFor="r-amount" className="mb-2 block text-sm font-semibold">{c.after}<RequiredMark /></label>
                <div className="flex gap-3">
                  <input id="r-amount" dir="ltr" inputMode="numeric" value={amount} onChange={(e) => (setAmount(typedCount(e.target.value).slice(0, 3)), fixed("amount"))} aria-required aria-invalid={!!errors.amount} className={`${field} h-11 w-28 text-start`} />
                  <select value={unit} onChange={(e) => setUnit(Number(e.target.value) as 0 | 1)} aria-label={c.after} className={`${field} h-11 flex-1`}>
                    {c.units.map((u, i) => <option key={u} value={i}>{u}</option>)}
                  </select>
                </div>
                {errors.amount && <p className="mt-1.5 text-xs text-rose-600">{errors.amount}</p>}
              </div>
              <div>
                <label htmlFor="r-channel" className="mb-2 block text-sm font-semibold">{c.channel}</label>
                <select id="r-channel" value={channel} onChange={(e) => setChannel(Number(e.target.value) as 0 | 1)} className={`${field} h-11`}>
                  {c.channels.map((u, i) => <option key={u} value={i}>{u}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="r-discount" className="mb-2 block text-sm font-semibold">{c.discount}</label>
                <input id="r-discount" dir="ltr" inputMode="numeric" value={discount} onChange={(e) => (setDiscount(typedCount(e.target.value).slice(0, 2)), fixed("discount"))} className={`${field} h-11 text-start`} />
                <p className="mt-1.5 text-xs text-muted">{c.discountHint}</p>
                {errors.discount && <p className="mt-1.5 text-xs text-rose-600">{errors.discount}</p>}
              </div>
            </div>
            <div className="mt-6 flex gap-3">
              <button type="submit" className="h-12 flex-1 rounded-xl bg-ink text-sm font-semibold text-onink transition hover:-translate-y-0.5 hover:bg-deep">{c.create}</button>
              <button type="button" onClick={() => setCreating(false)} className="h-12 rounded-xl border border-fg/20 px-6 text-sm font-semibold transition hover:bg-soft">{c.cancel}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
