"use client";

/* When delivered orders leave the board by themselves (GET / PUT /api/orders/archive): a small button
   beside the archive box orders are sent to, on the orders board, that says the time now and opens a pop-up to change it
   (owner, 23 Dec 2026). Not drawn while Diwan has the archive switched off (the box isn't
   either). `onSaved` gets the store's setting as the server saved it. */

import { useState } from "react";
import { dkBtn } from "./dash/Button";
import { DashModal } from "./DashModal";
import { boardCopy, ordersCopy } from "./ordersContent";
import { serverMode } from "./notifications";
import { ARCHIVE_HOURS, type ArchiveSetting } from "./orderArchive";

export function ArchiveTime({ lang, setting, onSaved, toast }: { lang: "en" | "ar"; setting: ArchiveSetting; onSaved: (s: ArchiveSetting) => void; toast: (title: string, sub?: string, warn?: boolean) => void }) {
  const b = boardCopy[lang];
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const when = (h: number) => (lang === "en" ? b.archiveWhen(h).replace(/^After/, "after") : b.archiveWhen(h));
  const choose = async (hours: number) => {
    if (saving) return;
    if (hours === setting.hours) return setOpen(false);
    if (!serverMode()) {
      setOpen(false);
      return onSaved({ ...setting, hours });
    }
    setSaving(true);
    const r = await fetch("/api/orders/archive", { method: "PUT", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ hours }) }).catch(() => null);
    const j = r?.ok ? ((await r.json().catch(() => null)) as ArchiveSetting | null) : null;
    setSaving(false);
    if (!j || typeof j.on !== "boolean" || typeof j.hours !== "number") return toast(ordersCopy[lang].statusFailed, "", true);
    setOpen(false);
    onSaved({ on: j.on, hours: j.hours });
    toast(b.archiveSaved, hours > 0 ? b.savedRule(when(hours)) : b.archiveSavedOff);
  };
  return (
    <>
      <button type="button" className="ob-archtime" aria-haspopup="dialog" title={b.archiveSetTitle} aria-label={`${b.archiveSetTitle}: ${b.archiveWhen(setting.hours)}`} onClick={() => setOpen(true)}>
        <svg className="i2" viewBox="0 0 24 24" width={18} height={18} aria-hidden>
          <circle className="tn" cx="12" cy="12" r="9" />
          <path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 7.500V12l3 2" />
        </svg>
        {b.archiveWhen(setting.hours)}
      </button>
      {open && (
        <DashModal
          title={b.archiveSetTitle}
          labelId="archive-time"
          closeLabel={b.discard}
          onClose={() => setOpen(false)}
          footer={<button type="button" className={dkBtn("ghost")} onClick={() => setOpen(false)}>{b.discard}</button>}
        >
          <p className="text-sm leading-relaxed text-muted">{b.archiveSetText}</p>
          <div role="group" aria-label={b.archiveSetTitle} className="ob ob-archpick">
            {ARCHIVE_HOURS.map((h) => (
              <button key={h} type="button" aria-pressed={h === setting.hours} disabled={saving} onClick={() => void choose(h)}>
                {b.archiveWhen(h)}
              </button>
            ))}
          </div>
        </DashModal>
      )}
    </>
  );
}
