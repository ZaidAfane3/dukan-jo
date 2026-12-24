"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { content } from "./content";
import { refreshServerNotifications } from "./notifications";
import { usePrefs } from "./Prefs";
import { cleanLines, visibleLength } from "./safe";
import { ACCOUNT_LIMITS, TICKET_PICTURES } from "./safeAccount";
import { fetchThread, pictureUrl, replyTicket, setTicketOpen, type Thread } from "./ticketsApi";
import { Skeleton } from "./Skeleton";
import { dropDraft, HeldSendBar, heldWords, keepDraft, takeDraft, useHeldSend } from "./heldSend";
import { useLeaveGuard } from "./leaveGuard";
import { useTicketStream } from "./ticketStream";
import { dkBtn } from "./dash/Button";
import { Drawer } from "./dash/Drawer";
import { DkIcon } from "./dash/Icon";
import { BastahLogo } from "./BastahLogo";
import { failText, field, kindBadge, readTicketPictures, statusTag, ticketWhen, xIcon } from "./supportParts";

/* Bastah's own replies carry Bastah's B: an avatar is a square spot, so the B alone
   (components/BastahLogo.tsx), Purple on the white chat */
function BastahAvatar({ label }: { label: string }) {
  return (
    <span role="img" aria-label={label} className="grid h-8 w-8 shrink-0 place-items-center">
      <BastahLogo variant="mark" height={32} hidden />
    </span>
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

export function ThreadView({ number, open, onClose, onChanged }: { number: number; open: boolean; onClose: () => void; onChanged: () => void }) {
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
    setError(sv.sendFailed);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, t, failed]);
  const deliver = async () => {
    /* the account it is sent as, taken now (the answer may come after a sign-out). While it goes up the box and the
       picture buttons are locked (busy), so what is cleared after is exactly what was sent. */
    const owner = keepDraft(draft, { text, pictures: pics, at: Date.now() });
    setBusy(true);
    setError("");
    const r = await replyTicket(number, cleanLines(text, ACCOUNT_LIMITS.message), pics, { leaving: held.leaving.current });
    setBusy(false);
    if (!r.ok) {
      /* still open: the box keeps his words and says why; closed meanwhile: the draft brings them back next time */
      if (held.alive.current && !held.leaving.current) dropDraft(draft, owner);
      return setError(failText(lang, r));
    }
    dropDraft(draft, owner);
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
  const leave = useLeaveGuard(unsent, busy);
  const tryClose = () => leave(onClose);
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
    if (!r.ok) setToggleError(failText(lang, r, sv.saveFailed));
    await load();
  };

  const systemText = (body: string) =>
    body === "merchant:closed" ? sv.system.closedByYou : body === "merchant:reopened" ? sv.system.reopenedByYou : body === "status:resolved" ? sv.system.solved : body === "status:closed" ? sv.system.closed : "";
  const when = (ts: number) => ticketWhen(ts, lang);

  /* Escape, the × and the page behind: the big picture closes first, then the conversation (asking
     first when a reply is written but not sent) */
  const drawerClose = () => {
    if (big) setBig(null);
    else tryClose();
  };

  /* the conversation in the side drawer: the ticket's number, category, subject, status tag
     and close/reopen at the top; the messages; the reply box at the bottom */
  return (
    <>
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
              <textarea id="t-reply" value={text} disabled={held.holding || busy} onChange={(e) => (setText(e.target.value), setError(""))} placeholder={sv.replyPh} dir="auto" maxLength={ACCOUNT_LIMITS.message} className={`${field} h-[76px] min-h-[76px] resize-none py-3 leading-relaxed`} />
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
                {/* the paper plane before «إرسال الرد» */}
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
