"use client";

/* «افتح إرجاعًا» in an order's panel (Orders.tsx): the merchant opens a return for a customer who has no email, wrote to him
   on WhatsApp, or whose days are over. He picks the products, how many of each and the reason; it is accepted at once
   (POST /api/returns) and followed on «طلبات الإرجاع» (OrderReturns.tsx). */

import Link from "next/link";
import { merchantCall } from "./merchantApi";
import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { DashModal } from "./DashModal";
import { Select } from "./dash/Select";
import { TwoTone } from "./OrderBoard";
import { RETURN_NOTE_MAX, RETURN_REASONS, returnUsed, type ReturnReason, type ReturnState } from "./returnRules";
import { RETURN_REASON_WORDS, returnsCopy } from "./returnsContent";
import { RET_ICON } from "./returnIcons";
import { useLeaveGuard } from "./leaveGuard";
import { StatefulButton } from "./StatefulButton";
import { useSaid, useSending } from "./useSending";
import { whyRefused } from "./whyRefused";
import { PIC_SIZES } from "./picture";
import { noPhotoHue, ProductPhoto } from "./storefront/NoPhoto";
import type { LineColour } from "./safeOrder";
import { colourName } from "./safeOrder";

type Line = { i: number; name: string; image?: string; size?: string; colour?: LineColour; qty: number; left: number };
type Got = { state: string; lines: Line[]; returns?: { status: ReturnState }[] };

