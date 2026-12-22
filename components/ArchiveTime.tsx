"use client";

/* When delivered orders leave the board by themselves (GET / PUT /api/orders/archive): beside the archive box orders are
   sent to, on the orders board (owner, 22 Dec 2026). Not drawn while Diwan has the archive switched off (the box isn't
   either). `onSaved` gets the store's setting as the server saved it. */

import { useState } from "react";
import { boardCopy, ordersCopy } from "./ordersContent";
import { serverMode } from "./notifications";
import { ARCHIVE_HOURS, type ArchiveSetting } from "./orderArchive";

export function ArchiveTime({ lang, setting, onSaved, toast }: { lang: "en" | "ar"; setting: ArchiveSetting; onSaved: (s: ArchiveSetting) => void; toast: (title: string, sub?: string, warn?: boolean) => void }) {
  const b = boardCopy[lang];
  const [saving, setSaving] = useState(false);
  const when = (h: number) => (lang === "en" ? b.archiveWhen(h).replace(/^After/, "after") : b.archiveWhen(h));
  const choose = async (hours: number) => {
    if (saving) return;
    if (!serverMode()) return onSaved({ ...setting, hours });
    setSaving(true);
    const r = await fetch("/api/orders/archive", { method: "PUT", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ hours }) }).catch(() => null);
    const j = r?.ok ? ((await r.json().catch(() => null)) as ArchiveSetting | null) : null;
    setSaving(false);
    if (!j || typeof j.on !== "boolean" || typeof j.hours !== "number") return toast(ordersCopy[lang].statusFailed, "", true);
    onSaved({ on: j.on, hours: j.hours });
    toast(b.archiveSaved, hours > 0 ? b.savedRule(when(hours)) : b.archiveSavedOff);
  };
  return (
    <label className="ob-archset">
      <span>
        <b>{b.archiveSetTitle}</b>
        <small>{b.archiveSetText}</small>
      </span>
      {/* PARITY: use <Gooey> (the shared gooey dropdown) */}
      <select className="ob-field" value={setting.hours} disabled={saving} onChange={(e) => void choose(Number(e.target.value))}>
        {ARCHIVE_HOURS.map((h) => <option key={h} value={h}>{b.archiveWhen(h)}</option>)}
      </select>
    </label>
  );
}
