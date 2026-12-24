"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { pickPicture } from "@/components/designer/image";
import { imageRules, uploadProblemFor } from "@/components/safe";
import { usePrefs } from "@/components/Prefs";
import { arCount } from "@/components/undo";
import { ChangedMeanwhile } from "@/components/diwan/ChangedMeanwhile";
import { saveFail, saveFailWords } from "@/components/diwan/saveFail";
import { useAskUnsaved, useUnsaved } from "@/components/diwan/useUnsaved";
import { ContactButton } from "@/components/diwan/Contact";
import { ShopAndOwner } from "@/components/diwan/shopBits";
import { jordanDayKey, dateText } from "@/components/jordanTime";
import { area, Badge, Btn, card, field, Loaded, LoadProblem, refusedWords, SaveBtn, send, useApi, useFmt, useStaff, useT } from "@/components/diwan/ui";
import { useSaveState } from "@/components/saveState";
import { StatefulButton } from "@/components/StatefulButton";
import { ChatPaneSkeleton, ChatSkeleton } from "@/components/diwan/skeletons";
import { BACKGROUND, toSignIn } from "@/components/diwan/signInAgain";
import { ticketPicture } from "@/components/diwan/TicketBits";
import { leftAfter, readDraft, saveDraft, sendingNow, sendOnce, type TicketDraft } from "@/components/diwan/ticketDrafts";
import { useTicketStream } from "@/components/ticketStream";
import { CATEGORY, KIND, PRIORITY, PRIORITY_ORDER, STATUS, STATUS_ORDER, systemLine, type TKind, type TPriority, type TStatus } from "@/components/diwan/ticketWords";
import { STAFF_TEXT } from "../limits";

/* what a ticket's picture may be on the server (server/tickets.ts checkPictures): safe.ts imageRules.ticket */
const TICKET_PICTURE_RULE = imageRules.ticket;

/* One ticket (support, bug or idea) as a conversation between Bastah's team and the merchant, drawn as the redesign
   mock-up's thread (html:1324, css html:329-336): his messages in white bubbles on one side, the team's in black ones on
   the other with «10:05 · <name>» under them, internal notes as yellow sticky notes (never sent to him), status lines in
   the middle, all on the soft grey. The newest message is at the bottom and the page opens there; the box to write in sits under the conversation
   like a chat's, with two clearly different modes (a reply he reads, or a note only staff see). Beside it: the store
   (its contact details behind a Contact button) and status / priority / assignee. Opening this page is written to the
   activity log by the server. */

type Msg = { id: string; author: "merchant" | "staff" | "system"; internal: boolean; body: string; at: string; staff: { id: string; name: string } | null; pictures: string[] };
type Ticket = {
  number: number; kind: TKind; category: number; subject: string; status: TStatus; priority: TPriority; assigneeId: string | null; assigneeName?: string | null;
  where: string; created: string; updated: string;
  shop: { accountId: string; name: string; owner: string; storePhone: string; slug: string | null; status: string | null };
  messages: Msg[];
};
type Data = { ticket: Ticket; staff: { id: string; name: string; role: string }[]; me: string };
/** What a list beside the conversation shows of a ticket that can change while it is open */
export type TicketNow = { number: number; status: TStatus; priority: TPriority; updated: string };
type Canned = { title: string; body_en: string; body_ar: string };
type Fields = { status: TStatus; priority: TPriority; assignee: string };

/* The open ticket is live (owner 2026-11-24: like a real chat): a stream from the server says the moment the merchant
   (or another staff member) writes, and it loads again at once (components/ticketStream.ts). It also checks by itself
   every SLOW_MS while the stream is open, and every REFRESH_MS (as before the stream) while it can't be. */
const REFRESH_MS = 3_000;
const SLOW_MS = 30_000;
/** A failed send: no connection (status 0) or the server down is the connection message, anything else the page's own */
const offline = (status: number) => status === 0 || status >= 500;

/** Where Diwan opens a ticket: support tickets under Tickets, bug reports and ideas under Bugs and ideas (they are kept
    as tickets too, for one conversation with replies and statuses, but they are their own thing for the team) */
export const ticketHref = (kind: string, number: number | string) => (kind === "bug" || kind === "idea" ? `/diwan/feedback/${number}` : `/diwan/tickets/${number}`);

/** The ticket page, shared by /diwan/tickets/<n> (support) and /diwan/feedback/<n> (bugs and ideas). A ticket opened
    under the other one moves to its own address, so the sidebar, the back link and the title always match what it is. */
export function TicketChat({ area, number: given, embedded = false, onChanged }: { area: "tickets" | "feedback"; number?: string; embedded?: boolean; onChanged?: (now: TicketNow) => void }) {
  const t = useT();
  const param = String(useParams()?.number ?? "");
  /* the Tickets page's split box (TicketDesk) says which ticket; the bug and idea page reads its own address */
  const number = given ?? param;
  const router = useRouter();
  const readable = /^\d+$/.test(number);
  const s = useApi<Data>(readable ? `/api/diwan/tickets/${number}` : null);
  const kind = s.data?.ticket.kind;
  const wrong = !!kind && (kind === "support") !== (area === "tickets");
  useEffect(() => {
    if (wrong && kind) router.replace(ticketHref(kind, number));
  }, [wrong, kind, number, router]);
  if (wrong) return null;
  /* a wrong or old link: said in words with the way back to the list (an address that is not a number is never asked
     for, so it would otherwise stay on the skeleton) */
  const missing =
    area === "tickets"
      ? { title: t("This ticket doesn't exist or was deleted.", "هذه التذكرة غير موجودة أو حُذفت."), back: { href: "/diwan/tickets", label: t("Back to tickets", "العودة إلى التذاكر") } }
      : { title: t("This bug report or idea doesn't exist or was deleted.", "هذا البلاغ أو الاقتراح غير موجود أو حُذف."), back: { href: "/diwan/feedback", label: t("Back to bugs and ideas", "العودة إلى الأخطاء والأفكار") } };
  if (!readable) return <LoadProblem error="none" missing={missing} />;
  /* a new view per ticket: the composer opens in "Reply" (or on this ticket's own draft), never in the mode the last ticket was left in. Inside
     the split box the loading shape is the conversation's own grey (the list beside it already says it is loading). */
  return (
    <Loaded s={s} skeleton={embedded ? <ChatPaneSkeleton /> : <ChatSkeleton />} missing={missing}>
      {(d) => <TicketView key={d.ticket.number} first={d} embedded={embedded} onChanged={onChanged} />}
    </Loaded>
  );
}

