"use client";

import { useEffect, useState } from "react";
import { saveFail, saveFailWords } from "@/components/diwan/saveFail";
import { useSaid, useSending } from "@/components/useSending";
import { ContactButton } from "@/components/diwan/Contact";
import { ShopAndOwner, ShopOnly, useUrlParam } from "@/components/diwan/shopBits";
import { oneOf, useListScroll, useListState } from "@/components/diwan/useListState";
import { Accent, Empty, area, Badge, Btn, card, field, Loaded, LoadMore, opensRows, PageHead, send, UnderRow, useFmt, useMore, useT, type Tone, chip } from "@/components/diwan/ui";
import { DocumentsSkeleton } from "@/components/diwan/skeletons";
import { FilterBar } from "@/components/diwan/Filters";
import { useAskUnsaved, useUnsaved } from "@/components/diwan/useUnsaved";
import { STAFF_TEXT } from "@/components/limits";

/* Documents: papers shops send for checking (courier proof, commercial registration). Staff approve
   or reject each one with a note; the merchant's bell is told (documentStatus) and the activity log keeps it. Live
   data from /api/diwan/documents. Merchants send these from the setup's shipping step and the Delivery page; each card
   opens its file through /api/diwan/documents/[id]/file (a picture opens in a new tab, a PDF downloads). A document
   its merchant removed stays here as a record under "Removed" (and "All"), with its number and what was decided, but
   without its file and without Approve or Reject. */

type Status = "waiting" | "approved" | "rejected";
type Kind = "courier_proof" | "commercial_registration" | "other";
type Row = {
  id: string; shopId: string; shopName: string; ownerName: string; shopSlug: string | null; storePhone: string; kind: Kind; seq: number; name: string;
  partner: string; partnerKind: 0 | 1 | null;
  /* a courier proof's courier phone ("" when none is known); missing from a server from before it was sent */
  courierPhone?: string;
  hasFile: boolean; mime: string | null; bytes: number | null;
  status: Status; note: string; reviewer: string | null; createdAt: string;
  /* when the merchant removed it (its file is gone), or null */
  removedAt: string | null;
};

/** The file of one document, served by Diwan's file route (never the file itself in the page's JSON) */
const documentFile = (id: string) => `/api/diwan/documents/${id}/file`;

