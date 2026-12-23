"use client";

import { ShopAndOwner, ShopLink, ShopOnly, useUrlParam } from "@/components/diwan/shopBits";
import { useEffect, useState } from "react";
import { Accent, Empty, area, Badge, Btn, SaveBtn, card, field, Loaded, LoadMore, PageHead, send, useCreateOnce, useFmt, useMore, useT, type Tone, chip } from "@/components/diwan/ui";
import { saveFail, saveFailWords } from "@/components/diwan/saveFail";
import { useAskUnsaved } from "@/components/diwan/useUnsaved";
import { useLeaveCheck, useLeaveGuard } from "@/components/leaveGuard";
import { useSaveHold } from "@/components/saveHold";
import { useSaveState } from "@/components/StatefulButton";
import { ChangedMeanwhile } from "@/components/diwan/ChangedMeanwhile";
import { ComplaintsSkeleton } from "@/components/diwan/skeletons";
import { FilterBar } from "@/components/diwan/Filters";
import { oneOf, useListScroll, useListState } from "@/components/diwan/useListState";
import { REASON_WORDS, REPORT_LIMITS, REPORT_REASONS, type ReportReason } from "@/components/storeReports";
import { storeAddress } from "@/components/siteAddress";

/* Store reports: what customers sent with "Report this store" in a store's footer, and what staff found themselves.
   Staff check each one (New → Following up → Closed) and keep notes the reporter and the shop never see. Suspending a
   store is done on its shop page. Every change goes to the activity log. Live data from /api/diwan/complaints. */

type Status = "new" | "checking" | "closed";
type Row = {
  id: string;
  shopId: string;
  shopName: string;
  ownerName: string;
  shopSlug: string | null;
  shopStatus: "active" | "suspended" | null;
  shopReports: number;
  from: "customer" | "staff";
  contact: string;
  reason: ReportReason;
  body: string;
  status: Status;
  notes: string;
  handler: string | null;
  createdAt: string;
  updatedAt: string;
};
/* rows: the reports loaded so far ("Load more" asks for the ones before the last, next) */
type Data = { counts: Partial<Record<Status, number>>; rows: Row[]; next: string | null };

/* the mock-up's pills (html:1326): Lavender wash for new, pale yellow while it is followed up; closed is grey */
const tone: Record<Status, Tone> = { new: "primary", checking: "amber", closed: "grey" };
const FILTERS = ["open", "new", "checking", "closed", "all"] as const;
/* the tab and filters, kept in the address so Back from a store brings the list back as it was */
const LIST = { status: oneOf(FILTERS, "open"), reason: oneOf(["", ...REPORT_REASONS]), from: oneOf(["", "customer", "staff"]) };

