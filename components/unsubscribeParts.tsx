"use client";

import { useRef, useState } from "react";

/* What the two unsubscribe pages share: a store's emails (Unsubscribe.tsx) and Bastah's own (BastahUnsubscribe.tsx) */

/** This tab's note, by its key, that its reader pressed "Undo" for a link (sessionStorage: this tab only, gone when it closes) */
export function noteUndone(key: string, on: boolean) {
  try {
    if (on) sessionStorage.setItem(key, "1");
    else sessionStorage.removeItem(key);
  } catch {
    /* storage off: a reload unsubscribes again, as the link says */
  }
}
export function undoneHere(key: string): boolean {
  try {
    return sessionStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

/** The optional reason: what is picked, and whether the reader was thanked. `changing` is called at each press that
    changes the subscription, `clear` once he is subscribed again. */
export function useReason<R extends string>(post: (body: Record<string, unknown>) => Promise<{ ok: boolean }>) {
  const [reason, setReason] = useState<R | "">("");
  const [thanked, setThanked] = useState(false);
  /* a reason on its way, and how many times the subscription changed: an answer from before an "Undo" thanks for nothing */
  const [telling, setTelling] = useState(false);
  const turn = useRef(0);
  const pick = async (v: R | "") => {
    setReason(v);
    if (!v || thanked) return;
    /* kept by the server; a failure here is not worth troubling the reader with */
    const mine = turn.current;
    setTelling(true);
    const r = await post({ action: "reason", reason: v });
    setTelling(false);
    if (r.ok && mine === turn.current) setThanked(true);
  };
  return {
    reason,
    thanked,
    telling,
    pick,
    changing: () => void turn.current++,
    clear: () => {
      setReason("");
      setThanked(false);
    },
  };
}

/** The reason in one line. `box`: the list's own background. */
export function ReasonLine<R extends string>({ why, reasons, w, box }: {
  why: ReturnType<typeof useReason<R>>;
  reasons: readonly { id: R; label: string }[];
  w: { reason: string; reasonNone: string; thanks: string };
  box: "bg-page" | "bg-card";
}) {
  return (
    <div className="mt-4 flex items-center gap-2 text-sm">
      <label htmlFor="unsub-reason" className="shrink-0 text-muted">{w.reason}</label>
      <select
        id="unsub-reason"
        value={why.reason}
        onChange={(e) => void why.pick(e.target.value as R | "")}
        disabled={why.thanked || why.telling}
        className={`h-9 min-w-0 flex-1 rounded-lg border border-control ${box} px-2 text-sm text-fg outline-none focus:border-primary disabled:opacity-70`}
      >
        <option value="">{w.reasonNone}</option>
        {reasons.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
      </select>
      {why.thanked && <span role="status" className="shrink-0 text-success">{w.thanks}</span>}
    </div>
  );
}

/** What went wrong, and "Try again" when nothing was done yet (`again` left out: only the words) */
export function Problem({ text, again, busy, button, w }: { text: string; again?: () => void; busy: boolean; button: string; w: { busy: string; retry: string } }) {
  return (
    <div className="mt-3">
      <p role="alert" className="text-sm text-rose-600">{text}</p>
      {again && (
        <button type="button" onClick={again} disabled={busy} className={`${button} mt-3`}>
          {busy ? w.busy : w.retry}
        </button>
      )}
    </div>
  );
}
