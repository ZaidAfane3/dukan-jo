"use client";

import { STAFF_TEXT } from "@/components/limits";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { LEVEL_NAMES, LIMITS, shipCityOf, SHIP_LEVELS, type Bi, type BastahShip, type FastLevel, type ShipLevels, type ShipSpeed } from "@/components/diwan/platformSettings";
import { hourWords, LockMark, SpeedArt } from "@/components/ShipSpeed";
import { ChangedMeanwhile } from "@/components/diwan/ChangedMeanwhile";
import { NotSaved, saveFail, type SaveFail } from "@/components/diwan/saveFail";
import { useAskUnsaved, useUnsaved } from "@/components/diwan/useUnsaved";
import { useLeaveCheck } from "@/components/leaveGuard";
import { Dialog } from "@/components/diwan/dialogs";
import { Empty, area, Badge, Btn, SaveBtn, card, DataTable, field, Loaded, LoadMore, PageHead, send, td, useApi, useFmt, useMore, useT } from "@/components/diwan/ui";
import { useSaveState, type SaveState } from "@/components/StatefulButton";
import { ShipSkeleton } from "@/components/diwan/skeletons";
import { useUrlParam } from "@/components/diwan/shopBits";
import { ShipOrders } from "@/components/diwan/ShipOrders";
import { typedText, useListScroll, useListState } from "@/components/diwan/useListState";
import { latin } from "@/components/digits";
import { typedMoney } from "@/components/records";
import { dateText } from "@/components/jordanTime";
import { currencyWord, moneyText } from "@/components/moneyText";

/* Bastah Ship, Bastah's own delivery. Two tabs, kept in the address (?tab=settings) so a reload or a shared link opens
   the same one: Orders (the first), the customer orders of stores that deliver with it, for staff to pick up, deliver
   and mark (components/diwan/ShipOrders.tsx); and Settings. In Settings its standard price, the same for every city,
   comes first: the checkout charges it on every new order of a store that delivers with Bastah Ship (the server prices each order again from this
   setting, server/storeOrders.ts; an order already placed keeps the delivery fee it was placed with). Then the cities it
   picks up from and delivers to, its delivery speeds (standard, express, same day: Speeds), what merchants read about it,
   and the stores that use it. Everything is the one
   platform setting "dukkan_ship", saved with PUT /api/diwan/settings (checked by the server, written to the activity log
   with what it was before and the reason). */

type History = { id: string; at: string; by: string | null; reason: string | null; from: number; to: number };
/* cityCounts: the stores picking up from each city of value.cities (same order); goneCities: the pickup cities stores
   saved that are no longer on the list, with how many stores each */
type Data = {
  value: BastahShip; saved: boolean; updatedAt: string | null; by: string | null; stores: number; canSeeStores: boolean;
  /* every recorded price change, newest first: the first page, the id to ask for the older ones from (null: no more), and
     whether the price now is not where the newest one ended (a change was never recorded) */
  history: History[]; historyNext?: string | null; historyGap?: boolean;
  cityCounts?: number[]; goneCities?: { city: string; n: number }[];
};

export default function ShipPage() {
  const t = useT();
  const f = useFmt();
  const [tabParam, setTab] = useUrlParam("tab");
  const askUnsaved = useAskUnsaved();
  const tab = tabParam === "settings" ? "settings" : "orders";
  /* the settings load only when their tab is open */
  const s = useApi<Data>(tab === "settings" ? "/api/diwan/ship" : null);
  const tabs = [
    { key: "orders", label: t("Orders", "الطلبات") },
    { key: "settings", label: t("Settings", "الإعدادات") },
  ] as const;
  return (
    <div>
      <PageHead
        title={t("Bastah Ship", "شحن بسطة")}
        sub={
          tab === "settings" && s.data
            ? `${t("Bastah's own delivery.", "خدمة التوصيل الخاصة ببسطة.")} ${s.data.stores === 0 ? t("No store delivers with it yet.", "لا يوصّل بها أي متجر بعد.") : f.count(s.data.stores, ["store delivers with it.", "stores deliver with it."], { one: "يوصّل بها متجر واحد.", two: "يوصّل بها متجران.", few: "متاجر توصّل بها.", many: "متجرًا يوصّل بها." })}`
            : t("Bastah's own delivery.", "خدمة التوصيل الخاصة ببسطة.")
        }
      />
      <div role="tablist" aria-label={t("Bastah Ship", "شحن بسطة")} className="mb-6 flex flex-wrap gap-2">
        {tabs.map((x) => (
          <button
            key={x.key}
            type="button"
            role="tab"
            aria-selected={tab === x.key}
            onClick={() => tab !== x.key && askUnsaved(() => setTab(x.key === "orders" ? "" : x.key))}
            className={`rounded-full px-3.5 py-1.5 text-sm font-semibold transition ${tab === x.key ? "bg-ink text-onink" : "bg-card ring-1 ring-fg/10 hover:bg-soft"}`}
          >
            {x.label}
          </button>
        ))}
      </div>
      {tab === "orders" ? <ShipOrders /> : <Loaded s={s} skeleton={<ShipSkeleton />}>
        {(d) => (
          <div className="space-y-6">
            <PriceCard d={d} onSaved={s.reload} />
            <Speeds d={d} onSaved={s.reload} />
            <Rules d={d} onSaved={s.reload} />
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
              <Cities d={d} onSaved={s.reload} />
              <Words d={d} onSaved={s.reload} />
            </div>
            {d.canSeeStores ? (
              <Stores total={d.stores} />
            ) : (
              <p className={`${card} text-sm text-muted`}>{d.stores === 0 ? t("No store delivers with Bastah Ship yet.", "لا يوصّل أي متجر عبر شحن بسطة بعد.") : f.count(d.stores, ["store delivers with Bastah Ship.", "stores deliver with Bastah Ship."], { one: "يوصّل متجر واحد عبر شحن بسطة.", two: "يوصّل متجران عبر شحن بسطة.", few: "متاجر توصّل عبر شحن بسطة.", many: "متجرًا يوصّل عبر شحن بسطة." })}</p>
            )}
          </div>
        )}
      </Loaded>}
    </div>
  );
}

/* who changed the setting last, and when (as Platform settings shows it) */
function ChangedLine({ d }: { d: Data }) {
  const t = useT();
  const f = useFmt();
  return (
    <span className="text-xs text-muted">
      {d.updatedAt
        ? t(`Changed ${f.dateTime(d.updatedAt)}${d.by ? ` by ${d.by}` : ""}`, `عُدّل ${f.dateTime(d.updatedAt)}${d.by ? ` بواسطة ${d.by}` : ""}`)
        : d.history.length
          ? /* changes were recorded but the saved setting is gone: never "never changed" above a change */
            t("The saved setting wasn't found, so Bastah Ship uses the starting values.", "لم يُعثر على الإعداد المحفوظ، لذا يستخدم شحن بسطة القيم الأولى.")
          : t("Never changed: the starting value", "لم يُعدّل: القيمة الأولى")}
    </span>
  );
}

/** Saves only the part of the Bastah Ship setting one card changes; the server merges it into what is saved now, so
    another card's save never undoes it. `was`: the same part as this card started from; when another was saved since, it is
    refused ("changed") and `newer` gets the value saved now. Resolves to "" when saved, or what went wrong; `kept` gets the
    whole value the server saved (after its own clean-up, e.g. a city written twice kept once). */