export default function ComplaintsPage() {
  const t = useT();
  /* one store's reports only, from its page's "See all" (?shop=); every status then. "All" is then the starting tab,
     so a tab staff picked (even "To do") stays in the address for Back */
  const [shopParam, setShop] = useUrlParam("shop");
  const shop = /^\d+$/.test(shopParam) ? shopParam : "";
  const [list, setList] = useListState(LIST, undefined, shop ? { status: "all" } : undefined);
  const status = list.status as (typeof FILTERS)[number];
  const { reason, from } = list;
  /* another list can leave the open report out of it: asked first when its notes are not saved */
  const ask = useAskUnsaved("report");
  const setStatus = (x: (typeof FILTERS)[number]) => ask(() => setList({ status: x }));
  const setReason = (x: string) => ask(() => setList({ reason: x }));
  const setFrom = (x: string) => ask(() => setList({ from: x }));
  const [adding, setAdding] = useState(false);
  const s = useMore<Data>(`/api/diwan/complaints?${new URLSearchParams({ status, ...(reason ? { reason } : {}), ...(from ? { from } : {}), ...(shop ? { shop } : {}) })}`, (d) => (d.next ? `before=${d.next}` : null));
  useListScroll(s);

  const statusName = (x: (typeof FILTERS)[number]) =>
    ({ open: t("To do", "للمتابعة"), new: t("New", "جديد"), checking: t("Following up", "قيد المتابعة"), closed: t("Closed", "مغلق"), all: t("All", "الكل") })[x];

  return (
    <div>
      {/* the mock-up's heading (html:1326): «بلاغات من العملاء» with its accent, and the short line under it */}
      <PageHead
        title={t("Store reports", "بلاغات المتاجر")}
        headline={
          <>
            {t("Reports ", "بلاغات ")}
            <Accent>{t("from customers", "من العملاء")}</Accent>
          </>
        }
        sub={t("What customers reported about stores.", "ما أبلغ عنه العملاء عن المتاجر.")}
        actions={!adding && <Btn onClick={() => setAdding(true)}>{t("Add a report", "إضافة بلاغ")}</Btn>}
      />
      <ShopOnly id={shop} name={s.data?.rows[0] ? s.data.rows[0].shopName || s.data.rows[0].ownerName : null} onClear={() => ask(() => setShop(""))} />
      {adding && <AddReport onDone={(added) => { setAdding(false); if (added) s.reload(); }} />}

      {/* the status chips at the start of the row, the filters at its end (FilterBar); hidden while there is no report at
          all (the counts are every status's, whatever the filters), only the empty state then (owner, 16 Dec 2026) */}
      {!(s.data && Object.values(s.data.counts).every((n) => !n)) && (
      <FilterBar
        count={(reason ? 1 : 0) + (from ? 1 : 0)}
        onClear={() => ask(() => setList({ reason: "", from: "" }))}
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
        {/* PARITY: use <Gooey> for both lists (wip/gooey.js) */}
        <div className="grid gap-2 sm:grid-cols-2">
          <select className={field} value={reason} onChange={(e) => setReason(e.target.value)} aria-label={t("Reason", "السبب")}>
            <option value="">{t("Every reason", "كل الأسباب")}</option>
            {REPORT_REASONS.map((r) => (
              <option key={r} value={r}>{t(REASON_WORDS[r].en, REASON_WORDS[r].ar)}</option>
            ))}
          </select>
          <select className={field} value={from} onChange={(e) => setFrom(e.target.value)} aria-label={t("From", "المصدر")}>
            <option value="">{t("Customers and staff", "العملاء والفريق")}</option>
            <option value="customer">{t("From customers", "من العملاء")}</option>
            <option value="staff">{t("Found by staff", "وجدها الفريق")}</option>
          </select>
        </div>
      </FilterBar>
      )}

      <Loaded s={s} skeleton={<ComplaintsSkeleton />}>
        {(d) =>
          d.rows.length === 0 ? (
            <Empty title={t("No reports here.", "لا توجد بلاغات هنا.")} />
          ) : (
            <>
              <ReportTable reports={d.rows} statusName={statusName} onDone={s.reload} />
              <LoadMore s={s} />
            </>
          )
        }
      </Loaded>
    </div>
  );
}

/* The reports in one table, as the mock-up (html:1326): «المتجر / السبب / الحالة / متى», the day as «اليوم» / «أمس».
   A click on a row opens it under itself: what was written, who sent it, the store's own link (suspending is done
   there) and the handling (status and staff notes), one report at a time. */