/* a file's size in the page's language: "1.2 MB" / "1.2 ميغابايت", "340 KB" / "340 كيلوبايت" (Western digits, as everywhere) */
const sizeOf = (n: number, ar: boolean) =>
  n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)} ${ar ? "ميغابايت" : "MB"}` : `${Math.max(1, Math.round(n / 1000))} ${ar ? "كيلوبايت" : "KB"}`;
/* rows: the documents loaded so far ("Load more" asks for the ones before the last, next) */
type Data = { counts: Partial<Record<Status | "removed", number>>; rows: Row[]; next: string | null; shopName?: string | null };

const tone: Record<Status, Tone> = { waiting: "amber", approved: "green", rejected: "red" };
const FILTERS = ["waiting", "approved", "rejected", "removed", "all"] as const;
/* the tab and the kind, kept in the address (?status=, ?kind=) so Back from a store brings the list back as it was */
const LIST = { status: oneOf(FILTERS, "waiting"), kind: oneOf(["", "courier_proof", "commercial_registration", "other"]) };

export default function DocumentsPage() {
  const t = useT();
  /* a store page's links open this page on one store (?shop=) and on every status (?status=all), scrolled to one
     document (#doc-<id>) */
  const [list, setList] = useListState(LIST);
  /* another list, or another row, closes the open one: asked first when its note is not saved */
  const ask = useAskUnsaved("document");
  const status = list.status as (typeof FILTERS)[number];
  const kind = list.kind;
  const setStatus = (x: (typeof FILTERS)[number]) => ask(() => (setList({ status: x }), setGone("")));
  const setKind = (k: string) => ask(() => setList({ kind: k }));
  const [shopParam, setShop] = useUrlParam("shop");
  const shop = /^\d+$/.test(shopParam) ? shopParam : "";
  const s = useMore<Data>(`/api/diwan/documents?${new URLSearchParams({ status, ...(kind ? { kind } : {}), ...(shop ? { shop } : {}) })}`, (d) => (d.next ? `before=${d.next}` : null));
  useListScroll(s);
  /* once the list is in, the document the link named comes into view */
  const [jumped, setJumped] = useState(false);
  /* and stays outlined (a link inside Diwan changes the address without the browser marking the card as its target) */
  const [picked, setPicked] = useState("");
  /* said above the list when a document was removed while staff were checking it (its card may leave this tab) */
  const [gone, setGone] = useState("");
  useEffect(() => {
    if (jumped || !s.data || typeof window === "undefined" || !window.location.hash.startsWith("#doc-")) return;
    setJumped(true);
    setPicked(window.location.hash.slice(5));
    document.getElementById(window.location.hash.slice(1))?.scrollIntoView({ block: "center" });
  }, [s.data, jumped]);

  const statusName = (x: (typeof FILTERS)[number]) =>
    ({ waiting: t("To review", "بانتظار المراجعة"), approved: t("Approved", "مقبول"), rejected: t("Rejected", "مرفوض"), removed: t("Removed", "محذوف"), all: t("All", "الكل") })[x];
  const kindName = (k: Kind) =>
    ({ courier_proof: t("Proof of delivery", "إثبات التوصيل"), commercial_registration: t("Commercial registration", "سجل تجاري"), other: t("Other document", "مستند آخر") })[k];

  return (
    <div>
      {/* the mock-up's heading: «مستندات للمراجعة», no line under it */}
      <PageHead
        title={t("Documents", "المستندات")}
        headline={
          <>
            {t("Documents ", "مستندات ")}
            <Accent>{t("to review", "للمراجعة")}</Accent>
          </>
        }
      />

      <ShopOnly id={shop} name={s.data?.shopName || (s.data?.rows[0] ? s.data.rows[0].shopName || s.data.rows[0].ownerName : null)} onClear={() => ask(() => setShop(""))} />

      {/* the status chips at the start of the row, the filters at its end (FilterBar); hidden while there is no document at
          all (the counts are every status's, whatever the kind), only the empty state then (owner, 16 Dec 2026) */}
      {!(s.data && Object.values(s.data.counts).every((n) => !n)) && (
      <FilterBar
        count={kind ? 1 : 0}
        onClear={() => setKind("")}
        className="mb-4"
        tabs={FILTERS.map((x) => (
          <button
            key={x}
            aria-pressed={status === x}
            onClick={() => setStatus(x)}
            className={chip(status === x)}
          >
            {statusName(x)}
          </button>
        ))}
      >
        <select className={`${field} sm:max-w-xs`} value={kind} onChange={(e) => setKind(e.target.value)} aria-label={t("Kind", "النوع")}>
          <option value="">{t("Every kind", "كل الأنواع")}</option>
          {(["courier_proof", "commercial_registration", "other"] as Kind[]).map((k) => (
            <option key={k} value={k}>{kindName(k)}</option>
          ))}
        </select>
      </FilterBar>
      )}

      {gone && (
        <p role="alert" className="mb-4 rounded-xl bg-amber-500/10 px-3 py-2 text-sm text-amber-800 ring-1 ring-amber-500/30">
          {gone}
        </p>
      )}

      <Loaded s={s} skeleton={<DocumentsSkeleton />}>
        {(d) =>
          d.rows.length === 0 ? (
            <Empty
              title={t("No documents here.", "لا توجد مستندات هنا.")}
              sub={t("Stores send these when they add their own delivery partner.", "ترسلها المتاجر عند إضافة جهة التوصيل الخاصة بها.")}
            />
          ) : (
            /* one table, as the mock-up: «المتجر / المستند / الحالة / عرض →». A click on a row opens the
               document's details and «قبول / رفض» under it; the link named in the address (#doc-<id>) starts open. */
            <>
            <div className={`${card} overflow-x-auto p-0 ${opensRows}`}>
              <table className="w-full min-w-[640px] text-[13px]">
                <thead>
                  <tr className="border-b border-dk-line">
                    {[t("Store", "المتجر"), t("Document", "المستند"), t("Status", "الحالة"), ""].map((h, i) => (
                      <th key={i} className="px-5 py-3.5 text-start text-[12px] font-medium text-dk-muted">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-dk-line">
                  {d.rows.map((row) => (
                    <DocRow
                      key={row.id}
                      row={row}
                      picked={row.id === picked}
                      onPick={() => ask(() => setPicked(picked === row.id ? "" : row.id))}
                      statusName={statusName}
                      kindName={kindName}
                      onDone={() => { setGone(""); s.reload(); }}
                      onGone={(m) => { setGone(m); s.reload(); }}
                    />
                  ))}
                </tbody>
              </table>
            </div>
            <LoadMore s={s} />
            </>
          )
        }
      </Loaded>
    </div>
  );
}

/* A document's row (store, what it is, status, «عرض →» to its file) and, when picked, its details under it */
function DocRow({ row, picked, onPick, statusName, kindName, onDone, onGone }: {
  row: Row; picked: boolean; onPick: () => void; statusName: (x: Status) => string; kindName: (k: Kind) => string; onDone: () => void; onGone: (message: string) => void;
}) {
  const t = useT();
  const td = "px-5 py-[11px] align-middle";
  return (
    <>
      <tr id={`doc-${row.id}`} onClick={onPick} aria-expanded={picked} className={`scroll-mt-24 cursor-pointer transition-colors hover:bg-dk-soft ${picked ? "bg-dk-soft" : ""}`}>
        <td className={`${td} max-w-[16rem]`}>
          <button type="button" onClick={(e) => { e.stopPropagation(); onPick(); }} dir="auto" className="block max-w-full truncate text-start font-bold">
            {row.shopName || row.ownerName}
          </button>
          {row.shopSlug && <div dir="ltr" className="truncate text-[11.5px] text-dk-muted rtl:text-end">/{row.shopSlug}</div>}
        </td>
        <td className={td}>
          {kindName(row.kind)} <span dir="ltr" className="text-dk-muted">#{String(row.seq).padStart(3, "0")}</span>
        </td>
        <td className={td}>
          <span className="inline-flex flex-wrap gap-1.5">
            <Badge tone={tone[row.status]}>{statusName(row.status)}</Badge>
            {row.removedAt && <Badge tone="grey">{t("Removed by the merchant", "حذفه التاجر")}</Badge>}
          </span>
        </td>
        <td className={`${td} text-end`}>
          {!row.removedAt && row.hasFile && (
            /* the mock-up's «عرض →»: a picture opens in a new tab, a PDF downloads (its title says which) */
            <a
              href={documentFile(row.id)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              title={row.mime === "application/pdf" ? t("Download file (PDF)", "تنزيل الملف (PDF)") : t("View file", "عرض الملف")}
              className="dk-link"
            >
              {t("View", "عرض")} <span className="dk-ar" aria-hidden>→</span>
            </a>
          )}
        </td>
      </tr>
      {picked && (
        <UnderRow cols={4} className="bg-dk-soft/60" pad="px-5 pb-4 pt-1">
          <DocCard row={row} statusName={statusName} kindName={kindName} onDone={onDone} onGone={onGone} />
        </UnderRow>
      )}
    </>
  );
}

function DocCard({ row, statusName, kindName, onDone, onGone }: {
  row: Row; statusName: (x: Status) => string; kindName: (k: Kind) => string; onDone: () => void; onGone: (message: string) => void;
}) {
  const t = useT();
  const f = useFmt();
  const [next, setNext] = useState<"approved" | "rejected" | null>(null);
  const [note, setNote] = useState("");
  const sending = useSending(row.id);
  const busy = sending.state === "loading";
  const [err, setErr] = useSaid([next, note]);
  const ask = useAskUnsaved("document");
  useUnsaved(next && note.trim(), next, busy, "document");
  /* the answer just saved, shown at once until the list comes back with it (the reload can take a moment) */
  const [saved, setSaved] = useState<{ status: Status; note: string } | null>(null);
  useEffect(() => setSaved(null), [row]);
  const status = saved?.status ?? row.status;
  const shownNote = saved ? saved.note : row.note;
  const partnerKindName = (k: 0 | 1) => (k === 0 ? t("delivery company", "شركة توصيل") : t("a person", "شخص"));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!next) return;
    if (next === "rejected" && !note.trim()) return setErr(t("Say why: the merchant reads this note.", "اكتب السبب: يقرأ التاجر هذه الملاحظة."));
    /* from: the status this card shows, so a document someone else reviewed meanwhile isn't changed a second time;
       courierPhone: the courier it shows, so an approval never goes to another one */
    const r = await sending.send(() => send(`/api/diwan/documents/${row.id}`, "POST", { status: next, note, from: row.status, courierPhone: row.courierPhone }));
    if (!r) return;
    if (r.ok) {
      sending.reset();
      setSaved({ status: next, note: note.trim() });
      setNext(null);
      onDone();
    } else if ((r.status === 409 && r.data?.result === "removed") || (r.status === 404 && r.data?.result === "missing")) {
      /* trying again can't work: the merchant removed it meanwhile, so say so and show the list as it is now */
      setNext(null);
      onGone(t("The merchant removed this document, so it can't be approved or rejected.", "حذف التاجر هذا المستند، فلا يمكن قبوله أو رفضه."));
    } else if (r.status === 409 && r.data?.result === "reviewed") {
      /* another staff member got there first: nothing was changed, and the list shows the document as it is now */
      setNext(null);
      onGone(t("Someone else already reviewed this document, so your change wasn't saved. The list is up to date now.", "راجع شخص آخر هذا المستند قبلك، فلم يُحفظ تغييرك. القائمة محدَّثة الآن."));
    } else if (r.status === 409 && r.data?.result === "courier-changed") {
      setNext(null);
      onGone(t("The merchant changed the courier meanwhile, so nothing was approved. Check the proof again for the courier shown now.", "غيّر التاجر المندوب في هذه الأثناء، فلم يُقبل شيء. راجع الإثبات مجددًا للمندوب الظاهر الآن."));
    } else setErr(saveFailWords(t, saveFail(r)));
  };

  return (
    <div className="rounded-xl border border-dk-line bg-white p-4">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1 basis-64">
          {/* what the document is for and its number among this store's documents of that kind, then the file's name */}
          <p className="font-bold">
            {kindName(row.kind)} <span dir="ltr" className="text-muted">#{String(row.seq).padStart(3, "0")}</span>
          </p>
          <p className="mt-0.5 break-words text-xs text-muted"><bdi>{row.name}</bdi></p>
          <div className="mt-1 flex flex-wrap items-start gap-x-2 text-sm">
            <span className="text-muted">{t("Store:", "المتجر:")}</span>
            <ShopAndOwner id={row.shopId} shop={row.shopName} owner={row.ownerName} />
            {row.shopSlug && <span dir="ltr" className="text-xs text-muted">/{row.shopSlug}</span>}
          </div>
          {row.kind === "courier_proof" && (
            <p className="mt-1 text-sm">
              <span className="text-muted">{t("Delivery partner:", "جهة التوصيل:")} </span>
              {row.partner ? (
                <>
                  <bdi className="font-semibold">{row.partner}</bdi>
                  {row.partnerKind !== null && <span className="text-muted"> ({partnerKindName(row.partnerKind)})</span>}
                </>
              ) : (
                <span className="text-muted">{t("Not named yet", "لم يُسمَّ بعد")}</span>
              )}
            </p>
          )}
          {/* the courier the approval is for: an approval only counts for this phone (server/courierProof.ts) */}
          {row.kind === "courier_proof" && row.courierPhone && (
            <p className="mt-1 text-sm">
              <span className="text-muted">{t("Courier phone:", "هاتف المندوب:")} </span>
              <bdi dir="ltr" className="font-semibold">{row.courierPhone}</bdi>
            </p>
          )}
          <p className="mt-1 text-xs text-muted">
            {t("Sent", "أُرسل")} {f.dateTime(row.createdAt)}
            {row.reviewer && <> · {t(`Reviewed by ${row.reviewer}`, `راجعه ${row.reviewer}`)}</>}
            {row.removedAt && <> · {t("Removed", "حُذف")} {f.dateTime(row.removedAt)}</>}
            {/* the file's type and size, each its own isolated part, joined by the language's comma: "PDF, 1.2 MB" / "PDF، 1.2 ميغابايت" */}
            {!row.removedAt && row.hasFile && row.mime && (
              <>
                {" · "}
                <bdi>{row.mime === "application/pdf" ? "PDF" : t("Picture", "صورة")}</bdi>
                {row.bytes ? <>{t(", ", "، ")}<bdi>{sizeOf(row.bytes, t("en", "ar") === "ar")}</bdi></> : null}
              </>
            )}
            {!row.removedAt && !row.hasFile && <> · {t("No file", "لا يوجد ملف")}</>}
          </p>
          {!row.removedAt && row.hasFile && (
            <a
              href={documentFile(row.id)}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-flex items-center gap-1.5 rounded-lg px-2 py-1 -ms-2 text-sm font-semibold text-primary hover:bg-primary/10"
            >
              {row.mime === "application/pdf" ? t("Download file (PDF)", "تنزيل الملف (PDF)") : t("View file", "عرض الملف")}
            </a>
          )}
        </div>
        {/* the marks and the Contact button with room between them (gap-3), wrapping as whole pieces on a narrow card,
            the same in both directions (a gap has no side) */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <Badge tone={tone[status]}>{statusName(status)}</Badge>
          {row.removedAt && <Badge tone="grey">{t("Removed by the merchant", "حذفه التاجر")}</Badge>}
          {/* the merchant's email and mobile are asked for with the staff member's password (security F08), never in the list */}
          <ContactButton shopId={row.shopId} info={{ owner: row.ownerName, storePhone: row.storePhone }} />
        </div>
      </div>
      {shownNote && <p dir="auto" className="mt-3 whitespace-pre-line break-words rounded-xl bg-soft px-3 py-2 text-start text-sm">{shownNote}</p>}

      {/* a removed document has no file left to check: it stays only as a record */}
      {row.removedAt ? null : next ? (
        <form ref={sending.hold} onSubmit={save} className="mt-4 space-y-3 border-t border-dk-line pt-4">
          <label htmlFor={`doc-note-${row.id}`} className="block text-sm font-medium">
            {next === "rejected" ? t("Why it is rejected (the merchant sees this)", "سبب الرفض (يراه التاجر)") : t("Note for the merchant (optional)", "ملاحظة للتاجر (اختيارية)")}
          </label>
          {/* dir="auto": a note written in Arabic runs right to left from its first letter */}
          <textarea id={`doc-note-${row.id}`} className={area} rows={2} maxLength={STAFF_TEXT.documentNote} dir="auto" value={note} onChange={(e) => setNote(e.target.value)} />
          {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
          <div className="flex flex-wrap gap-2">
            <Btn type="submit" kind={next === "rejected" ? "danger" : "good"} disabled={busy}>
              {busy ? t("Saving…", "جارٍ الحفظ…") : next === "approved" ? t("Approve", "قبول") : t("Reject", "رفض")}
            </Btn>
            <Btn type="button" kind="ghost" disabled={busy} onClick={() => ask(() => setNext(null))}>{t("Cancel", "إلغاء")}</Btn>
          </div>
        </form>
      ) : (
        <div className="mt-4 flex flex-wrap gap-2 border-t border-dk-line pt-4">
          {/* approve is the mock-up's green pill, reject its pale-red one */}
          <Btn kind="good" onClick={() => { setNext("approved"); setNote(""); }}>{t("Approve", "قبول")}</Btn>
          <Btn kind="danger" onClick={() => { setNext("rejected"); setNote(""); }}>{t("Reject", "رفض")}</Btn>
        </div>
      )}
    </div>
  );
}
