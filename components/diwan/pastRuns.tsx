"use client";

import { useId, useState } from "react";
import { fromJordanBox } from "../jordanTime";
import { Btn, useT, chip } from "./ui";
import { useAskUnsaved, useUnsaved } from "./useUnsaved";
import { WhenBox } from "./WhenBox";

/* What Announcements and Pop-ups share for the ones that ran: the two lists ("Live and scheduled" and "Past") and the
   "Start again" step, which asks for a new end (or none) before it goes out again. */

export type RunView = "now" | "past";

/** The two lists as tabs: only the words, the owner wants no numbers beside tabs in Diwan. The room under them (mb-10) is
    the saved line's (ui.tsx SavedNote), which sits right above the list. */
export function RunTabs({ view, setView, label }: { view: RunView; setView: (v: RunView) => void; label: string }) {
  const t = useT();
  const ask = useAskUnsaved("again");
  const tabs: [RunView, string][] = [["now", t("Live and scheduled", "الظاهرة والمجدولة")], ["past", t("Past", "السابقة")]];
  return (
    <div role="tablist" aria-label={label} className="mb-10 flex flex-wrap gap-2">
      {tabs.map(([k, word]) => (
        <button
          key={k}
          type="button"
          role="tab"
          aria-selected={view === k}
          onClick={() => ask(() => setView(k))}
          className={chip(view === k)}
        >
          {word}
        </button>
      ))}
    </div>
  );
}

/** "Start again" under one of the past: the button, then the question with an optional new end. Its old end has passed
    (or it was ended), so the end starts empty: no end unless one is chosen. `start` sends it and gives an error or "". */
export function StartAgain({ note, start }: { note: string; start: (endsAt: string | null) => Promise<string> }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [end, setEnd] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const id = useId();
  const ask = useAskUnsaved("again");
  useUnsaved(open ? end : null, 0, busy, "again");
  const shut = () => (setOpen(false), setErr(""), setEnd(""));
  if (!open) return <Btn onClick={() => setOpen(true)}>{t("Start again", "تشغيل مجددًا")}</Btn>;
  const go = async () => {
    setErr("");
    const endsAt = fromJordanBox(end);
    if (endsAt && new Date(endsAt) <= new Date()) return setErr(t("The new end must be later than now.", "يجب أن تكون النهاية الجديدة بعد الآن."));
    setBusy(true);
    const e = await start(endsAt);
    setBusy(false);
    if (e) return setErr(e);
    shut();
  };
  return (
    <div className="w-full space-y-2">
      <p className="text-sm font-semibold">{note}</p>
      <div className="flex flex-wrap items-end gap-2">
        <WhenBox id={id} label={t("New end (optional)", "نهاية جديدة (اختيارية)")} value={end} onChange={setEnd} small future />
        <Btn disabled={busy} onClick={() => void go()}>{busy ? t("Starting…", "جارٍ التشغيل…") : t("Start it now", "شغّله الآن")}</Btn>
        <Btn kind="ghost" disabled={busy} onClick={() => ask(shut)}>{t("Cancel", "إلغاء")}</Btn>
      </div>
      {err && <p role="alert" className="text-sm font-semibold text-red-600">{err}</p>}
    </div>
  );
}