function ReportTable({ reports, statusName, onDone }: { reports: Row[]; statusName: (x: Status) => string; onDone: () => void }) {
  const t = useT();
  const [openId, setOpenId] = useState<string | null>(null);
  const ask = useAskUnsaved("report");
  const th = "px-5 py-3.5 text-start text-[12px] font-medium text-dk-muted";
  return (
    <div className={`${card} overflow-x-auto p-0`}>
      <table className="w-full min-w-[640px] text-[13px]">
        <thead>
          <tr className="border-b border-dk-line">
            <th className={th}>{t("Store", "المتجر")}</th>
            <th className={th}>{t("Reason", "السبب")}</th>
            <th className={th}>{t("Status", "الحالة")}</th>
            <th className={th}>{t("When", "متى")}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-dk-line">
          {reports.map((row) => (
            <ReportRow
              key={row.id}
              row={row}
              statusName={statusName}
              open={openId === row.id}
              onToggle={() => ask(() => setOpenId(openId === row.id ? null : row.id))}
              onDone={() => {
                setOpenId(null);
                onDone();
              }}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ReportRow({ row, statusName, open, onToggle, onDone }: { row: Row; statusName: (x: Status) => string; open: boolean; onToggle: () => void; onDone: () => void }) {
  const t = useT();
  const f = useFmt();
  const suspended = row.shopStatus === "suspended";
  const td = "px-5 py-[11px] align-middle";
  return (
    <>
      <tr
        onClick={onToggle}
        aria-expanded={open}
        className={`cursor-pointer transition-colors hover:bg-dk-soft ${open ? "bg-dk-soft" : ""}`}
      >
        <td className={`${td} max-w-[16rem]`}>
          {/* the name opens the report under it like the rest of the row; the store's page is linked inside */}
          <button type="button" onClick={(e) => { e.stopPropagation(); onToggle(); }} aria-controls={`rf-${row.id}`} className="block max-w-full truncate text-start font-bold" dir="auto">
            {row.shopName || row.ownerName}
          </button>
        </td>
        <td className={td}>{t(REASON_WORDS[row.reason].en, REASON_WORDS[row.reason].ar)}</td>
        <td className={td}>
          <Badge tone={tone[row.status]}>{statusName(row.status)}</Badge>
        </td>
        <td className={`${td} whitespace-nowrap text-dk-muted`} title={f.dateTime(row.createdAt)}>{f.day(row.createdAt)}</td>
      </tr>
      {open && (
        <tr>
          <td colSpan={4} className="bg-dk-soft/60 px-5 pb-4 pt-1">
            <div id={`rf-${row.id}`} className="grid gap-3">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-dk-muted">
                <ShopAndOwner id={row.shopId} shop={row.shopName} owner={row.ownerName} />
                {row.shopSlug && <span dir="ltr">{storeAddress(row.shopSlug)}</span>}
                <span>
                  {f.dateTime(row.createdAt)} · {row.from === "staff" ? t("Found by staff", "وجده الفريق") : t("From a customer", "من عميل")}
                  {row.contact && <> · <span dir="ltr">{row.contact}</span></>}
                </span>
                {row.shopReports > 1 && <span>{t(`${f.num(row.shopReports)} reports about this store in all`, `${f.num(row.shopReports)} بلاغات عن هذا المتجر في المجموع`)}</span>}
                {suspended && <Badge tone="red">{t("Store suspended", "المتجر موقوف")}</Badge>}
                {/* the link says what can still be done there: suspend it, or nothing more when it is already suspended */}
                <ShopLink id={row.shopId} className="dk-link text-[12.5px]">
                  {suspended ? t("Open the store (already suspended)", "افتح المتجر (موقوف بالفعل)") : t("Open the store (suspend it there)", "افتح المتجر (الإيقاف من هناك)")}
                </ShopLink>
              </div>
              <p dir="auto" className="whitespace-pre-line break-words rounded-xl border border-dk-line bg-white px-3 py-2 text-start text-sm">{row.body}</p>
              <ReportForm row={row} statusName={statusName} onClose={onToggle} onDone={onDone} />
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

/* The handling of the open report. Drawn only while its row is open, so what is typed goes when the row closes: that,
   another row, a tab or leaving the page asks first (place "report"). */
function ReportForm({ row, statusName, onClose, onDone }: { row: Row; statusName: (x: Status) => string; onClose: () => void; onDone: () => void }) {
  const t = useT();
  const f = useFmt();
  const [status, setStatus] = useState<Status>(row.status);
  const [notes, setNotes] = useState(row.notes);
  /* what the form was filled from (sent with a save), and what another staff member saved meanwhile */
  const [was, setWas] = useState({ status: row.status, notes: row.notes });
  const [newer, setNewer] = useState<{ status: Status; notes: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const fill = (x: { status: Status; notes: string }) => {
    setStatus(x.status);
    setNotes(x.notes);
    setWas({ status: x.status, notes: x.notes });
    setNewer(null);
  };
  /* the list came again: a form nobody touched (or whose save is in it now) shows the report as it is; one being written stays */
  useEffect(() => {
    if ((status === was.status && notes === was.notes) || (status === row.status && notes === row.notes)) fill(row);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [row.status, row.notes]);
  /* Save shows the save reaching the server (StatefulButton.tsx); the row closes once it says "Saved" */
  const saving = useSaveState();
  /* nothing typed while it saves, or as it closes, is lost: the fields wait */
  const hold = useSaveHold<HTMLFormElement>(saving.state === "loading" || saving.state === "success");
  const changed = status !== was.status || notes !== was.notes;
  useLeaveCheck(() => changed, saving.state === "loading" || saving.state === "success", "report");

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving.state === "success") return;
    setBusy(true);
    saving.start();
    setErr("");
    setNewer(null);
    const r = await send(`/api/diwan/complaints/${row.id}`, "PATCH", { status, notes, was });
    setBusy(false);
    saving.finish(r.ok);
    if (r.ok) {
      /* as the server kept it (tidied); words typed since the press stay */
      const kept = r.data.now as { status: Status; notes: string };
      setWas(kept);
      setNotes((cur) => (cur === notes ? kept.notes : cur));
      saving.afterSaved(onDone);
    } else if (r.data?.result === "changed") setNewer(r.data.now);
    else setErr(t("That didn't work. Try again.", "لم ينجح ذلك. حاول مجددًا."));
  };

  return (
    <form ref={hold} onSubmit={save} className="rounded-xl border border-dk-line bg-white p-3">
      <div className="grid gap-3 sm:grid-cols-[12rem_1fr]">
        <div>
          <label htmlFor={`rs-${row.id}`} className="mb-1.5 block text-sm font-medium">{t("Status", "الحالة")}</label>
          {/* PARITY: use <Gooey> (wip/gooey.js) */}
          <select id={`rs-${row.id}`} className={field} value={status} onChange={(e) => setStatus(e.target.value as Status)}>
            {(["new", "checking", "closed"] as Status[]).map((x) => (
              <option key={x} value={x}>{statusName(x)}</option>
            ))}
          </select>
          {row.handler && <p className="mt-2 text-xs text-muted">{t(`Handled by ${row.handler}`, `يتابعه ${row.handler}`)} · {f.ago(row.updatedAt)}</p>}
        </div>
        <div>
          <label htmlFor={`rn-${row.id}`} className="mb-1.5 block text-sm font-medium">{t("Staff notes (only Bastah sees these)", "ملاحظات الفريق (لا يراها إلا بسطة)")}</label>
          <textarea id={`rn-${row.id}`} dir="auto" className={area} rows={2} maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
      </div>
      {err && <p role="alert" className="mt-2 text-sm text-red-600">{err}</p>}
      {newer && <p className="mt-2"><ChangedMeanwhile onLoad={() => fill(newer)} /></p>}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <SaveBtn type="submit" state={saving.state} disabled={!changed && saving.state === "idle"}>{t("Save", "حفظ")}</SaveBtn>
        <Btn type="button" kind="ghost" onClick={onClose} disabled={busy}>{t("Close", "إغلاق")}</Btn>
      </div>
    </form>
  );
}

/* A report staff found themselves: which shop (its number, its owner's email or its store link), why, and what */
function AddReport({ onDone }: { onDone: (added: boolean) => void }) {
  const t = useT();
  const [shop, setShop] = useState("");
  const [reason, setReason] = useState<ReportReason>("scam");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  /* made once: a retry after a lost answer gets the first one's answer (server/onceKey.ts) */
  const once = useCreateOnce();
  const leave = useLeaveGuard(!!(shop.trim() || body.trim()) || reason !== "scam", busy);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (body.trim().length < REPORT_LIMITS.min) return setErr(t(`Write at least ${REPORT_LIMITS.min} characters.`, `اكتب ${REPORT_LIMITS.min} أحرف على الأقل.`));
    if (!once.begin()) return;
    setBusy(true);
    setErr("");
    const sent = { shop: shop.trim(), reason, body };
    const r = await send("/api/diwan/complaints", "POST", { ...sent, requestKey: once.key(sent) });
    once.end();
    setBusy(false);
    if (r.ok) onDone(true);
    else
      setErr(
        r.data?.result === "no-shop"
          ? t("No store matches. Use the store's number, its owner's email or its store link.", "لا يوجد متجر مطابق. استخدم رقم المتجر أو بريد صاحبه أو رابط المتجر.")
          : saveFailWords(t, saveFail(r)),
      );
  };
  const label = "mb-1.5 block text-sm font-medium";

  return (
    <form onSubmit={submit} className={`${card} mb-4 space-y-4`}>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="ar-shop" className={label}>{t("Store (number, owner's email or store link)", "المتجر (الرقم أو بريد صاحبه أو رابطه)")}</label>
          <input id="ar-shop" dir="ltr" className={field} required maxLength={254} value={shop} onChange={(e) => setShop(e.target.value)} autoComplete="off" />
        </div>
        <div>
          <label htmlFor="ar-reason" className={label}>{t("Reason", "السبب")}</label>
          <select id="ar-reason" className={field} value={reason} onChange={(e) => setReason(e.target.value as ReportReason)}>
            {REPORT_REASONS.map((r) => (
              <option key={r} value={r}>{t(REASON_WORDS[r].en, REASON_WORDS[r].ar)}</option>
            ))}
          </select>
        </div>
      </div>
      <div>
        <label htmlFor="ar-body" className={label}>{t("What was found", "ما الذي وُجد")}</label>
        <textarea id="ar-body" dir="auto" className={area} rows={3} maxLength={REPORT_LIMITS.body} value={body} onChange={(e) => setBody(e.target.value)} />
      </div>
      {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
      <div className="flex flex-wrap gap-2">
        <Btn type="submit" disabled={busy}>{busy ? t("Saving…", "جارٍ الحفظ…") : t("Add report", "إضافة البلاغ")}</Btn>
        <Btn type="button" kind="ghost" disabled={busy} onClick={() => leave(() => onDone(false))}>{t("Cancel", "إلغاء")}</Btn>
      </div>
    </form>
  );
}