const initial = (name: string) => (name.trim()[0] ?? "?").toUpperCase();
const lockIcon = (
  <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <rect x="5" y="11" width="14" height="10" rx="2" />
    <path d="M8 11V8a4 4 0 0 1 8 0v3" />
  </svg>
);

function TicketView({ first, embedded, onChanged }: { first: Data; embedded: boolean; onChanged?: (now: TicketNow) => void }) {
  const t = useT();
  const f = useFmt();
  /* the ticket as last loaded: the first load, then each quiet refresh */
  const [d, setD] = useState(first);
  const tk = d.ticket;
  /* the list beside it is told each time the ticket changed (a reply, a status, a message of his), never on opening it */
  const told = useRef(`${tk.updated}|${tk.status}|${tk.priority}|${tk.assigneeId}`);
  const tellList = useRef(onChanged);
  useEffect(() => {
    tellList.current = onChanged;
  });
  useEffect(() => {
    const now = `${tk.updated}|${tk.status}|${tk.priority}|${tk.assigneeId}`;
    if (now === told.current) return;
    told.current = now;
    tellList.current?.({ number: tk.number, status: tk.status, priority: tk.priority, updated: tk.updated });
  }, [tk.number, tk.updated, tk.status, tk.priority, tk.assigneeId]);
  const [big, setBig] = useState<string | null>(null);
  const [manage, setManage] = useState(false);
  const askCanned = useAskUnsaved("canned");
  const canned = useApi<{ replies: Canned[] }>("/api/diwan/tickets/canned");
  const back = tk.kind === "support" ? { href: "/diwan/tickets", label: t("All tickets", "كل التذاكر") } : { href: "/diwan/feedback", label: t("Bugs and ideas", "الأخطاء والأفكار") };
  const merchantName = tk.shop.name || tk.shop.owner;
  const scroller = useRef<HTMLDivElement>(null);
  const { lang } = usePrefs();
  /* a message's time of day, in the page's language (its day is on the line above it) */
  const time = (v: string) => dateText(v, lang, "time2");

  /* Status, priority and assignee show the new choice at once; the server's answer then confirms it (the ticket is
     loaded again) or puts it back with a message. */
  const [pending, setPending] = useState<Partial<Fields>>({});
  const [saving, setSaving] = useState<keyof Fields | null>(null);
  const savingRef = useRef<keyof Fields | null>(null);
  const [saved, setSaved] = useState<keyof Fields | null>(null);
  const [err, setErr] = useState("");
  const shown: Fields = { status: pending.status ?? tk.status, priority: pending.priority ?? tk.priority, assignee: pending.assignee ?? tk.assigneeId ?? "" };

  /* Loads the ticket again without a loading screen: after each change, and each time the live stream (or its fallback
     check) says it changed while the tab is in view, so a message the merchant (or another staff member) writes shows up here without reopening the ticket. A
     failed load says nothing and the next one tries again; only the newest answer is used. The loaded ticket holds
     the saved choices, so the waiting values go, except the one still being saved. */
  const asked = useRef(0);
  const refresh = useCallback(async () => {
    const n = ++asked.current;
    try {
      /* a load the page makes by itself, not something the staff member did: it does not keep the session from
         ending after 60 minutes with nothing done (server/staff.ts staffFromToken) */
      const r = await fetch(`/api/diwan/tickets/${first.ticket.number}`, { credentials: "same-origin", cache: "no-store", headers: BACKGROUND });
      if (r.status === 401) {
        toSignIn();
        return;
      }
      const j = r.ok ? await r.json() : null;
      if (n !== asked.current || !j?.ticket) return;
      setD(j as Data);
      setPending((p) => {
        const k = savingRef.current;
        return k && p[k] !== undefined ? { [k]: p[k] } : {};
      });
    } catch {
      /* no connection: the next refresh tries again */
    }
  }, [first.ticket.number]);
  useTicketStream(`/api/diwan/tickets/${first.ticket.number}/events`, () => void refresh(), { fastMs: REFRESH_MS, slowMs: SLOW_MS });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setBig(null);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  /* The conversation opens on what the merchant wrote last (or, with nothing from him, the newest real message), near
     the top of the box, so his problem is in view and not a run of status lines. After that it follows each new message,
     but only while it is scrolled to the bottom: someone who scrolled up to read is left where he is. */
  const atBottom = useRef(true);
  const opened = useRef(false);
  const onScroll = () => {
    const el = scroller.current;
    if (el) atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  };
  const real = tk.messages.filter((m) => m.author !== "system");
  const focusId = ([...real].reverse().find((m) => m.author === "merchant") ?? real[real.length - 1])?.id ?? null;
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    if (!opened.current) {
      opened.current = true;
      const target = focusId ? el.querySelector<HTMLElement>(`[data-msg="${CSS.escape(focusId)}"]`) : null;
      el.scrollTop = target ? Math.max(0, target.offsetTop - 16) : el.scrollHeight;
      onScroll();
      return;
    }
    if (atBottom.current) el.scrollTop = el.scrollHeight;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tk.messages.length]);
  /* the runs of status lines opened to show each change (by the id of their first line) */
  const [openRuns, setOpenRuns] = useState<Set<string>>(() => new Set());

  const change = async (k: keyof Fields, v: string): Promise<boolean> => {
    setPending((p) => ({ ...p, [k]: v }));
    savingRef.current = k;
    setSaving(k);
    setSaved(null);
    setErr("");
    let r: Awaited<ReturnType<typeof send>> = { ok: false, status: 0, data: null };
    try {
      r = await send(`/api/diwan/tickets/${tk.number}`, "PATCH", k === "assignee" ? { assignee: v || null } : { [k]: v });
    } finally {
      savingRef.current = null;
      setSaving(null);
    }
    if (!r.ok || r.data?.result !== "ok") {
      /* back to what is really saved */
      setPending((p) => ({ ...p, [k]: undefined }));
      setErr(
        refusedWords(t, r) ??
          (offline(r.status) || r.ok
            ? t("It could not be saved. Check the connection and try again.", "تعذّر الحفظ. تحقّق من الاتصال وحاول مرة أخرى.")
            : t("The change was not saved. Try again.", "لم يُحفظ التغيير. حاول مجددًا.")),
      );
    } else {
      setSaved(k);
      setTimeout(() => setSaved((x) => (x === k ? null : x)), 2000);
    }
    void refresh();
    return r.ok && r.data?.result === "ok";
  };
  /* «إغلاق التذكرة» in the conversation's header (html:1324, 1455): the same status change as the list, closed; the
     note «أُغلقت التذكرة» shows for a moment (the merchant is told by the server, as with the list) */
  const [details, setDetails] = useState(false);
  const [closedNote, setClosedNote] = useState(false);
  const closeTicket = async () => {
    if (await change("status", "closed")) {
      setClosedNote(true);
      setTimeout(() => setClosedNote(false), 2400);
    }
  };

  const label = "mb-1 flex items-center justify-between text-xs font-medium text-muted";
  const savedMark = (k: keyof Fields) =>
    saving === k ? <span>{t("Saving…", "جارٍ الحفظ…")}</span> : saved === k ? <span className="text-success">{t("Saved", "حُفظ")}</span> : null;

  /* one status line (a change of status, priority or assignee) */
  const sysLine = (m: Msg) => (
    <p key={m.id} className="mx-auto w-fit max-w-[90%] rounded-full bg-fg/[0.05] px-3 py-1 text-center text-xs text-muted">
      {systemLine(m.body, t)}
      {/* the name and the time each in their own direction, so "Local dev" and "04:54 م" don't swap places in Arabic */}
      {m.staff && <> · <bdi>{m.staff.name}</bdi></>} · <bdi className="whitespace-nowrap">{time(m.at)}</bdi>
      {m.internal && <span className="ms-1">({t("staff only", "للفريق فقط")})</span>}
    </p>
  );
  /* the conversation, with a line for each new day. Status lines one after another (on one day) fold into one compact
     "N changes" line that opens to show them; a single one shows as it is. */
  let lastDay = "";
  const items: React.ReactNode[] = [];
  const msgs = tk.messages;
  for (let i = 0; i < msgs.length; i++) {
    const m = msgs[i];
    const day = jordanDayKey(new Date(m.at).getTime());
    if (day !== lastDay)
      items.push(
        <div key={`day-${m.id}`} className="my-2 flex items-center gap-3 text-[11px] font-semibold text-muted">
          <span className="h-px flex-1 bg-fg/10" />
          {f.date(m.at)}
          <span className="h-px flex-1 bg-fg/10" />
        </div>,
      );
    lastDay = day;
    if (m.author === "system") {
      const run = [m];
      while (i + 1 < msgs.length && msgs[i + 1].author === "system" && jordanDayKey(new Date(msgs[i + 1].at).getTime()) === day) run.push(msgs[++i]);
      if (run.length === 1) {
        items.push(sysLine(m));
        continue;
      }
      const open = openRuns.has(m.id);
      const runFrom = time(run[0].at);
      const runTo = time(run[run.length - 1].at);
      const toggle = () =>
        setOpenRuns((x) => {
          const n = new Set(x);
          if (n.has(m.id)) n.delete(m.id);
          else n.add(m.id);
          return n;
        });
      items.push(
        <div key={`run-${m.id}`} className="space-y-1.5">
          <button
            type="button"
            onClick={toggle}
            aria-expanded={open}
            className="mx-auto flex w-fit items-center gap-1.5 rounded-full bg-fg/[0.05] px-3 py-1 text-xs font-medium text-muted transition hover:bg-fg/[0.09] hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {t(`${f.num(run.length)} changes`, arCount(run.length, { one: "تغيير واحد", two: "تغييران", few: "تغييرات", many: "تغييرًا" }))}
            {/* one time when the run began and ended in the same minute; a range only when they differ. Each time is
                isolated (bdi) so "07:08 م" keeps its own order inside the range. */}
            <span className="opacity-70">
              ·{" "}
              {runFrom === runTo ? (
                <bdi>{runFrom}</bdi>
              ) : (
                <>
                  <bdi>{runFrom}</bdi> - <bdi>{runTo}</bdi>
                </>
              )}
            </span>
            <svg aria-hidden viewBox="0 0 24 24" className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>
          </button>
          {open && run.map(sysLine)}
        </div>,
      );
      continue;
    }
    const staffSide = m.author === "staff";
    const who = staffSide ? m.staff?.name ?? t("Bastah team", "فريق بسطة") : merchantName;
    /* The mock-up's bubbles (css html:330-332): the merchant's white with a thin line at the start, the team's black at
       the end; they pop in. The time sits under the words, with the team member's name after it («10:05 · Zaid»); the
       merchant's name is in the conversation's header, so his bubbles carry only the time. An internal note is the
       yellow sticky note in the middle (html:336, app/globals.css), never a bubble. */
    const bubble = m.internal
      ? "diwan-note self-center max-w-[80%] !px-3.5 !py-2.5"
      : staffSide
        ? "diwan-pop self-end max-w-[72%] rounded-[18px] border border-dk-ink bg-dk-ink text-white"
        : "diwan-pop self-start max-w-[72%] rounded-[18px] border border-dk-line bg-white";
    items.push(
      <div key={m.id} data-msg={m.id} className="flex flex-col">
        <div className={`min-w-0 px-3.5 py-2.5 ${bubble}`}>
          {m.internal && (
            <p className="mb-1 flex items-center gap-1.5 text-[11px] font-bold text-amber-800">
              {lockIcon}
              {t(`Internal note · ${who}`, `ملاحظة داخلية · ${who}`)}
            </p>
          )}
          {m.body && <p dir="auto" className="whitespace-pre-wrap break-words text-start text-[14px]">{m.body}</p>}
          {!!m.pictures.length && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {m.pictures.map((p) => (
                <button key={p} type="button" onClick={() => setBig(ticketPicture(tk.number, p))} title={t("Open the picture", "فتح الصورة")} aria-label={t("Open the picture", "فتح الصورة")} className="overflow-hidden rounded-lg ring-1 ring-fg/15 transition hover:ring-primary">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={ticketPicture(tk.number, p)} alt="" loading="lazy" className="h-20 w-20 object-cover" />
                </button>
              ))}
            </div>
          )}
          <small className="mt-1 block text-[11px] opacity-60">
            <bdi className="whitespace-nowrap">{time(m.at)}</bdi>
            {staffSide && !m.internal && <> · <bdi>{who}</bdi></>}
          </small>
        </div>
      </div>,
    );
  }

  /* the conversation itself, on the mock-up's soft grey (css html:329) */
  const thread = (cls: string) => (
    <div ref={scroller} onScroll={onScroll} className={`diwan-scroll relative flex flex-col gap-3 overflow-y-auto bg-dk-soft px-4 py-5 sm:px-5 ${cls}`}>
      {tk.where && (
        <p className="rounded-xl bg-white px-3 py-2 text-xs ring-1 ring-dk-line">
          <span className="font-semibold">{t("Where in the designer: ", "المكان في المصمم: ")}</span>
          {tk.where}
        </p>
      )}
      {items}
    </div>
  );
  const composer = (
    <Composer
      number={tk.number}
      merchant={merchantName}
      canned={canned.data?.replies ?? []}
      manage={manage}
      onManage={() => askCanned(() => setManage((v) => !v))}
      onSent={() => {
        /* his own message is shown at the bottom, wherever he had scrolled */
        atBottom.current = true;
        void refresh();
      }}
    />
  );
  const cannedBox = manage && canned.data && (
    <section className={embedded ? "border-t border-dk-line p-4" : card}>
      <h2 className="mb-3 font-bold">{t("Ready answers", "الردود الجاهزة")}</h2>
      <CannedEditor initial={canned.data.replies} onSaved={canned.reload} />
    </section>
  );
  /* status, priority and who it is assigned to (app extras the mock-up doesn't draw) */
  // PARITY: use <Gooey> for these three lists once build-shared-2026-12-13 has it
  const selects = (
    <>
      <div>
        <label className={label} htmlFor="st">
          {t("Status", "الحالة")} {savedMark("status")}
        </label>
        <select id="st" className={field} value={shown.status} disabled={!!saving} onChange={(e) => void change("status", e.target.value)}>
          {STATUS_ORDER.map((x) => <option key={x} value={x}>{t(STATUS[x].en, STATUS[x].ar)}</option>)}
        </select>
        <p className="mt-1 text-xs text-muted">{t("Solved or closed tells the merchant.", "عند الحل أو الإغلاق يصل إشعار للتاجر.")}</p>
      </div>
      <div>
        <label className={label} htmlFor="pr">
          {t("Priority", "الأولوية")} {savedMark("priority")}
        </label>
        <select id="pr" className={field} value={shown.priority} disabled={!!saving} onChange={(e) => void change("priority", e.target.value)}>
          {PRIORITY_ORDER.map((x) => <option key={x} value={x}>{t(PRIORITY[x].en, PRIORITY[x].ar)}</option>)}
        </select>
      </div>
      <div>
        <label className={label} htmlFor="as">
          {t("Assigned to", "مسندة إلى")} {savedMark("assignee")}
        </label>
        <select id="as" className={field} value={shown.assignee} disabled={!!saving} onChange={(e) => void change("assignee", e.target.value)}>
          <option value="">{t("No one", "لا أحد")}</option>
          {/* a member who can't sign in any more still has it: shown so, never as "No one" */}
          {shown.assignee && !d.staff.some((x) => x.id === shown.assignee) && <option value={shown.assignee}>{(shown.assignee === tk.assigneeId && tk.assigneeName) || "-"} ({t("no access", "بلا دخول")})</option>}
          {d.staff.map((x) => <option key={x.id} value={x.id}>{x.name}{x.id === d.me ? t(" (me)", " (أنا)") : ""}</option>)}
        </select>
        {shown.assignee !== d.me && (
          <button type="button" disabled={!!saving} onClick={() => void change("assignee", d.me)} className="mt-1 text-xs font-semibold text-primary hover:underline">
            {t("Assign to me", "أسندها إليّ")}
          </button>
        )}
      </div>
    </>
  );
  const bigPicture = big && createPortal(
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/85 p-4" onClick={() => setBig(null)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={big} alt="" className="max-h-full max-w-full rounded-lg object-contain shadow-2xl" />
    </div>,
    document.body,
  );

  /* Inside the Tickets page's split box (the mock-up's .thread, html:1324): a header with the store's initial on the dark
     tile, the store, «#n · subject» and «إغلاق التذكرة», then the conversation and the one-line reply. The app's extras
     (the store's contact, status, priority, assignee) fold away under «التفاصيل», so the box reads like the mock-up. */
  if (embedded)
    return (
      <div className="flex min-h-0 flex-1 flex-col" aria-label={t("Conversation", "المحادثة")}>
        <header className="flex flex-wrap items-center gap-2.5 border-b border-dk-line px-[18px] py-3.5">
          <span aria-hidden className="grid h-7 w-7 shrink-0 place-items-center rounded-[8px] bg-dk-ink text-[13px] font-bold text-white">
            {initial(merchantName)}
          </span>
          {/* on a phone the buttons go under the name when beside it they would leave it no room */}
          <div className="min-w-[8rem] flex-1">
            <b dir="auto" className="block truncate">{merchantName}</b>
            <div className="truncate text-[12px] text-dk-muted">
              <span dir="ltr">#{tk.number}</span> · <bdi>{tk.subject}</bdi>
            </div>
          </div>
          {closedNote && (
            // PARITY: use the shared corner toast once build-shared-2026-12-13 has it
            <span role="status" className="text-[12px] font-semibold text-dk-good">{t("Ticket closed", "أُغلقت التذكرة")}</span>
          )}
          <button
            type="button"
            aria-expanded={details}
            onClick={() => setDetails((v) => !v)}
            className={`dk-btn dk-btn--sm ${details ? "dk-btn--ink" : "dk-btn--ghost"}`}
          >
            {t("Details", "التفاصيل")}
          </button>
          {shown.status !== "closed" && (
            <button type="button" disabled={!!saving} onClick={() => void closeTicket()} className="dk-btn dk-btn--ghost dk-btn--sm">
              {t("Close ticket", "إغلاق التذكرة")}
            </button>
          )}
        </header>
        {err && <p role="alert" className="border-b border-dk-line px-[18px] py-2 text-xs text-red-600">{err}</p>}
        {details && (
          <div className="border-b border-dk-line px-[18px] py-3.5">
            <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-[13px]">
              <ShopAndOwner id={tk.shop.accountId} shop={tk.shop.name} owner={tk.shop.owner} />
              {tk.shop.status === "suspended" && <Badge tone="red">{t("Suspended", "موقوف")}</Badge>}
              <Badge tone={PRIORITY[shown.priority].tone}>{t(PRIORITY[shown.priority].en, PRIORITY[shown.priority].ar)}</Badge>
              <Badge>{t(CATEGORY[tk.category]?.en ?? "Other", CATEGORY[tk.category]?.ar ?? "أخرى")}</Badge>
              <span className="text-xs text-dk-muted">{t("Opened", "فُتحت")} {f.dateTime(tk.created)}</span>
              <ContactButton shopId={tk.shop.accountId} info={{ owner: tk.shop.owner, storePhone: tk.shop.storePhone }} className="ms-auto" />
            </div>
            <div className="grid gap-3 sm:grid-cols-3">{selects}</div>
          </div>
        )}
        {thread("min-h-[300px] flex-1 max-[1099px]:max-h-[470px]")}
        {composer}
        {cannedBox}
        {bigPicture}
      </div>
    );

  return (
    <div>
      <Link href={back.href} className="text-sm font-medium text-primary hover:underline"><span aria-hidden className="inline-block rtl:-scale-x-100">←</span> {back.label}</Link>
      <div className="mb-5 mt-2 flex flex-wrap items-start gap-3">
        {/* what it is and its number: "Ticket #1001", "Bug report #1003", "Idea #1004" */}
        <span className="mt-0.5 whitespace-nowrap rounded-xl bg-primary/10 px-3 py-1.5 text-lg font-extrabold text-primary ring-1 ring-primary/25">
          {tk.kind === "bug" ? t("Bug report", "بلاغ خطأ") : tk.kind === "idea" ? t("Idea", "فكرة") : t("Ticket", "تذكرة")} <span dir="ltr" className="font-mono">#{tk.number}</span>
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="break-words text-2xl font-bold">{tk.subject}</h1>
          <div className="mt-2 flex flex-wrap gap-2">
            <Badge tone={KIND[tk.kind].tone}>{t(KIND[tk.kind].en, KIND[tk.kind].ar)}</Badge>
            <Badge tone={STATUS[shown.status].tone}>{t(STATUS[shown.status].en, STATUS[shown.status].ar)}</Badge>
            <Badge tone={PRIORITY[shown.priority].tone}>{t(PRIORITY[shown.priority].en, PRIORITY[shown.priority].ar)}</Badge>
            <Badge>{t(CATEGORY[tk.category]?.en ?? "Other", CATEGORY[tk.category]?.ar ?? "أخرى")}</Badge>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="min-w-0 space-y-4">
          <section className={`${card} flex h-[calc(100dvh-14rem)] min-h-[32rem] flex-col overflow-hidden !p-0`} aria-label={t("Conversation", "المحادثة")}>
            {thread("flex-1")}
            {composer}
          </section>
          {cannedBox}
        </div>

        <aside className="space-y-4">
          <section className={card}>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">{t("Store", "المتجر")}</p>
            <ShopAndOwner id={tk.shop.accountId} shop={tk.shop.name} owner={tk.shop.owner} className="mt-1 text-lg" />
            {tk.shop.status === "suspended" && <div className="mt-2"><Badge tone="red">{t("Suspended", "موقوف")}</Badge></div>}
            <p className="mt-3 text-xs text-muted">{t("Opened", "فُتحت")} {f.dateTime(tk.created)} · {t("last activity", "آخر نشاط")} {f.ago(tk.updated)}</p>
            <ContactButton shopId={tk.shop.accountId} info={{ owner: tk.shop.owner, storePhone: tk.shop.storePhone }} className="mt-3" />
          </section>

          <section className={`${card} space-y-3`}>
            {selects}
            {err && <p role="alert" className="text-xs text-red-600">{err}</p>}
          </section>
        </aside>
      </div>
      {bigPicture}
    </div>
  );
}