async function saveShip(part: Partial<BastahShip>, was: Partial<BastahShip>, newer: (v: BastahShip) => void, reason = "", kept?: (v: BastahShip) => void, renamed?: { from: string; to: string }[]): Promise<"" | "changed" | "speed-cities" | SaveFail> {
  const r = await send("/api/diwan/settings", "PUT", { key: "dukkan_ship", part, was, reason, ...(renamed?.length ? { renamed } : {}) });
  if (r.ok && r.data?.value) kept?.(r.data.value as BastahShip);
  if (r.status === 409 && r.data?.result === "changed") {
    newer(r.data.value as BastahShip);
    return "changed";
  }
  /* "speed-cities": the cities' change would leave a switched-on speed with no city (the server refuses it) */
  return r.ok ? "" : r.status === 400 && r.data?.result === "speed-cities" ? "speed-cities" : saveFail(r);
}

/** A card's draft of one saved value. When the saved value changes (any card saved, the page reloaded it), the draft
    follows it only if it had no unsaved edits; unfinished edits are kept. The third is the saved value the draft started
    from, sent with a save (`was`): kept edits still stand on the old one, so the server can say it changed meanwhile. */
function useDraft<T>(saved: T): [T, React.Dispatch<React.SetStateAction<T>>, React.RefObject<T>] {
  const [draft, setDraft] = useState(saved);
  const base = useRef(saved);
  const shown = useRef(draft);
  useEffect(() => {
    shown.current = draft;
  }, [draft]);
  /* leaving the page or the tab asks while the draft is not saved */
  useLeaveCheck(() => JSON.stringify(shown.current) !== JSON.stringify(base.current));
  const now = JSON.stringify(saved);
  useEffect(() => {
    const cur = JSON.stringify(shown.current);
    if (cur !== JSON.stringify(base.current) && cur !== now) return;
    base.current = JSON.parse(now) as T;
    setDraft(base.current);
  }, [now]);
  return [draft, setDraft, base];
}

/* ---------------- the price ---------------- */

