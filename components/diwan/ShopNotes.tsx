"use client";

import { useState } from "react";
import { useSaveState } from "../StatefulButton";
import { area, Busy, Empty, LoadMore, SaveBtn, send, useCreateOnce, useFmt, useMore, useT } from "./ui";
import { NotesSkeleton } from "./skeletons";
import { useUnsaved } from "./useUnsaved";

/* The team's internal notes about one store (the redesign mock-up's store panel, html:1423 «ملاحظات داخلية»): each a
   yellow sticky note with its writer's name after a dash («— رما»), newest first (50 at a time, then «عرض المزيد» /
   "Load more", as Diwan's other long lists), and a box to add one. Only Diwan reads
   them; the merchant never does (app/api/diwan/shops/[id]/notes). A note is written once and stays, like a ticket's
   internal note, so there is no edit or delete: the Staff log keeps who added what. */

type Note = { id: string; body: string; created_at: string; author: string | null };

const MAX = 1000;

/** One sticky note, the mock-up's .note (html:336): pale yellow paper, dark yellow words, a soft shadow, tilted a little */
export function StickyNote({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`diwan-note ${className}`}>
      {children}
    </div>
  );
}

export function ShopNotes({ shopId }: { shopId: string }) {
  const t = useT();
  const f = useFmt();
  const s = useMore<{ rows: Note[]; next: string | null }>(`/api/diwan/shops/${encodeURIComponent(shopId)}/notes`, (d) => (d.next ? `before=${d.next}` : null));
  const [text, setText] = useState("");
  const [err, setErr] = useState("");
  /* the note just added, shown at once while the list loads again */
  const [added, setAdded] = useState<Note[]>([]);
  const saving = useSaveState();
  /* one note at a time, and each saved once (its key), also after a retry whose first answer was lost */
  const once = useCreateOnce();
  useUnsaved(text.trim(), 0, saving.state === "loading", "note");

  const add = async () => {
    const typed = text;
    const body = typed.trim();
    if (!body || !once.begin()) return;
    setErr("");
    saving.start();
    let r: Awaited<ReturnType<typeof send>>;
    try {
      r = await send(`/api/diwan/shops/${encodeURIComponent(shopId)}/notes`, "POST", { body, requestKey: once.key(body) });
    } finally {
      once.end();
    }
    saving.finish(r.ok);
    if (!r.ok || !r.data?.row) {
      if (r.status !== 401) setErr(t("The note was not saved. Try again.", "لم تُحفظ الملاحظة. حاول مجددًا."));
      return;
    }
    once.made();
    /* only what was sent goes: words typed since then stay */
    setText((x) => (x === typed ? "" : x.startsWith(typed) ? x.slice(typed.length).trimStart() : x));
    setAdded((a) => [r.data.row as Note, ...a.filter((x) => x.id !== r.data.row.id)]);
  };

  /* the new ones first, without the ones the fresh list already has */
  const listed = s.data?.rows ?? [];
  const notes = [...added.filter((a) => !listed.some((x) => x.id === a.id)), ...listed];

  return (
    <section aria-labelledby="shop-notes" className="mb-6">
      <h3 id="shop-notes" className="mb-2 text-[14px] font-semibold">
        {t("Internal notes", "ملاحظات داخلية")}
      </h3>
      {s.error && !notes.length ? (
        <p className="text-[13px] text-dk-muted">{t("The notes could not be loaded.", "تعذّر تحميل الملاحظات.")}</p>
      ) : notes.length ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {notes.map((n) => (
            <StickyNote key={n.id}>
              <span dir="auto" className="whitespace-pre-line break-words">
                {n.body}
              </span>
              {n.author && <span className="opacity-75"> - {n.author}</span>}
              <span className="mt-1.5 block text-[11px] opacity-60">{f.dateTime(n.created_at)}</span>
            </StickyNote>
          ))}
        </div>
      ) : (
        s.data ? <Empty title={t("No notes about this store yet.", "لا ملاحظات عن هذا المتجر بعد.")} compact /> : <Busy><NotesSkeleton /></Busy>
      )}
      {/* the older notes, past the first 50 */}
      <LoadMore s={s} />
      <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-end">
        <label className="min-w-0 flex-1">
          <span className="sr-only">{t("A new internal note", "ملاحظة داخلية جديدة")}</span>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={MAX}
            rows={2}
            dir="auto"
            placeholder={t("Write a note for the team. The merchant never sees it.", "اكتب ملاحظة للفريق. لا يراها التاجر.")}
            className={area}
          />
        </label>
        <SaveBtn kind="ghost" state={saving.state} disabled={!text.trim()} onClick={() => void add()} successText={t("Added", "أُضيفت")}>
          {t("Add note", "أضف ملاحظة")}
        </SaveBtn>
      </div>
      {err && (
        <p role="alert" className="mt-1.5 text-[12.5px] text-dk-bad">
          {err}
        </p>
      )}
    </section>
  );
}