/* ---------------- the box to write in, with ready answers ---------------- */

/* Two modes that can't be mistaken for each other: a reply to the merchant (he reads it and is told) in the page's own
   colours, and an internal note all in sticky-note yellow with a lock and a line that says he is not told. The mode stays
   after sending, but each ticket opens in Reply (the view is new per ticket), or on the draft left on it, in the mode it
   was written in. */
function Composer({ number, canned, manage, onManage, onSent }: { number: number; merchant: string; canned: Canned[]; manage: boolean; onManage: () => void; onSent: () => void }) {
  const t = useT();
  /* what was typed here before another ticket was opened, in the mode it was typed in (ticketDrafts.ts) */
  const who = useStaff()?.email ?? "";
  const [draft] = useState(() => readDraft(who, number));
  const [mode, setMode] = useState<"reply" | "note">(draft.note ? "note" : "reply");
  const [text, setText] = useState(draft.text);
  const [pics, setPics] = useState<string[]>(draft.pics);
  /* pictures still being read: Send waits for them, so a reply never goes without them */
  const [reading, setReading] = useState(0);
  /* why a picked picture was not added (too many, too big, a kind the server refuses): said, never dropped quietly */
  const [picNote, setPicNote] = useState("");
  const [busy, setBusy] = useState(() => !!sendingNow(number));
  const [err, setErr] = useState("");
  /* the box as it is now, for a send that ends after it changed */
  const inBox = useRef<TicketDraft>(draft);
  useEffect(() => {
    inBox.current = { text, note: mode === "note", pics };
    saveDraft(who, number, inBox.current);
  }, [who, number, text, mode, pics]);
  const shown = useRef(false);
  useEffect(() => {
    shown.current = true;
    /* opened again while its reply is still on its way: the box waits for it, then holds what is left */
    const going = sendingNow(number);
    if (going)
      void going.catch(() => false).then(() => {
        if (!shown.current) return;
        const left = readDraft(who, number);
        setText(left.text);
        setPics(left.pics);
        setBusy(false);
      });
    return () => {
      shown.current = false;
    };
  }, [who, number]);
  /* "Save note" shows the note reaching the server (StatefulButton.tsx); a reply to the merchant is a send, not a save */
  const noteSave = useSaveState();
  const fileRef = useRef<HTMLInputElement>(null);
  const note = mode === "note";

  const insert = (v: string) => {
    const [i, lang] = v.split(":");
    const c = canned[Number(i)];
    if (!c) return;
    const body = lang === "ar" ? c.body_ar || c.body_en : c.body_en || c.body_ar;
    setText((x) => (x.trim() ? `${x.trimEnd()}\n\n${body}` : body));
  };

  const add = async (files: FileList | null) => {
    if (!files) return;
    const all = Array.from(files);
    const list = all.slice(0, Math.max(0, 5 - pics.length - reading));
    setPicNote(all.length > list.length ? t("A message has up to 5 pictures: the rest were not added.", "للرسالة 5 صور على الأكثر: لم تُضف البقية.") : "");
    if (!list.length) return;
    setReading((n) => n + list.length);
    const picked = await Promise.all(list.map((f) => pickPicture(f, TICKET_PICTURE_RULE, 1600, "image/jpeg", 0.78)));
    setReading((n) => Math.max(0, n - list.length));
    const read: string[] = [];
    for (const p of picked) {
      if ("url" in p && /^data:image\/(jpeg|png|webp);/.test(p.url)) read.push(p.url);
      else setPicNote(uploadProblemFor("problem" in p ? p.problem : "type", TICKET_PICTURE_RULE, t("en", "ar") as "en" | "ar"));
    }
    /* another ticket was opened meanwhile: they join this ticket's draft */
    if (!shown.current) {
      const d = readDraft(who, number);
      return saveDraft(who, number, { ...d, pics: [...d.pics, ...read].slice(0, 5) });
    }
    setPics((p) => [...p, ...read].slice(0, 5));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() && !pics.length) return;
    if (reading > 0) return setErr(t("Pictures are still loading. Send again in a moment.", "ما زالت الصور قيد التحميل. أرسل مرة أخرى بعد لحظة."));
    const sent: TicketDraft = { text, note, pics };
    const what = { body: text, internal: note, pictures: pics };
    let r: Awaited<ReturnType<typeof send>> = { ok: false, status: 0, data: null };
    /* one at a time (Enter held down, or pressed again before the box is locked) */
    const going = sendOnce(number, async () => {
      r = await send(`/api/diwan/tickets/${number}/reply`, "POST", what);
      const ok = r.ok && r.data?.result === "ok";
      /* only what was sent goes from the draft, also when another ticket is open by now */
      if (ok) saveDraft(who, number, leftAfter(shown.current ? inBox.current : readDraft(who, number), sent));
      return ok;
    });
    if (!going) return;
    setBusy(true);
    if (note) noteSave.start();
    setErr("");
    try {
      await going;
    } finally {
      setBusy(false);
    }
    if (note) noteSave.finish(r.ok && r.data?.result === "ok");
    /* not sent: the text and pictures stay, to send again */
    if (!r.ok || r.data?.result !== "ok")
      return setErr(
        r.data?.field === "pictures"
          ? t("One of the pictures could not be sent. Remove it and try again.", "تعذّر إرسال إحدى الصور. احذفها وحاول مرة أخرى.")
          : offline(r.status) || r.ok
            ? note
              ? t("It could not be saved. Check the connection and try again.", "تعذّر الحفظ. تحقّق من الاتصال وحاول مرة أخرى.")
              : t("It could not be sent. Check the connection and try again.", "تعذّر الإرسال. تحقّق من الاتصال وحاول مرة أخرى.")
            : t("It was not sent. Try again.", "لم يُرسل. حاول مرة أخرى."),
      );
    const left = leftAfter(inBox.current, sent);
    setText(left.text);
    setPics(left.pics);
    if (!left.pics.length) setPicNote("");
    onSent();
  };

  /* the field grows with the text (up to about six lines) and shrinks back after sending; a single line stays a pill */
  const box = useRef<HTMLTextAreaElement>(null);
  const [tall, setTall] = useState(false);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    const h = Math.min(el.scrollHeight, 160);
    el.style.height = `${h}px`;
    setTall(h > 44);
  }, [text, mode]);

  const ibtn = (on = false) =>
    `relative grid h-[38px] w-[38px] shrink-0 place-items-center rounded-full border transition-colors focus-within:ring-2 focus-within:ring-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50 ${
      on ? "border-amber-500 bg-[#fff6c9] text-amber-900" : "border-dk-line bg-white text-dk-muted hover:border-brand hover:text-dk-ink"
    }`;

  /* The mock-up's composer (html:1324, css html:333-334): one pill «اكتب ردًا واضغط إرسال…» and a black «إرسال»; Enter
     sends, Shift+Enter starts a new line. The app's extras sit before it as small round buttons: the internal-note lock
     (the field turns sticky-note yellow and the button «حفظ الملاحظة», so a note can't be mistaken for a reply), ready
     answers and pictures. */
  return (
    <form onSubmit={submit} className={`border-t border-dk-line p-3 transition-colors ${note ? "bg-[#fffbe6]" : "bg-white"}`}>
      {note && (
        <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-amber-900">
          {lockIcon}
          {t("Internal note: only Bastah staff see it. The merchant is not told.", "ملاحظة داخلية: لا يراها إلا فريق بسطة. لا يُبلَّغ التاجر.")}
        </p>
      )}
      {!!pics.length && (
        <div className="mb-2 flex flex-wrap gap-2">
          {pics.map((p, i) => (
            <span key={i} className="relative h-14 w-14 overflow-hidden rounded-lg ring-1 ring-dk-line">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p} alt="" className="h-full w-full object-cover" />
              <button type="button" disabled={busy} onClick={() => setPics((l) => l.filter((_, j) => j !== i))} className="absolute end-0.5 top-0.5 grid h-5 w-5 place-items-center rounded-full bg-black/60 text-xs text-white" aria-label={t("Remove", "إزالة")}>×</button>
            </span>
          ))}
        </div>
      )}
      {picNote && <p className="mb-2 text-xs text-amber-700">{picNote}</p>}
      {err && <p role="alert" className="mb-2 text-xs text-red-600">{err}</p>}
      <div className="flex items-end gap-2">
        <button
          type="button"
          aria-pressed={note}
          disabled={busy}
          onClick={() => setMode(note ? "reply" : "note")}
          title={note ? t("Back to a reply to the merchant", "العودة إلى الرد على التاجر") : t("Internal note (only staff)", "ملاحظة داخلية (للفريق فقط)")}
          aria-label={t("Internal note (only staff)", "ملاحظة داخلية (للفريق فقط)")}
          className={ibtn(note)}
        >
          {lockIcon}
        </button>
        {!note && (
          /* ready answers: the round button opens the list (a native one laid over it, for the keyboard and screen
             readers); its last row opens the editor of the ready answers */
          // PARITY: use <Gooey> for the ready answers once build-shared-2026-12-13 has it
          <span className={ibtn(manage)} title={t("Ready answers", "الردود الجاهزة")}>
            <svg aria-hidden viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 5h14v10H9l-4 4V5Z" />
              <path d="M9 9h6M9 12h4" />
            </svg>
            <select
              className="absolute inset-0 cursor-pointer opacity-0"
              value=""
              disabled={busy}
              onChange={(e) => (e.target.value === "manage" ? onManage() : insert(e.target.value))}
              aria-label={t("Insert a ready answer", "إدراج رد جاهز")}
            >
              <option value="">{canned.length ? t("Insert a ready answer…", "إدراج رد جاهز…") : t("No ready answers yet", "لا توجد ردود جاهزة بعد")}</option>
              {canned.flatMap((c, i) => [
                c.body_en ? <option key={`${i}en`} value={`${i}:en`}>{c.title} (English)</option> : null,
                c.body_ar ? <option key={`${i}ar`} value={`${i}:ar`}>{c.title} (العربية)</option> : null,
              ])}
              <option value="manage">{manage ? t("Hide ready answers", "إخفاء الردود الجاهزة") : t("Manage ready answers…", "إدارة الردود الجاهزة…")}</option>
            </select>
          </span>
        )}
        <button
          type="button"
          className={ibtn()}
          disabled={busy || pics.length + reading >= 5}
          onClick={() => fileRef.current?.click()}
          title={t(`Add a picture (${pics.length}/5)`, `إضافة صورة (${pics.length}/5)`)}
          aria-label={t(`Add a picture (${pics.length}/5)`, `إضافة صورة (${pics.length}/5)`)}
        >
          <svg aria-hidden viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3.5" y="5" width="17" height="14" rx="2.5" />
            <circle cx="9" cy="10" r="1.6" />
            <path d="m4 17 5-4.5 4 3.5 2.5-2 4.5 3.5" />
          </svg>
        </button>
        <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" multiple hidden onChange={(e) => { void add(e.target.files); e.target.value = ""; }} />
        <textarea
          ref={box}
          rows={1}
          dir="auto"
          value={text}
          readOnly={busy}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              /* Enter held down sends once, never once per repeat */
              if (!e.repeat && !busy) e.currentTarget.form?.requestSubmit();
            }
          }}
          maxLength={STAFF_TEXT.ticketReply}
          aria-label={note ? t("Internal note", "ملاحظة داخلية") : t("Reply to merchant", "الرد على التاجر")}
          placeholder={note ? t("Write a note for the team…", "اكتب ملاحظة للفريق…") : t("Write a reply and press Send…", "اكتب ردًا واضغط إرسال…")}
          className={`min-h-[38px] min-w-0 flex-1 resize-none border px-3.5 py-[8px] text-[14px] leading-[1.45] outline-none transition-[border-color,box-shadow,border-radius] placeholder:text-dk-muted focus:border-primary focus:shadow-[0_0_0_3px_rgb(var(--brand)/.2)] ${
            tall ? "rounded-[18px]" : "rounded-full"
          } ${note ? "border-amber-400 bg-[#fff6c9] text-[#5c4a00]" : "border-dk-line bg-white"}`}
        />
        {note ? (
          <StatefulButton
            type="submit"
            state={noteSave.state}
            /* not faded while it says "Saved" (the box is empty by then) */
            disabled={busy || (!text.trim() && !pics.length && noteSave.state === "idle")}
            className="inline-flex h-[38px] shrink-0 items-center gap-2 rounded-full bg-amber-500 px-4 text-[13px] font-semibold text-amber-950 transition-colors hover:bg-amber-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <span className="inline-flex items-center gap-2">
              {lockIcon}
              {t("Save note", "حفظ الملاحظة")}
            </span>
          </StatefulButton>
        ) : (
          <button type="submit" className="dk-btn dk-btn--ink h-[38px] shrink-0" disabled={busy || (!text.trim() && !pics.length)}>
            {busy ? t("Sending…", "جارٍ الإرسال…") : t("Send", "إرسال")}
          </button>
        )}
      </div>
    </form>
  );
}