export function OrderReturnOpen({ lang, source, number, onOpened }: { lang: "ar" | "en"; source: "store" | "hand"; number: number; onOpened: () => void }) {
  const c = returnsCopy[lang];
  const [open, setOpen] = useState(false);
  const [got, setGot] = useState<Got | "failed" | null>(null);
  const [pick, setPick] = useState<Record<number, number>>({});
  const [reason, setReason] = useState<ReturnReason>("damaged");
  const [note, setNote] = useState("");
  const [error, setError] = useSaid([pick, reason, note]);
  const form = useSending();
  /* a send whose answer was lost: a return the order has now is the one it opened */
  const lost = useRef(false);

  const load = () => {
    setGot(null);
    fetch(`/api/returns/order?source=${source}&number=${number}`, { credentials: "same-origin", cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { order?: Got } | null) => setGot(j?.order && Array.isArray(j.order.lines) ? j.order : "failed"))
      .catch(() => setGot("failed"));
  };
  const start = () => {
    setPick({});
    setReason("damaged");
    setNote("");
    setError("");
    form.reset();
    lost.current = false;
    setOpen(true);
    load();
  };
  /* what he picked and wrote is not lost by a stray press; nothing closes it while it is being sent */
  const sending = form.state === "loading";
  const leave = useLeaveGuard(open && !form.saved && (reason !== "damaged" || note.trim() !== "" || Object.values(pick).some((q) => q > 0)), sending);
  const close = () => leave(() => setOpen(false));
  const lines = got && got !== "failed" ? got.lines.filter((l) => l.left > 0) : [];
  const chosen = Object.entries(pick).filter(([, q]) => q > 0);
  const busy = got && got !== "failed" && got.state === "open";
  /* its one return was had already (returnRules.ts returnUsed) */
  const used = !!got && got !== "failed" && !busy && returnUsed(got.returns ?? [], "merchant");
  const send = async () => {
    if (form.busy) return;
    setError("");
    const r = await form.send(() => merchantCall("/api/returns", "POST", { source, number, reason, note, lines: chosen.map(([i, q]) => ({ i: Number(i), q })) }));
    if (r === undefined) return;
    if (r?.status === 200) {
      onOpened();
      form.afterSaved(() => setOpen(false));
      return;
    }
    const j = r?.data;
    /* the first try did open it: the form shows the return as it is, with the way to it */
    if (lost.current && (j?.result === "open" || j?.result === "many")) {
      lost.current = false;
      onOpened();
      setPick({});
      setReason("damaged");
      setNote("");
      return load();
    }
    if (!r || r.status >= 500) lost.current = true;
    setError(j?.result === "open" ? c.openBusy : j?.result === "many" ? c.openUsed : j?.result === "not-delivered" ? c.notDelivered : whyRefused(lang, r) || c.saveFailed);
  };

  return (
    <div>
      <button type="button" className="ob-btn ob-btn--ghost ob-btn--sm" onClick={start} aria-haspopup="dialog">
        <TwoTone {...RET_ICON} size={18} />
        {c.open}
      </button>
      {open &&
        createPortal(
          <div className="ob ob-over relative z-[90]">
            <DashModal
              title={`${c.open} · \u2066#${number}\u2069`}
              labelId="ret-open-t"
              closeLabel={c.close}
              onClose={close}
              locked={sending}
              footer={
                <>
                  <StatefulButton type="button" className="ob-btn ob-btn--ink" state={form.state} loadingText={c.receiving} successText={c.opened} disabled={!chosen.length || !!busy || used} onClick={() => void send()}>
                    {c.openYes}
                  </StatefulButton>
                  <button type="button" className="ob-btn ob-btn--ghost" disabled={sending} onClick={close}>{c.cancel}</button>
                  {error && <p role="alert" className="w-full text-sm text-rose-600">{error}</p>}
                </>
              }
            >
              {got === null ? (
                <div className="grid gap-3" aria-busy>{[0, 1].map((k) => <div key={k} className="h-16 animate-pulse rounded-2xl bg-soft" />)}</div>
              ) : got === "failed" ? (
                <p role="alert" className="text-sm text-rose-600">{c.failed} <button type="button" className="font-semibold underline" onClick={load}>{c.retry}</button></p>
              ) : busy || used || !lines.length ? (
                <p className="text-sm">{busy ? c.openBusy : used ? c.openUsed : c.openNone} <Link href="/orders/returns" className="font-semibold text-primary underline">{c.see}</Link></p>
              ) : (
                <div ref={form.hold} className="grid gap-4">
                  <p className="text-sm text-muted">{c.openHint}</p>
                  <ul className="grid gap-2">
                    {lines.map((l) => {
                      const q = pick[l.i] ?? 0;
                      const set = (n: number) => setPick((p) => ({ ...p, [l.i]: Math.max(0, Math.min(l.left, n)) }));
                      return (
                        <li key={l.i} className={`ret-line${q ? " on" : ""}`}>
                          <ProductPhoto src={l.image} hue={noPhotoHue(l.i)} className="h-12 w-12 shrink-0 rounded-[12px]" sizes={PIC_SIZES.thumb} />
                          <span className="min-w-0 flex-1">
                            <b className="block truncate"><bdi className="cut-end">{l.name}</bdi></b>
                            <small>{[l.size, l.colour && colourName(l.colour, lang), c.of(q, l.left)].filter(Boolean).join(" · ")}</small>
                          </span>
                          <span className="ret-qty" role="group" aria-label={`${c.pieces}: ${l.name}`}>
                            <button type="button" onClick={() => set(q - 1)} disabled={q === 0} aria-label={c.less}>−</button>
                            <span aria-live="polite">{q}</span>
                            <button type="button" onClick={() => set(q + 1)} disabled={q >= l.left} aria-label={c.more}>+</button>
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                  <div>
                    <span id="ret-open-r" className="mb-1.5 block text-sm font-semibold">{c.reason}</span>
                    <Select value={reason} onChange={(v) => setReason(v as ReturnReason)} aria-labelledby="ret-open-r" options={RETURN_REASONS.map((r) => ({ value: r, label: RETURN_REASON_WORDS[r][lang] }))} />
                  </div>
                  <label className="block">
                    <span className="mb-1.5 block text-sm font-semibold">{c.yourNote}</span>
                    <textarea dir="auto" className="ob-field ret-area" rows={2} maxLength={RETURN_NOTE_MAX} value={note} onChange={(e) => setNote(e.target.value)} />
                  </label>
                </div>
              )}
            </DashModal>
          </div>,
          document.body,
        )}
    </div>
  );
}