function PriceCard({ d, onSaved }: { d: Data; onSaved: () => void }) {
  const t = useT();
  const f = useFmt();
  const [open, setOpen] = useState(false);
  const [price, setPrice] = useState("");
  const [reason, setReason] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "changed" | "speed-cities" | SaveFail>("idle");
  /* the price the box was opened on, and a newer one another staff member saved meanwhile */
  const [was, setWas] = useState(0);
  const [newer, setNewer] = useState(0);
  /* "Save the price" shows the save reaching the server (StatefulButton.tsx); the box closes once it says "Saved" */
  const button = useSaveState();
  /* on its way, or saved and about to close: nothing typed then is lost */
  const held = button.state === "loading" || button.state === "success";
  useUnsaved(open ? { price, reason } : null, was, held, "price");
  const askUnsaved = useAskUnsaved("price");
  const close = () => askUnsaved(() => setOpen(false));
  /* the price the server just confirmed, shown at once over the page it was saved on: the reload behind it takes a moment
     on a slow connection, and until then the big price would still be the old one next to "Price saved". The fresh page
     replaces it. */
  const [justSaved, setJustSaved] = useState<{ on: Data; price: number } | null>(null);
  const current = justSaved && justSaved.on === d ? justSaved.price : d.value.price;
  /* the older price changes loaded with "Show older", kept only while the page they follow is the one shown (a reload
     starts again from the newest) */
  const [older, setOlder] = useState<{ on: Data; rows: History[]; next: string | null } | null>(null);
  const [olderState, setOlderState] = useState<"idle" | "busy" | "failed">("idle");
  const mine = older && older.on === d ? older : null;
  const history = mine ? [...d.history, ...mine.rows] : d.history;
  const next = mine ? mine.next : (d.historyNext ?? null);
  const showOlder = async () => {
    if (!next || olderState === "busy") return;
    setOlderState("busy");
    const r = await fetch(`/api/diwan/ship?before=${encodeURIComponent(next)}`, { credentials: "same-origin", cache: "no-store" }).catch(() => null);
    const j = r?.ok ? await r.json().catch(() => null) : null;
    if (!j || !Array.isArray(j.rows)) return setOlderState("failed");
    setOlder({ on: d, rows: [...(mine?.rows ?? []), ...j.rows], next: j.next ?? null });
    setOlderState("idle");
  };
  const start = () => {
    setPrice(String(current));
    setWas(current);
    setReason("");
    setState("idle");
    button.reset();
    setOpen(true);
  };
  /* the same rules as the server (platformSettings.ts dukkan_ship): 0 to LIMITS.shipPrice JOD, at most 3 decimals */
  const n = Number(price);
  const ok = /^\d{1,3}(\.\d{1,3})?$/.test(price.trim()) && n >= 0 && n <= LIMITS.shipPrice;
  const same = ok && n === (open ? was : current);
  const submit = async () => {
    if (!ok || same || state === "busy" || button.state === "success") return;
    setState("busy");
    button.start();
    /* the price the server kept (its answer), or the one sent when the answer has none */
    let kept = n;
    const why = await saveShip({ price: n }, { price: was }, (v) => setNewer(v.price), reason.trim(), (v) => {
      if (typeof v.price === "number") kept = v.price;
    });
    button.finish(!why);
    if (why) return setState(why);
    setJustSaved({ on: d, price: kept });
    setState("idle");
    button.afterSaved(() => setOpen(false));
    onSaved();
  };
  return (
    <section className={`${card} p-6`}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-base font-bold">{t("Standard delivery price", "سعر التوصيل العادي")}</h2>
          <p className="mt-0.5 text-sm text-muted">{t("The same for every city. Faster speeds have their own prices.", "السعر نفسه لكل المدن. وللسرعات الأسرع أسعارها.")}</p>
          <p className="mt-4 text-5xl font-extrabold tabular-nums tracking-tight">{f.jod(current)}</p>
          <p className="mt-2 text-sm text-muted">{t("What a customer pays for standard delivery on each order from a store that delivers with Bastah Ship.", "ما يدفعه العميل للتوصيل العادي في كل طلب من متجر يوصّل عبر شحن بسطة.")}</p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <Btn onClick={start}>{t("Change the price", "تغيير السعر")}</Btn>
        </div>
      </div>
      <div className="mt-4 border-t border-fg/10 pt-3">
        <ChangedLine d={d} />
      </div>

      <h3 className="mt-6 text-sm font-semibold">{t("Price changes", "تغييرات السعر")}</h3>
      {d.historyGap && (
        <p className="mt-2 text-xs text-muted">
          {d.history.length
            ? t(
                `Some changes weren't recorded: the newest change listed ends at ${f.jod(d.history[0].to)}, but the price is ${f.jod(d.value.price)}.`,
                `بعض التغييرات لم تُسجَّل: آخر تغيير في القائمة ينتهي عند ${f.jod(d.history[0].to)}، لكن السعر ${f.jod(d.value.price)}.`,
              )
            : t("Earlier changes weren't recorded.", "تغييرات سابقة لم تُسجَّل.")}
        </p>
      )}
      {history.length ? (
        <ul className="mt-2 divide-y divide-fg/[0.06] text-sm">
          {history.map((h) => (
            <li key={h.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2.5">
              <span className="font-semibold tabular-nums">
                {/* one arrow, read out as "to" (never the arrow and the word both) */}
                {f.jod(h.from)} <span role="img" aria-label={t("to", "إلى")} className="text-muted rtl:inline-block rtl:-scale-x-100">→</span> {f.jod(h.to)}
              </span>
              <span className="text-muted">{h.by ?? t("Someone removed", "عضو محذوف")}</span>
              <span className="text-muted">{f.dateTime(h.at)}</span>
              {h.reason && <span className="w-full text-xs text-muted">{t("Reason: ", "السبب: ")}<bdi>{h.reason}</bdi></span>}
            </li>
          ))}
        </ul>
      ) : d.historyGap ? null : (
        <div className="mt-2">
          <Empty title={t("The price has not been changed yet.", "لم يتغير السعر بعد.")} compact />
        </div>
      )}
      {next && (
        <div className="mt-3 flex flex-col items-start gap-1">
          <Btn kind="ghost" onClick={showOlder} disabled={olderState === "busy"}>
            {olderState === "busy" ? t("Loading…", "جارٍ التحميل…") : t("Show older changes", "عرض التغييرات الأقدم")}
          </Btn>
          {olderState === "failed" && <p role="alert" className="text-xs text-red-600">{t("Couldn't load more. Try again.", "تعذّر تحميل المزيد. حاول مجددًا.")}</p>}
        </div>
      )}

      {open && (
        <Dialog
          title={t("Change the delivery price", "تغيير سعر التوصيل")}
          body={t("The standard speed's price, the same for every city.", "سعر السرعة العادية، نفسه لكل المدن.")}
          onClose={close}
          onSubmit={submit}
          busy={state === "busy"}
          footer={
            <>
              <Btn type="button" kind="ghost" onClick={close} disabled={state === "busy"}>{t("Cancel", "إلغاء")}</Btn>
              <SaveBtn type="submit" state={button.state} disabled={(!ok || same) && button.state === "idle"}>{t("Save the price", "حفظ السعر")}</SaveBtn>
            </>
          }
        >
          <label htmlFor="ship-price" className="mb-1 block text-sm font-medium">{t("Price per order", "السعر لكل طلب")}</label>
          <div className="flex items-center gap-2">
            <input
              id="ship-price"
              data-autofocus
              /* a text box, not type="number": a price typed in Arabic digits (٠-٩) becomes Latin digits instead of being
                 refused by the browser (the check below holds it to 0 to the highest price, 3 decimals) */
              type="text"
              inputMode="decimal"
              dir="ltr"
              className={`${field} max-w-[10rem] text-lg font-semibold tabular-nums`}
              value={price}
              readOnly={held}
              onChange={(x) => setPrice(typedMoney(x.target.value))}
              aria-invalid={!ok}
              aria-describedby="ship-price-help"
            />
            <span className="text-sm font-semibold text-muted">{t(currencyWord("en"), currencyWord("ar"))}</span>
          </div>
          <p id="ship-price-help" className={`mt-1 text-xs ${ok ? "text-muted" : "text-red-600"}`}>
            {t(`From 0 to ${LIMITS.shipPrice} JOD, up to 3 decimals. 0 is free delivery.`, `من 0 إلى ${LIMITS.shipPrice} د.أ، حتى 3 خانات عشرية. 0 يعني توصيلًا مجانيًا.`)}
          </p>
          <label htmlFor="ship-reason" className="mb-1 mt-4 block text-sm font-medium">{t("Reason (optional, kept in the staff log)", "السبب (اختياري، يُحفظ في سجل الفريق)")}</label>
          <textarea id="ship-reason" dir="auto" rows={2} maxLength={STAFF_TEXT.shipNote} className={area} value={reason} readOnly={held} onChange={(x) => setReason(x.target.value)} />
          {ok && !same && (
            <p className="mt-4 rounded-xl bg-primary/10 px-3 py-2 text-sm ring-1 ring-primary/25">
              {t(`New orders will be charged ${f.jod(n)} for delivery; orders already placed keep their price.`, `ستُحتسب ${f.jod(n)} للتوصيل على الطلبات الجديدة؛ والطلبات السابقة تبقى بسعرها.`)}
            </p>
          )}
          {state === "invalid" && <p role="alert" className="mt-3 text-sm text-red-600">{t("Not saved: the server refused this price.", "لم يُحفظ: رفض الخادم هذا السعر.")}</p>}
          {state === "changed" && (
            <p className="mt-3">
              <ChangedMeanwhile
                onLoad={() => {
                  setPrice(String(newer));
                  setWas(newer);
                  setJustSaved({ on: d, price: newer });
                  setState("idle");
                  onSaved();
                }}
              />
            </p>
          )}
          {state !== "invalid" && <p className="mt-3 empty:hidden"><NotSaved state={state} /></p>}
        </Dialog>
      )}
    </section>
  );
}

/* ---------------- cities and words ---------------- */

/* A list of English and Arabic lines (cities, points) edited as rows */
function BiRows({ name, rows, setRows, max, maxRows, add }: { name: string; rows: Bi[]; setRows: (v: Bi[]) => void; max: number; maxRows: number; add: string }) {
  const t = useT();
  return (
    <div className="space-y-2">
      {rows.map((r, i) => (
        <div key={i} className="flex items-center gap-2">
          <input aria-label={`${name} ${i + 1} (${t("English", "إنجليزي")})`} dir="ltr" className={field} maxLength={max} value={r.en} onChange={(x) => setRows(rows.map((y, j) => (j === i ? { ...y, en: x.target.value } : y)))} />
          <input aria-label={`${name} ${i + 1} (${t("Arabic", "عربي")})`} dir="rtl" className={field} maxLength={max} value={r.ar} onChange={(x) => setRows(rows.map((y, j) => (j === i ? { ...y, ar: x.target.value } : y)))} />
          <button type="button" onClick={() => setRows(rows.filter((_, j) => j !== i))} className="shrink-0 text-sm text-red-600 hover:underline">{t("Remove", "حذف")}</button>
        </div>
      ))}
      {rows.length < maxRows && (
        <button type="button" onClick={() => setRows([...rows, { en: "", ar: "" }])} className="text-sm font-semibold text-primary hover:underline">{add}</button>
      )}
    </div>
  );
}

/** After a save: the draft becomes what the server kept, unless it was edited again while the save was running (then
    the newer edits stay, still unsaved) */
const keepNewer = <T,>(cur: T, sent: T, kept: T): T => (JSON.stringify(cur) === JSON.stringify(sent) ? kept : cur);

/* empty rows are left out; a row with only one language is sent as it is, so the server refuses it and nothing half written is saved */
const filled = <T extends Bi>(l: T[]): T[] => l.filter((x) => x.en.trim() || x.ar.trim());

/* `fill`: puts a saved value into the card's drafts (another staff member's, when he asks for it) */
function useSave(onSaved: () => void, fill: (v: BastahShip) => void) {
  const [state, setState] = useState<"idle" | "busy" | "saved" | SaveFail | "speed-cities" | "changed">("idle");
  const [newer, setNewer] = useState<BastahShip | null>(null);
  const load = () => {
    if (newer) fill(newer);
    setNewer(null);
    setState("idle");
    onSaved();
  };
  /* the card's Save shows the save reaching the server (StatefulButton.tsx); `state` keeps why it was not kept */
  const button = useSaveState();
  useLeaveCheck(() => false, state === "busy");
  /* `kept`: the card shows what the server really saved, not what was typed */
  const save = async (part: Partial<BastahShip>, was: Partial<BastahShip>, kept?: (v: BastahShip) => void, renamed?: { from: string; to: string }[]) => {
    setState("busy");
    button.start();
    const why = await saveShip(part, was, setNewer, "", kept, renamed);
    button.finish(!why);
    if (why === "speed-cities") {
      /* refused because the cities changed since this page loaded them (another staff member, another tab): the page
         asks for them again, so the card shows the speed with no city left and a retry is not refused the same way */
      setState("speed-cities");
      return onSaved();
    }
    if (why) return setState(why);
    setState("saved");
    setTimeout(() => setState((x) => (x === "saved" ? "idle" : x)), 2500);
    onSaved();
  };
  return { state, button: button.state, save, load };
}

function SaveRow({ state, button, onSave, onLoad, d }: { state: string; button: SaveState; onSave: () => void; onLoad: () => void; d: Data }) {
  const t = useT();
  return (
    <div className="mt-5 flex flex-wrap items-center gap-3">
      <SaveBtn onClick={onSave} state={button}>{t("Save", "حفظ")}</SaveBtn>
      <NotSaved state={state} />
      {state === "changed" && <ChangedMeanwhile onLoad={onLoad} />}
      {state === "speed-cities" && (
        <span role="alert" className="text-sm text-red-600">
          {t("Not saved: a delivery speed that is on would have no city left. Give it another city under Speeds, or switch it off, first.", "لم يُحفظ: ستبقى سرعة توصيل مفعّلة بلا أي مدينة. اختر لها مدينة أخرى في السرعات، أو أوقفها، أولًا.")}
        </span>
      )}
      <span className="ms-auto"><ChangedLine d={d} /></span>
    </div>
  );
}

/* a city row of the Cities card: `was`, the English name it was saved with (none: a row added here), so a city renamed
   in place is sent as a rename and the speeds running in it keep it (server: platformSettings cityMoves, followSpeedCities) */
type CityRow = Bi & { was?: string };
const cityRows = (l: Bi[]): CityRow[] => l.map((c) => ({ ...c, was: c.en }));

function Cities({ d, onSaved }: { d: Data; onSaved: () => void }) {
  const t = useT();
  const f = useFmt();
  const saved = useMemo(() => cityRows(d.value.cities), [d.value.cities]);
  const [rows, setRows, base] = useDraft(saved);
  const s = useSave(onSaved, (v) => setRows((base.current = cityRows(v.cities))));
  const onSave = () => {
    const sent = filled(rows);
    const renamed = sent.flatMap((r) => (r.was && r.en.trim() && r.en.trim() !== r.was ? [{ from: r.was, to: r.en.trim() }] : []));
    void s.save({ cities: sent.map(({ en, ar }) => ({ en, ar })) }, { cities: base.current.map(({ en, ar }) => ({ en, ar })) }, (v) => {
      base.current = cityRows(v.cities);
      setRows((cur) => keepNewer(cur, rows, cityRows(v.cities)));
    }, renamed);
  };
  return (
    <section className={card}>
      <h2 className="text-base font-bold">{t("Cities", "المدن")}</h2>
      <p className="mt-0.5 text-sm text-muted">
        {t("Where Bastah Ship picks orders up from a store and delivers them to customers: one list for both. A customer outside these cities can't choose delivery.", "المدن التي يستلم منها شحن بسطة الطلبات من المتجر ويوصّلها إلى العملاء: قائمة واحدة للاثنين. العميل خارج هذه المدن لا يستطيع اختيار التوصيل.")}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        {d.value.cities.map((c, i) => (
          <span key={c.en} className="rounded-full bg-soft px-3 py-1 text-sm font-medium ring-1 ring-fg/10">
            {t(c.en, c.ar)}
            {/* a real space before "·" (not only a margin), so the words never run together, copied or read aloud */}
            {d.cityCounts && " "}
            {d.cityCounts && (
              <span className="ms-0.5 text-xs font-normal tabular-nums text-muted" title={t("Stores picking up from it", "متاجر يُستلم منها")}>
                {/* none: the number alone («إربد · 0»), the chip's title says what it counts */}
                {(d.cityCounts[i] ?? 0) === 0 ? `· ${f.num(0)}` : `· ${f.count(d.cityCounts[i] ?? 0, ["store", "stores"], { one: "متجر واحد", two: "متجران", few: "متاجر", many: "متجرًا" })}`}
              </span>
            )}
          </span>
        ))}
      </div>
      {/* stores whose saved pickup city was taken off the list: counted apart, never under a city Bastah Ship serves */}
      {!!d.goneCities?.length && (
        <div className="mt-3 rounded-xl bg-amber-500/10 px-4 py-3 text-sm ring-1 ring-amber-500/25">
          <p className="font-semibold text-amber-900">{t("Pickup cities no longer served", "مدن استلام لم تعد مخدومة")}</p>
          <p className="mt-0.5 text-xs text-muted">
            {t("These stores still have a city taken off the list. Their merchants are asked to choose another one.", "هذه المتاجر ما زالت على مدينة حُذفت من القائمة، ويُطلب من تجارها اختيار مدينة أخرى.")}
          </p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {d.goneCities.map((g) => (
              <li key={g.city} className="rounded-full bg-card px-3 py-1 font-medium ring-1 ring-amber-500/30">
                <bdi>{g.city}</bdi>{" "}
                <span className="ms-0.5 text-xs font-normal tabular-nums text-muted">{`· ${f.count(g.n, ["store", "stores"], { one: "متجر واحد", two: "متجران", few: "متاجر", many: "متجرًا" })}`}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="mt-5">
        <p className="mb-2 text-sm font-medium">{t("Edit the list (English, Arabic)", "تعديل القائمة (إنجليزي، عربي)")}</p>
        <BiRows name={t("City", "مدينة")} rows={rows} setRows={setRows} max={LIMITS.city} maxRows={LIMITS.shipCities} add={t("+ Add a city", "+ إضافة مدينة")} />
      </div>
      <SaveRow d={d} state={s.state} button={s.button} onSave={onSave} onLoad={s.load} />
    </section>
  );
}

function Words({ d, onSaved }: { d: Data; onSaved: () => void }) {
  const t = useT();
  const [policy, setPolicy, basePolicy] = useDraft(d.value.policy);
  const [features, setFeatures, baseFeatures] = useDraft(d.value.features);
  const s = useSave(onSaved, (v) => {
    setPolicy((basePolicy.current = v.policy));
    setFeatures((baseFeatures.current = v.features));
  });
  return (
    <section className={card}>
      <h2 className="text-base font-bold">{t("What merchants read", "ما يقرؤه التجار")}</h2>
      <p className="mt-0.5 text-sm text-muted">{t("Shown with the price when a merchant chooses how to deliver (setup and the Delivery page).", "يظهر مع السعر عندما يختار التاجر طريقة التوصيل (الإعداد وصفحة التوصيل).")}</p>
      <p className="mb-1 mt-4 text-sm font-medium">{t("Short line under the price", "سطر قصير تحت السعر")}</p>
      <div className="grid gap-2 sm:grid-cols-2">
        <LineArea id="ship-policy-en" label={t("Short line (English)", "السطر القصير (إنجليزي)")} value={policy.en} onChange={(v) => setPolicy({ ...policy, en: v })} />
        <LineArea id="ship-policy-ar" label={t("Short line (Arabic)", "السطر القصير (عربي)")} value={policy.ar} onChange={(v) => setPolicy({ ...policy, ar: v })} />
      </div>
      <p className="mb-2 mt-4 text-sm font-medium">{t("What it includes (English, Arabic)", "ما تشمله (إنجليزي، عربي)")}</p>
      <BiRows name={t("Point", "ميزة")} rows={features} setRows={setFeatures} max={LIMITS.shipFeature} maxRows={LIMITS.shipFeatures} add={t("+ Add a point", "+ إضافة ميزة")} />
      <SaveRow
        d={d}
        state={s.state}
        button={s.button}
        onLoad={s.load}
        onSave={() => {
          /* a line over the limit is refused here (its message is under it), never cut short on the way to the server */
          if (lineLength(policy.en) > LIMITS.shipPolicy || lineLength(policy.ar) > LIMITS.shipPolicy) {
            document.getElementById(lineLength(policy.en) > LIMITS.shipPolicy ? "ship-policy-en" : "ship-policy-ar")?.focus();
            return;
          }
          void s.save({ policy, features: filled(features) }, { policy: basePolicy.current, features: baseFeatures.current }, (v) => { basePolicy.current = v.policy; baseFeatures.current = v.features; setPolicy((cur) => keepNewer(cur, policy, v.policy)); setFeatures((cur) => keepNewer(cur, features, v.features)); });
        }}
      />
    </section>
  );
}

/* ---------------- delivery speeds ---------------- */

/* The speeds as the card edits them: prices as typed (text, so Arabic digits work), the rest as saved; standard's price
   is Bastah Ship's own price (the card above edits it too, with its history) */
type SpeedDraft = Omit<ShipSpeed, "price"> & { price: string };
type LevelsDraft = { on: boolean; standard: { time: Bi; price: string }; express: SpeedDraft; sameDay: SpeedDraft & { cutoff: number } };
const fils = (n: number) => moneyText(n, { fils: true });
const draftOf = (l: ShipLevels, price: number): LevelsDraft => ({
  on: l.on,
  standard: { time: { ...l.standard.time }, price: fils(price) },
  express: { ...l.express, price: fils(l.express.price) },
  sameDay: { ...l.sameDay, price: fils(l.sameDay.price) },
});
/* the same money rule as the price above and the server (0 to LIMITS.shipPrice JOD, up to 3 decimals) */
const okPrice = (v: string) => /^\d{1,3}(\.\d{1,3})?$/.test(v.trim()) && Number(v) <= LIMITS.shipPrice;
const okTime = (v: string) => lineLength(v) > 0 && lineLength(v) <= LIMITS.shipTime;
/* the cut-off hours offered (Jordan time), and the saved one if staff ever set another */
const CUTOFFS = [10, 11, 12, 13, 14, 15, 16];

/** A switch, read by screen readers as one (the ways to pay on the settings page use the same) */
// PARITY: use GlassSwitch (the mock-up's Liquid Glass switch, from build-shared)
function Switch({ on, label, onChange }: { on: boolean; label: string; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${on ? "bg-ink" : "bg-fg/20"}`}
    >
      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all motion-reduce:transition-none ${on ? "start-[1.375rem]" : "start-0.5"}`} />
    </button>
  );
}

/** «سرعات التوصيل»: the speed choice as a whole (off: merchants see no speeds section and customers pay the standard
    price only, the server holds to it too), then one row per speed: standard (always on, Bastah Ship's price, every city),
    express and same day (each switched on or off, priced, timed and limited to cities; same day stops at its last order
    time, Jordan time). Saved as `levels` (and standard's price as `price`) of the dukkan_ship setting: the server checks
    it again and writes it to the staff log with what it was. Every value is a sample until the owner decides. */
function Speeds({ d, onSaved }: { d: Data; onSaved: () => void }) {
  const t = useT();
  const lang = t("en", "ar") as "en" | "ar";
  const [draft, setDraft, base] = useDraft(draftOf(d.value.levels, d.value.price));
  /* standard's price is also changed by the price card above: when the saved price moves while this card holds other
     unsaved edits (useDraft keeps those), the price here follows it unless it was changed here, so Save never sends
     back the old price */
  const lastPrice = useRef(d.value.price);
  useEffect(() => {
    const before = lastPrice.current;
    if (d.value.price === before) return;
    lastPrice.current = d.value.price;
    if (Number(draft.standard.price) !== before) return;
    const follow = (x: LevelsDraft): LevelsDraft => ({ ...x, standard: { ...x.standard, price: fils(d.value.price) } });
    base.current = follow(base.current);
    setDraft(follow);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d.value.price]);
  const s = useSave(onSaved, (v) => setDraft((base.current = draftOf(v.levels, v.price))));
  const [tried, setTried] = useState(false);
  /* the time of the last save made here: the staff log line under Save */
  const [logged, setLogged] = useState<string | null>(null);
  const served = d.value.cities;
  type K = (typeof SHIP_LEVELS)[number];
  const priceOf = (k: K) => draft[k].price;
  const badPrice = (k: K) => !okPrice(priceOf(k));
  const badTime = (k: K, l: "en" | "ar") => !okTime(draft[k].time[l]);
  /* a faster speed switched on with no city Bastah Ship serves (switched on again after its cities were emptied, or its
     only city taken off while this draft was open; a city renamed meanwhile is still that city: shipCityOf): the server
     refuses it (platformSettings speedsWithoutCity), so it is stopped here first */
  const noCity = (k: K) => k !== "standard" && draft.on && draft[k].on && draft[k].cities !== null && !draft[k].cities.some((c) => shipCityOf(d.value, c));
  const anyBad = SHIP_LEVELS.some((k) => badPrice(k) || badTime(k, "en") || badTime(k, "ar") || noCity(k));
  const set = (k: K, part: Record<string, unknown>) => setDraft((x) => ({ ...x, [k]: { ...x[k], ...part } }));
  const save = () => {
    setTried(true);
    if (anyBad) {
      /* after the page drew the messages: the first wrong box gets the cursor */
      requestAnimationFrame(() => document.querySelector<HTMLElement>("#ship-speeds [aria-invalid='true']")?.focus());
      return;
    }
    const speed = (x: SpeedDraft): ShipSpeed => ({ on: x.on, price: Number(x.price), time: x.time, cities: x.cities });
    const levelsOf = (x: LevelsDraft): ShipLevels => ({ on: x.on, standard: { time: x.standard.time }, express: speed(x.express), sameDay: { ...speed(x.sameDay), cutoff: x.sameDay.cutoff } });
    const sent = draft;
    /* standard's price goes only when it was changed here: otherwise a price just saved by the card above (with its
       reason) would be put back to the one this card read before */
    const price = Number(draft.standard.price);
    const wasPrice = Number(base.current.standard.price);
    const priced = price !== wasPrice;
    void s.save({ ...(priced ? { price } : {}), levels: levelsOf(draft) }, { ...(priced ? { price: wasPrice } : {}), levels: levelsOf(base.current) }, (v) => {
      base.current = draftOf(v.levels, v.price);
      setDraft((cur) => keepNewer(cur, sent, draftOf(v.levels, v.price)));
      setLogged(dateText(Date.now(), "en", "time24"));
      /* PARITY: use toast (the mock-up's corner toast «تم الحفظ» · «سرعات التوصيل» / "Saved" · "Delivery speeds") */
    });
  };
  const label = "grid gap-1.5 text-[11.5px] font-semibold text-muted";
  const box = `${field} !h-10 text-[13px] text-fg`;
  return (
    <section id="ship-speeds" className={`${card} grid gap-4 p-6 sm:px-7`}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 max-w-2xl">
          <h2 className="text-base font-bold">{t("Delivery speeds", "سرعات التوصيل")}</h2>
          <p className="mt-1 text-[13px] leading-relaxed text-muted">
            {t(
              "Turn each speed on and set its price, time and cities. What you turn off here disappears from merchants' Delivery page and from checkout.",
              "شغّل كل سرعة وحدّد سعرها ومدتها ومدنها. ما توقفه هنا يختفي من صفحة التوصيل عند التجار ومن صفحة الدفع.",
            )}
          </p>
        </div>
        <span className="flex items-center gap-2.5 whitespace-nowrap rounded-full bg-soft py-2 pe-2 ps-3.5 text-[13px] font-semibold">
          {t("Delivery speeds", "سرعات التوصيل")}
          <Switch on={draft.on} label={t("Delivery speeds", "سرعات التوصيل")} onChange={(v) => setDraft((x) => ({ ...x, on: v }))} />
        </span>
      </div>
      {!draft.on && (
        <p role="status" className="rounded-xl bg-lavender-tint/55 px-3.5 py-2.5 text-[12.5px] font-semibold text-brand-ink">
          {t("Speeds are off: merchants don't see the speeds section, and customers pay the standard delivery price only.", "السرعات متوقفة: التجار لا يرون قسم السرعات، والعملاء يدفعون سعر التوصيل العادي فقط.")}
        </p>
      )}

      <div className={`grid gap-3 transition-opacity duration-300 ${draft.on ? "" : "pointer-events-none opacity-45"}`} aria-disabled={!draft.on || undefined}>
        {SHIP_LEVELS.map((k) => {
          const name = t(LEVEL_NAMES[k].en, LEVEL_NAMES[k].ar);
          const fast = k !== "standard" ? (k as FastLevel) : null;
          const on = fast ? draft[fast].on : true;
          /* the cities it runs in: null is every city Bastah Ship serves (new ones too) */
          /* a city the draft still names as it was before a rename made while it was open counts as the city it is now
             (platformSettings shipCityOf; the server moves it the same way when saved: followSpeedCities) */
          const picked = fast ? draft[fast].cities : null;
          const list = picked ? served.filter((c) => picked.some((x) => shipCityOf(d.value, x)?.en === c.en)).map((c) => c.en) : served.map((c) => c.en);
          return (
            <div key={k} className={`grid gap-4 rounded-[18px] border border-fg/10 p-4 transition-colors duration-300 md:grid-cols-[200px_minmax(0,1fr)] ${on ? "bg-white" : "bg-soft"}`}>
              <div className="grid content-start gap-2">
                <div className="flex items-center justify-between gap-2">
                  <b className="text-[15px] font-bold">{name}</b>
                  {fast ? (
                    <Switch on={on} label={name} onChange={(v) => set(fast, { on: v })} />
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full border border-fg/10 bg-soft px-2 py-0.5 text-[11px] font-semibold text-muted"><LockMark />{t("Always on", "مفعّل دائمًا")}</span>
                  )}
                </div>
                <SpeedArt level={k} width={72} />
              </div>
              <div className={`grid gap-2.5 transition-opacity duration-300 sm:grid-cols-3 ${on ? "" : "opacity-50"}`}>
                <label className={label}>
                  {t("Price (JOD)", "السعر (د.أ)")}
                  <input
                    id={`speed-${k}-price`}
                    dir="ltr"
                    inputMode="decimal"
                    className={`${box} tabular-nums`}
                    value={draft[k].price}
                    aria-invalid={tried && badPrice(k)}
                    aria-describedby={tried && badPrice(k) ? `speed-${k}-price-e` : undefined}
                    onChange={(x) => set(k, { price: typedMoney(x.target.value) })}
                  />
                  {tried && badPrice(k) && <span id={`speed-${k}-price-e`} className="font-medium text-red-600">{t(`Enter a price from 0 to ${LIMITS.shipPrice} JOD.`, `اكتب سعرًا من 0 إلى ${LIMITS.shipPrice} د.أ.`)}</span>}
                </label>
                {(["ar", "en"] as const).map((l) => (
                  <label key={l} className={label}>
                    {l === "ar" ? t("Time (Arabic)", "المدة (عربي)") : t("Time (English)", "المدة (English)")}
                    <input
                      dir={l === "ar" ? "rtl" : "ltr"}
                      maxLength={LIMITS.shipTime + 10}
                      className={box}
                      value={draft[k].time[l]}
                      aria-invalid={tried && badTime(k, l)}
                      onChange={(x) => set(k, { time: { ...draft[k].time, [l]: x.target.value } })}
                    />
                    {tried && badTime(k, l) && <span className="font-medium text-red-600">{t(`Write it, up to ${LIMITS.shipTime} characters.`, `اكتبها، حتى ${LIMITS.shipTime} حرفًا.`)}</span>}
                  </label>
                ))}
                <div className="sm:col-span-3">
                  <p className="mb-1.5 text-[11.5px] font-semibold text-muted">{t("Cities", "المدن")}{!fast && ` · ${t("Every Bastah Ship city", "كل مدن شحن بسطة")}`}</p>
                  <div
                    role="group"
                    tabIndex={-1}
                    aria-label={`${name}: ${t("Cities", "المدن")}`}
                    aria-invalid={tried && noCity(k)}
                    aria-describedby={tried && noCity(k) ? `speed-${k}-cities-e` : undefined}
                    className="flex flex-wrap gap-1.5 outline-none"
                  >
                    {served.map((c) => {
                      const pressed = list.includes(c.en);
                      return (
                        <button
                          key={c.en}
                          type="button"
                          aria-pressed={pressed}
                          disabled={!fast}
                          onClick={() => {
                            if (!fast) return;
                            /* never none: the last city stays (turn the speed off instead); every city is saved as "every
                               Bastah Ship city", so a city added later is served too */
                            const next = pressed ? (list.length > 1 ? list.filter((x) => x !== c.en) : list) : served.map((x) => x.en).filter((x) => x === c.en || list.includes(x));
                            set(fast, { cities: next.length === served.length ? null : next });
                          }}
                          className={`h-[30px] rounded-full border px-3 text-xs font-semibold transition-colors duration-200 disabled:cursor-default ${pressed ? "border-dk-ink bg-dk-ink text-white" : "border-fg/10 text-muted hover:bg-soft"}`}
                        >
                          {t(c.en, c.ar)}
                        </button>
                      );
                    })}
                  </div>
                  {tried && noCity(k) && (
                    <p id={`speed-${k}-cities-e`} className="mt-1.5 text-[11.5px] font-medium text-red-600">
                      {t("Choose at least one city for this speed, or switch it off.", "اختر مدينة واحدة على الأقل لهذه السرعة، أو أوقفها.")}
                    </p>
                  )}
                </div>
                {k === "sameDay" && (
                  <label className={label}>
                    {t("Last order time (Jordan)", "آخر وقت للطلب (بتوقيت الأردن)")}
                    <select id="speed-cutoff" className={`${box} !w-auto min-w-[10rem]`} value={draft.sameDay.cutoff} onChange={(x) => setDraft((v) => ({ ...v, sameDay: { ...v.sameDay, cutoff: Number(x.target.value) } }))}>
                      {(CUTOFFS.includes(draft.sameDay.cutoff) ? CUTOFFS : [...CUTOFFS, draft.sameDay.cutoff].sort((a, b) => a - b)).map((h) => <option key={h} value={h}>{hourWords(h, lang)}</option>)}
                    </select>
                  </label>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-3.5">
        <SaveBtn onClick={save} state={s.button}>{t("Save", "حفظ")}</SaveBtn>
        <NotSaved state={s.state} />
        {/* refused by the server: the list of cities changed meanwhile and a speed that is on has none left */}
        {s.state === "speed-cities" && (
          <span role="alert" className="text-sm text-red-600">
            {t("Not saved: a delivery speed that is on would have no city left. Choose a city for it, or switch it off, first.", "لم يُحفظ: ستبقى سرعة توصيل مفعّلة بلا أي مدينة. اختر لها مدينة، أو أوقفها، أولًا.")}
          </span>
        )}
        {s.state === "changed" && <ChangedMeanwhile onLoad={s.load} />}
        {logged && (s.state === "idle" || s.state === "busy" || s.state === "saved") && (
          <span aria-live="polite" className="text-xs text-muted">
            {t("Written to the staff log:", "سُجّل في سجل الفريق:")} <b dir="auto" className="text-fg">{t(`${d.by ?? "You"} changed Bastah Ship speeds`, `${d.by ?? "أنت"} غيّر سرعات شحن بسطة`)}</b> · <bdi>{logged}</bdi>
          </span>
        )}
      </div>
    </section>
  );
}

/* ---------------- free delivery and own couriers ---------------- */

/** «التوصيل المجاني والسرعات»: with Bastah Ship free delivery is always the standard speed (nothing to set). For a
    merchant's own courier: whether it covers his options by default, and whether he may choose himself on the Delivery
    page (off: the default holds for every store, the server too: safeOrder freeKeys). Then the own
    courier options: on or off for every store (off: his checkout offers his fee only and the server refuses the rest)
    and the most one store offers (safeOrder ownSpeeds). Saved as `rules` of the dukkan_ship setting. */
function Rules({ d, onSaved }: { d: Data; onSaved: () => void }) {
  const t = useT();
  const draftOfRules = (r: BastahShip["rules"]) => ({ ...r, ownMax: String(r.ownMax) });
  const [draft, setDraft, base] = useDraft(draftOfRules(d.value.rules));
  const s = useSave(onSaved, (v) => setDraft((base.current = draftOfRules(v.rules))));
  const [tried, setTried] = useState(false);
  const box = "h-4 w-4 shrink-0 accent-[rgb(var(--primary))]";
  const max = Number(latin(draft.ownMax).trim());
  const badMax = !/^\d{1,2}$/.test(latin(draft.ownMax).trim()) || max < 1 || max > LIMITS.ownSpeedsMax;
  const save = () => {
    setTried(true);
    if (badMax) return document.getElementById("rules-own-max")?.focus();
    const sent = draft;
    void s.save({ rules: { ...draft, ownMax: max } }, { rules: { ...base.current, ownMax: Number(base.current.ownMax) } }, (v) => {
      base.current = draftOfRules(v.rules);
      setDraft((cur) => keepNewer(cur, sent, draftOfRules(v.rules)));
    });
  };
  return (
    <section id="ship-rules" className={`${card} grid gap-4 p-6 sm:px-7`}>
      <div className="min-w-0 max-w-2xl">
        <h2 className="text-base font-bold">{t("Free delivery and speeds", "التوصيل المجاني والسرعات")}</h2>
        <p className="mt-1 text-[13px] leading-relaxed text-muted">
          {t(
            "With Bastah Ship, free delivery is always the standard speed. A faster one is charged its price.",
            "مع شحن بسطة، التوصيل المجاني دائمًا بالسرعة العادية، والسرعة الأسرع تُحتسب بسعرها.",
          )}
        </p>
      </div>
      <div className="grid gap-2">
        <p className="text-[13px] font-semibold">{t("Covered by default", "المشمول افتراضيًا")}</p>
        <div className="flex flex-wrap gap-x-5 gap-y-2 rounded-xl border border-fg/10 p-3">
          <label className="flex cursor-not-allowed items-center gap-2.5 text-sm">
            <input type="checkbox" checked disabled className={box} />
            {t(LEVEL_NAMES.standard.en, LEVEL_NAMES.standard.ar)}
            <span className="inline-flex items-center gap-1 rounded-full border border-fg/10 bg-soft px-2 py-0.5 text-[11px] font-semibold text-muted"><LockMark />{t("Always", "دائمًا")}</span>
          </label>
          {(["own"] as const).map((k) => (
            <label key={k} className="flex cursor-pointer items-center gap-2.5 text-sm">
              <input type="checkbox" checked={draft.freeDefault[k]} onChange={(e) => setDraft((x) => ({ ...x, freeDefault: { ...x.freeDefault, [k]: e.target.checked } }))} className={box} />
              {t("Own-courier options", "خيارات المندوب الخاص")}
            </label>
          ))}
        </div>
      </div>
      <div className="flex items-start justify-between gap-4 rounded-[18px] border border-fg/10 p-4">
        <div className="min-w-0">
          <b className="text-[14px] font-bold">{t("Merchants choose", "التاجر يختار")}</b>
          <p className="mt-0.5 text-[12.5px] text-muted">
            {draft.freeChoice
              ? t("A merchant with his own courier picks which of his options his free delivery covers, on his Delivery page. A store that hasn't picked gets the default above.", "يختار التاجر الذي يوصّل بمندوبه الخاص من صفحة التوصيل الخيارات التي يشملها توصيله المجاني. المتجر الذي لم يختر يأخذ الافتراضي أعلاه.")
              : t("Off: the default above holds for every store, whatever a merchant picked (his pick is kept for when this is on again).", "متوقف: يسري الافتراضي أعلاه على كل المتاجر مهما اختار التاجر (يُحفظ اختياره لحين التشغيل مجددًا).")}
          </p>
        </div>
        <Switch on={draft.freeChoice} label={t("Merchants choose", "التاجر يختار")} onChange={(v) => setDraft((x) => ({ ...x, freeChoice: v }))} />
      </div>
      <div className="grid gap-3 rounded-[18px] border border-fg/10 p-4">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <b className="text-[14px] font-bold">{t("Own-courier speeds", "سرعات المندوب الخاص")}</b>
            <p className="mt-0.5 text-[12.5px] text-muted">
              {draft.ownSpeeds
                ? t("A merchant with his own courier can add his own delivery options (name, price and time he writes) beside his fee. Optional for him. Bastah Ship's speeds stay the ones above.", "يستطيع التاجر الذي يوصّل بمندوبه الخاص إضافة خيارات توصيل خاصة به (اسم وسعر ومدة يكتبها بنفسه) إلى جانب رسومه. اختياري له. تبقى سرعات شحن بسطة كما في الأعلى.")
                : t("Off: a store with its own courier offers its one fee only, and the server refuses any other option (merchants' options stay saved).", "متوقف: المتجر الذي يوصّل بمندوبه الخاص يعرض رسومه فقط، ويرفض الخادم أي خيار آخر (تبقى خيارات التجار محفوظة).")}
            </p>
          </div>
          <Switch on={draft.ownSpeeds} label={t("Own-courier speeds", "سرعات المندوب الخاص")} onChange={(v) => setDraft((x) => ({ ...x, ownSpeeds: v }))} />
        </div>
        <label className={`grid w-fit gap-1.5 text-[11.5px] font-semibold text-muted transition-opacity ${draft.ownSpeeds ? "" : "opacity-50"}`}>
          {t("Most options per store", "أقصى عدد خيارات للمتجر")}
          <input
            id="rules-own-max"
            dir="ltr"
            inputMode="numeric"
            className={`${field} !h-10 w-24 text-[13px] tabular-nums text-fg`}
            value={draft.ownMax}
            aria-invalid={tried && badMax}
            onChange={(e) => setDraft((x) => ({ ...x, ownMax: latin(e.target.value).replace(/\D/g, "").slice(0, 2) }))}
          />
          {tried && badMax && <span className="font-medium text-red-600">{t(`Enter a number from 1 to ${LIMITS.ownSpeedsMax}.`, `اكتب رقمًا من 1 إلى ${LIMITS.ownSpeedsMax}.`)}</span>}
        </label>
      </div>
      <SaveRow d={d} state={s.state} button={s.button} onSave={save} onLoad={s.load} />
    </section>
  );
}

/* the length the server counts (components/safe.ts cleanLine: spaces run together, none at the ends) */
const lineLength = (v: string) => v.replace(/\s+/g, " ").trim().length;

/** The short line under the price: a box of two rows that grows with its text, so the whole line is always in view (the
    merchant pages show it whole too). It stays one line: Enter adds no line break. A counter shows near the limit; over
    it, a message, and the card's Save refuses it. */
function LineArea({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (v: string) => void }) {
  const t = useT();
  const f = useFmt();
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [value]);
  const n = lineLength(value);
  const max = LIMITS.shipPolicy;
  const over = n > max;
  return (
    <div>
      <textarea
        ref={box}
        id={id}
        aria-label={label}
        aria-invalid={over}
        aria-describedby={`${id}-count`}
        dir="auto"
        rows={2}
        className={`${area} resize-none overflow-hidden ${over ? "border-red-500 focus:border-red-500" : ""}`}
        value={value}
        onKeyDown={(x) => x.key === "Enter" && x.preventDefault()}
        onChange={(x) => onChange(x.target.value.replace(/[\r\n]+/g, " "))}
      />
      <p id={`${id}-count`} aria-live="polite" className={`mt-1 text-xs ${over ? "text-red-600" : "text-muted"}`}>
        {over
          ? t(`Too long: ${f.num(n)} of ${f.num(max)} characters. Shorten it to save.`, `طويل جدًا: ${f.num(n)} من ${f.num(max)} حرفًا. اختصره لتحفظه.`)
          : n >= max * 0.8
            ? `${f.num(n)} / ${f.num(max)}`
            : ""}
      </p>
    </div>
  );
}

/* ---------------- the stores using it ---------------- */

type StoreRow = { id: string; name: string; slug: string | null; owner: string | null; city: string; status: "open" | "ready" | "paused" | "suspended"; published: boolean; order_count: number; ship_orders?: number; served?: boolean };
type StoresData = { rows: StoreRow[]; total: number; page: number; pages: number };

/* the stores' search, kept in the address (?q=) so Back from a store brings the list back as it was */
const STORES_LIST = { q: typedText(100) };

function Stores({ total }: { total: number }) {
  const t = useT();
  const f = useFmt();
  const [list, setList] = useListState(STORES_LIST);
  const typed = list.q;
  const setTyped = (x: string) => setList({ q: x });
  const [q, setQ] = useState(typed.trim());
  /* the search runs a moment after typing stops */
  useEffect(() => {
    const id = setTimeout(() => setQ(typed.trim()), 300);
    return () => clearTimeout(id);
  }, [typed]);
  const s = useMore<StoresData>(`/api/diwan/ship/stores?q=${encodeURIComponent(q)}`, (d) => (d.page < d.pages ? `page=${d.page + 1}` : null));
  useListScroll(s);
  const statusWord = (r: StoreRow) =>
    r.status === "suspended" ? <Badge tone="red">{t("Suspended", "موقوف")}</Badge>
      : r.status === "paused" ? <Badge tone="amber">{t("Paused", "متوقف مؤقتًا")}</Badge>
        : r.status === "ready" ? <Badge tone="blue">{t("Ready, not opened yet", "جاهز، لم يُفتح بعد")}</Badge>
        : r.published ? <Badge tone="green">{t("Open", "مفتوح")}</Badge>
          : <Badge>{t("Not open yet", "لم يُفتح بعد")}</Badge>;
  return (
    <section>
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-base font-bold">{t("Stores using Bastah Ship", "المتاجر التي تستخدم شحن بسطة")} <span className="font-normal text-muted">({f.num(total)})</span></h2>
          <p className="mt-0.5 text-sm text-muted">{t("Newest first. Search by store name or link, or an owner's full email or mobile.", "الأحدث أولًا. ابحث باسم المتجر أو رابطه، أو بالبريد أو الجوال الكامل للمالك.")}</p>
        </div>
        {/* no store delivers with Bastah Ship at all: no search until there is one (owner, 16 Dec 2026) */}
        {!(total === 0 && !typed && !q) && (
          <input type="search" aria-label={t("Search stores", "ابحث في المتاجر")} placeholder={t("Search stores", "ابحث في المتاجر")} className={`${field} w-full sm:w-72`} value={typed} onChange={(x) => setTyped(x.target.value)} />
        )}
      </div>
      {s.error ? (
        <p role="alert" className={`${card} text-sm text-red-600`}>{t("The stores couldn't be loaded.", "تعذّر تحميل المتاجر.")} <button type="button" className="font-semibold underline" onClick={s.reload}>{t("Try again", "حاول مجددًا")}</button></p>
      ) : (
        <DataTable
          head={[t("Store", "المتجر"), t("Link", "الرابط"), t("Pickup city", "مدينة الاستلام"), t("Status", "الحالة"), t("Orders", "الطلبات"), t("Bastah Ship orders", "طلبات شحن بسطة")]}
          empty={s.data && !s.data.rows.length ? (q ? t("No store matches this search.", "لا يوجد متجر يطابق هذا البحث.") : t("No store delivers with Bastah Ship yet.", "لا يوجد متجر يوصّل عبر شحن بسطة بعد.")) : false}
        >
          {/* while the first rows load: pulsing rows in the table's own columns, not bare headers (the empty message only
              shows once the answer is in) */}
          {!s.data &&
            [0, 1, 2, 3].map((i) => (
              <tr key={`sk-${i}`} aria-hidden className="animate-pulse motion-reduce:animate-none">
                {["w-32", "w-20", "w-16", "w-14", "w-8", "w-8"].map((w, j) => (
                  <td key={j} className={td}>
                    <div className={`h-3 rounded-full bg-fg/10 ${w}`} />
                    {j === 0 && <div className="mt-2 h-2.5 w-20 rounded-full bg-fg/[0.06]" />}
                  </td>
                ))}
              </tr>
            ))}
          {(s.data?.rows ?? []).map((r) => {
            const name = r.name || t("Store with no name", "متجر بلا اسم");
            return (
              <tr key={r.id}>
                <td className={td}>
                  <Link href={`/diwan/shops/${r.id}`} className="font-semibold text-primary hover:underline">{name}</Link>
                  {r.owner && r.owner !== r.name && <p className="text-xs text-muted">{r.owner}</p>}
                </td>
                <td className={td}>{r.slug ? <code dir="ltr" className="text-xs">/{r.slug}</code> : <span className="text-muted">-</span>}</td>
                <td className={td}>
                  {r.city ? <bdi>{r.city}</bdi> : <span className="text-muted">-</span>}
                  {/* its saved pickup city was taken off Bastah Ship's list: no courier collects from there now */}
                  {r.served === false && <p className="mt-0.5"><Badge tone="amber">{t("Pickup city no longer served", "مدينة الاستلام لم تعد مخدومة")}</Badge></p>}
                </td>
                <td className={td}>{statusWord(r)}</td>
                <td className={`${td} tabular-nums`}>{f.num(r.order_count)}</td>
                {/* the ones Bastah Ship delivers (or was asked to); 0 until the server sends it */}
                <td className={`${td} tabular-nums`}>{f.num(r.ship_orders ?? 0)}</td>
              </tr>
            );
          })}
        </DataTable>
      )}
      <LoadMore s={s} total={s.data?.total} />
    </section>
  );
}