function CannedEditor({ initial, onSaved }: { initial: Canned[]; onSaved: () => void }) {
  const t = useT();
  const [list, setList] = useState<Canned[]>(initial);
  const [msg, setMsg] = useState("");
  /* the saved list these came from, and a newer one another staff member saved meanwhile */
  const [was, setWas] = useState<Canned[]>(initial);
  const [newer, setNewer] = useState<Canned[] | null>(null);
  /* Save shows the answers reaching the server (StatefulButton.tsx): its "Saved" is the confirmation; the line beside it
     says why when they were not kept */
  const saving = useSaveState();
  /* closing the box, another ticket or another page asks while something here is not saved */
  const kept = useUnsaved(list, 0, saving.state === "loading", "canned");
  const edit = (i: number, k: keyof Canned, v: string) => setList((l) => l.map((c, j) => (j === i ? { ...c, [k]: v } : c)));
  const save = async () => {
    saving.start();
    setMsg("");
    setNewer(null);
    const r = await send("/api/diwan/tickets/canned", "PUT", { replies: list, was });
    const ok = r.ok && r.data?.result === "ok";
    saving.finish(ok);
    if (r.status === 409 && r.data?.result === "changed") return setNewer(r.data.replies);
    if (ok) {
      kept(list);
      setWas(r.data.replies);
    }
    setMsg(
      ok
        ? ""
        : r.status === 400
          ? t("Not saved: each one needs a title and a text in at least one language.", "لم يُحفظ: كل رد يحتاج عنوانًا ونصًا بلغة واحدة على الأقل.")
          : saveFailWords(t, saveFail(r)),
    );
    if (ok) onSaved();
  };
  return (
    <div className="space-y-3 rounded-xl bg-soft p-3">
      {list.map((c, i) => (
        <div key={i} className="space-y-2 rounded-xl bg-card p-3 ring-1 ring-fg/10">
          <div className="flex gap-2">
            <input className={field} value={c.title} maxLength={STAFF_TEXT.cannedTitle} onChange={(e) => edit(i, "title", e.target.value)} placeholder={t("Title (for staff)", "العنوان (للفريق)")} />
            <Btn kind="ghost" type="button" onClick={() => setList((l) => l.filter((_, j) => j !== i))}>{t("Remove", "حذف")}</Btn>
          </div>
          <textarea className={area} rows={3} dir="ltr" value={c.body_en} maxLength={STAFF_TEXT.cannedBody} onChange={(e) => edit(i, "body_en", e.target.value)} placeholder={t("Text in English", "النص بالإنجليزية")} />
          <textarea className={area} rows={3} dir="rtl" value={c.body_ar} maxLength={STAFF_TEXT.cannedBody} onChange={(e) => edit(i, "body_ar", e.target.value)} placeholder={t("Text in Arabic", "النص بالعربية")} />
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-2">
        <Btn kind="ghost" type="button" disabled={list.length >= 50} onClick={() => setList((l) => [...l, { title: "", body_en: "", body_ar: "" }])}>{t("Add a ready answer", "إضافة رد جاهز")}</Btn>
        <SaveBtn type="button" state={saving.state} onClick={() => void save()}>{t("Save ready answers", "حفظ الردود الجاهزة")}</SaveBtn>
        {msg && <span className="text-sm text-muted">{msg}</span>}
        {newer && (
          <ChangedMeanwhile
            onLoad={() => {
              kept(newer);
              setList(newer);
              setWas(newer);
              setNewer(null);
              onSaved();
            }}
          />
        )}
      </div>
    </div>
  );
}
