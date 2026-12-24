"use client";

/* «الخصومات» / Discounts (13 Dec 2026): ONE page in place of Coupons and Free delivery, built from the owner's mock-up.
   A discount is a code the customer types at checkout (what a coupon was) or automatic (applied by itself, with the
   name customers see). Four kinds: amount off products, buy X get Y, amount off the order, free delivery. The form is
   DiscountForm.tsx, the draft it edits discountDraft.ts.

   - The list (or, with none yet, one icon, one sentence and «إنشاء خصم»): status tabs, and per row its name or code,
     two lines of its details, its type, status, uses and an on/off switch. A row opens the discount.
   - «إنشاء خصم» opens the type window; a type opens the full-page form, with a summary beside it that follows every
     edit and holds Save and Cancel. Delete is at the bottom of an existing discount's form.
   - Kept by the server one change at a time (store/memory.ts, the kind "discounts": store/discounts.ts). The cart and
     the server apply them (components/discounts.ts), and the server alone counts their uses.
   - Bastah's switches (Diwan > Platform settings > Discounts) hide the kinds and options that are off; the server
     refuses them anyway (discounts.ts discountAllowed). */

import Link from "next/link";
import { refreshPlan, usePlan } from "./planClient";
import { askPlanHref, type PlanId } from "./plans";
import { LockIcon, planLockWords } from "./PlanLock";
import { useEffect, useMemo, useRef, useState } from "react";
import { SEARCH_OPEN } from "./searchSources";
import { brandName, type Lang } from "./content";
import { DashboardBar } from "./DashboardBar";
import { pushNotification } from "./notifications";
import { usePrefs } from "./Prefs";
import { couponDates, discountType, type Coupon, type DiscountType } from "./records";
import { discountAllowed, ALL_FEATURES } from "./discounts";
import { discountWords, type DiscountWords } from "./discountsContent";
import { dropUndos, offerUndo } from "./undo";
import { usePageTitle } from "./pageTitle";
import { leaveFirst } from "./leaveGuard";
import { tellNote } from "./session";
import { Skeleton } from "./Skeleton";
import type { Outcome } from "./store/backend";
import { addItem, kindNow, reload, removeItem, restoreItem, send, setItem, undone, useKind } from "./store/memory";
import { itemDiff } from "./store/ops";
import { KindFailed, notKept } from "./store/words";
import { usePublicSettings } from "./platformPublic";
import { EmptyState } from "./dash/EmptyState";
import { toast as say } from "./dash/Toast";
import type { DiscountFeatures } from "./diwan/platformSettings";
import { blank, details, kept, toDraft, type Draft } from "./discountDraft";
import { DiscountForm } from "./DiscountForm";
import { btnGhost, btnInk, CloseX, Head, Icon, Modal, spring, tone } from "./discountBits";

/* ---------------- the list ---------------- */

type Tab = "all" | "on" | "sch" | "exp" | "off";
/* the mock-up's four states, read the way the checkout reads a discount (records.ts couponDates, Jordan time with its
   hours): off; ended (or used up); not started; running */
function statusOf(c: Coupon): Exclude<Tab, "all"> {
  if (!c.active) return "off";
  const when = couponDates(c);
  if (when === "ended" || (c.limit > 0 && c.used >= c.limit)) return "exp";
  return when === "soon" ? "sch" : "on";
}
const PILL: Record<Exclude<Tab, "all">, string> = {
  on: "bg-dk-good-tint text-dk-good",
  sch: "bg-dk-info-tint text-dk-info",
  exp: "bg-dk-bad-tint text-dk-bad",
  off: "bg-dk-soft text-dk-muted",
};

/* the name a row and the undo note use: the code, or the automatic discount's name */
const shownName = (c: Coupon) => (c.method === "auto" ? c.name : c.code);

/* ====================================================================
   Page
   ==================================================================== */

export function Discounts() {
  const { lang } = usePrefs();
  const w = discountWords[lang];
  const platform = usePublicSettings();
  const features: DiscountFeatures = { ...ALL_FEATURES, ...(platform.discount_features ?? {}) };

  const { state, shown: rows } = useKind("discounts");
  const his = useKind("products").shown;
  /* as the products window lists them (not the deleted ones) */
  const products = useMemo(() => his.filter((p) => !p.deletedAt), [his]);
  const [tab, setTab] = useState<Tab>("all");
  const [picking, setPicking] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  usePageTitle(`${brandName(lang)} | ${w.eyebrow}`);
  const plan = usePlan();

  useEffect(() => {
    /* the uses as they are now: orders count them */
    void reload(["discounts"]);
  }, []);
  /* only this page can put its discounts back: its undos go when it closes */
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
      dropUndos("discounts");
    };
  }, []);

  /* The dashboard search links here with ?open=ID: that discount's form opens (an unknown id: just the list). The address
     loses ?open so a reload doesn't open it again. */
  useEffect(() => {
    if (state !== "ready") return;
    const openFromAddress = () => {
      const url = new URL(window.location.href);
      const id = url.searchParams.get("open");
      if (id === null) return;
      const hit = kindNow("discounts")?.find((x) => x.id === id);
      if (hit) leaveFirst(() => setDraft(toDraft(hit)));
      url.searchParams.delete("open");
      window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
    };
    openFromAddress();
    window.addEventListener(SEARCH_OPEN, openFromAddress);
    return () => window.removeEventListener(SEARCH_OPEN, openFromAddress);
  }, [state]);

  /* the undo at the bottom sends the other way (its label: what was done, and to which) */
  const offer = (k: "saved" | "deleted" | "turnedOn" | "turnedOff", name: string, undo: () => Promise<Outcome>) => {
    if (!here.current) return;
    offerUndo({
      scope: "discounts",
      label: (l) => `${discountWords[l][k]}: ${name}`,
      /* (switched back on, but his plan keeps it off: not undone) */
      undo: () => undo().then((o) => (heldOff(o) && k === "turnedOff" ? "refused" : undone(o, { "code-taken": (l) => discountWords[l].errDup }))),
    });
  };
  /* kept switched off, as his plan has no next-order code: the note says so (SaveNotice.tsx), with the way to ask for it */
  const heldOff = (o: Outcome) => {
    if (o.result !== "ok" || o.data.planHeld !== "nextOrder") return false;
    /* after the note of the save or the undo itself, so it comes in front of it */
    setTimeout(() => tellNote("plan-next"), 0);
    void refreshPlan();
    return true;
  };

  /* shown at once, before the answer */
  const putActive = (was: Coupon, next: Coupon) => setItem("discounts", was, next, { show: (l) => l.map((x) => (x.id === next.id ? { ...x, active: next.active } : x)) });
  const toggle = async (c: Coupon) => {
    const next = { ...c, active: !c.active };
    const o = await putActive(c, next);
    if (o.result !== "ok") return void say({ key: "discounts", tone: "bad", title: o.result === "refused" && o.code === "code-taken" ? w.errDup : notKept[lang][o.result] });
    if (!heldOff(o)) offer(next.active ? "turnedOn" : "turnedOff", shownName(c), () => putActive(next, c));
  };
  /* Saved from the form: `c` is what it makes of `was` (null: a new one, `id` its form's own). A new one goes first. One
     deleted elsewhere meanwhile comes back with his changes, instead of losing them. */
  const save = async (c: Coupon, was: Coupon | null, id: string): Promise<Outcome> => {
    const { id: _i, used: _u, active: _a, created: _c, from: _f, ...typed } = c;
    const known = { id, was };
    const gone = (r: Outcome) => r.result === "changed" && !!r.items?.discounts?.some((x) => x.value === null);
    let o = was ? await setItem("discounts", was, c) : await addItem("discounts", id, typed);
    if (was && gone(o)) {
      const diff = itemDiff("discounts", was, c);
      o = await send([{ op: "restore", kind: "discounts", id: was.id }, ...(diff ? [{ op: "set", kind: "discounts" as const, id: was.id, ...diff }] : [])]);
      /* past the day it can come back: made again */
      if (gone(o)) {
        known.id = id;
        o = await addItem("discounts", id, typed);
      }
      known.was = null;
    }
    if (o.result !== "ok") return o;
    heldOff(o);
    const now = o.items?.discounts?.[0]?.value ?? null;
    if (!was && c.code) pushNotification("couponCreated", { code: c.code });
    offer("saved", shownName(c), () => (known.was ? setItem("discounts", now ?? c, { ...known.was, ...kept(now ?? c) }) : removeItem("discounts", now?.id ?? id, now ?? undefined)));
    return o;
  };
  const remove = async (c: Coupon): Promise<Outcome> => {
    const o = await removeItem("discounts", c.id);
    if (o.result === "ok") {
      offer("deleted", shownName(c), () => restoreItem("discounts", c.id));
      setDraft(null);
    }
    return o;
  };

  const open = (d: Draft) => {
    setDraft(d);
    window.scrollTo({ top: 0 });
  };

  /* the kinds Bastah has on (Diwan > Platform settings > Discounts) */
  const types = (["prod", "bxgy", "order", "ship"] as const).filter((k) => features[k] !== false);

  return (
    <div className="dash min-h-screen bg-page">
      {/* the page is in the side menu (Marketing > Discounts): no tab row, as the mock-up */}
      <DashboardBar active="marketing" subtabs={[]} activeSub={0} />
      <main data-lang-fade className="mx-auto max-w-[1720px] px-5 py-8 md:px-10">
        {draft ? (
          <DiscountForm
            key={draft.id ?? "new"}
            initial={draft}
            list={rows}
            products={products}
            features={features}
            onSave={save}
            onDelete={remove}
            onClose={() => {
              setDraft(null);
              setTab("all");
              window.scrollTo({ top: 0 });
            }}
          />
        ) : (
          <ListView w={w} lang={lang} rows={rows} state={state} tab={tab} setTab={setTab} features={features} onCreate={() => setPicking(true)} onOpen={(c) => open(toDraft(c))} onToggle={toggle} />
        )}
      </main>
      {picking && (
        <TypePicker
          w={w}
          types={types}
          next={features.order !== false}
          /* the next-order code in a higher plan: the row says so and asks for it (the server saves it off: app/api/store) */
          nextPlan={plan && !plan.features.nextOrder ? { plan: plan.from.nextOrder } : null}
          onPick={(t, next) => {
            setPicking(false);
            open(blank(t, next));
          }}
          onClose={() => setPicking(false)}
        />
      )}
    </div>
  );
}

/* ---------------- the list, or the empty page ---------------- */

function ListView({ w, lang, rows, state, tab, setTab, features, onCreate, onOpen, onToggle }: { w: DiscountWords; lang: Lang; rows: Coupon[]; state: "loading" | "ready" | "failed"; tab: Tab; setTab: (t: Tab) => void; features: DiscountFeatures; onCreate: () => void; onOpen: (c: Coupon) => void; onToggle: (c: Coupon) => void }) {
  const create = (
    <button type="button" onClick={onCreate} disabled={state !== "ready"} className={btnInk}>
      + {w.create}
    </button>
  );
  const head = <Head lang={lang} eyebrow={w.eyebrow} h1={w.h1} sub={w.sub} right={create} />;
  if (state !== "ready")
    return (
      <>
        {head}
        {state === "loading" ? <Skeleton className="h-[260px] !rounded-[28px]" /> : <KindFailed lang={lang} kinds={["discounts"]} />}
      </>
    );
  if (!rows.length)
    return (
      <>
        <Head lang={lang} eyebrow={w.eyebrow} h1={w.h1} />
        {/* one 48 px two-tone ticket, one sentence and the button (owner, 9 Dec: no second heading): the app's one empty
            state is drawn after this one (EmptyState) */}
        <EmptyState icon={<Icon name="ticket" size={48} />} hint={w.emptyText} action={{ label: <>+ {w.create}</>, onClick: onCreate }} />
      </>
    );
  const shown = rows.filter((c) => tab === "all" || statusOf(c) === tab);
  const tabs: Tab[] = ["all", "on", "sch", "exp", "off"];
  /* on phones five columns do not fit (the status was written over the type and the count): the type goes under the name.
     The status column holds the longest status in both languages, «استُخدم بالكامل» */
  const grid = "grid grid-cols-[minmax(0,1.6fr)_minmax(0,1.3fr)_minmax(5.75rem,.8fr)_minmax(0,.6fr)_60px] items-center gap-3 max-[600px]:grid-cols-[minmax(0,1fr)_5.75rem_2.25rem_38px] max-[600px]:gap-2";
  const wide = "max-[600px]:hidden";
  return (
    <>
      {head}
      <section className={`rounded-[28px] ${tone.soft} px-5 py-[18px] max-[380px]:px-2.5`}>
        <div className="mb-3">
          <div role="tablist" className={`inline-flex flex-wrap gap-0.5 rounded-full ${tone.soft} p-[3px]`}>
            {tabs.map((k) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`rounded-full px-[13px] py-[5px] text-[12.5px] transition-colors duration-200 ${tab === k ? "bg-white text-dk-ink shadow-[0_1px_2px_rgb(var(--dark)/.1)]" : tone.muted}`}>
                {w.tabs[k]}
              </button>
            ))}
          </div>
        </div>
        <div className="rounded-[18px] bg-white px-4 py-1">
          <div className={`${grid} py-[13px] text-xs ${tone.muted}`}>
            <span>{w.cols[0]}</span>
            <span className={wide}>{w.cols[1]}</span>
            <span>{w.cols[2]}</span>
            <span>{w.cols[3]}</span>
            <span />
          </div>
          {shown.length ? (
            shown.map((c) => {
              const st = statusOf(c);
              const t = discountType(c);
              /* a next-order coupon is said so: its prefix is not a code customers can enter */
              const kind = c.type === 3 ? w.nextType.t : w.types[t].t;
              const name = shownName(c);
              const blocked = !discountAllowed(c, features);
              return (
                <div
                  key={c.id}
                  role="button"
                  tabIndex={0}
                  aria-label={`${name} · ${kind}`}
                  onClick={() => onOpen(c)}
                  onKeyDown={(e) => {
                    if (e.target !== e.currentTarget || (e.key !== "Enter" && e.key !== " ")) return;
                    e.preventDefault();
                    onOpen(c);
                  }}
                  className={`${grid} cursor-pointer border-t ${tone.line} py-[13px] transition-colors hover:bg-dk-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40`}
                >
                  <span className="min-w-0">
                    <b className={`block truncate text-sm font-semibold ${c.method === "auto" ? "" : "rtl:text-right"}`} dir={c.method === "auto" ? undefined : "ltr"}>{name}</b>
                    <small className={`hidden text-[11.5px] max-[600px]:block ${tone.muted}`}>{kind} · {c.method === "auto" ? w.autoShort : w.codeShort}{blocked && ` · ${w.pausedByBastah}`}</small>
                    <small className={`block text-[11.5px] ${tone.muted}`}>{details(toDraft(c), w, lang).slice(1, 3).join(" · ")}</small>
                  </span>
                  <span className={`grid grid-cols-[auto_1fr] items-center gap-x-2.5 text-[13px] ${wide}`}>
                    <span className="row-span-2 inline-grid place-items-center">
                      <Icon name={t} size={22} />
                    </span>
                    <span>{kind}</span>
                    <small className={`block text-[11.5px] ${tone.muted}`}>{c.method === "auto" ? w.autoShort : w.codeShort}{blocked && ` · ${w.pausedByBastah}`}</small>
                  </span>
                  <span>
                    <span className={`inline-block whitespace-nowrap rounded-full px-[9px] py-0.5 text-[11px] font-semibold ${PILL[st]}`}>{st === "exp" && c.limit > 0 && c.used >= c.limit && couponDates(c) !== "ended" ? w.usedUp : w.status[st]}</span>
                  </span>
                  <span className="text-[13px] font-semibold">
                    <bdi dir="ltr">
                      {c.used}
                      {c.limit > 0 ? ` / ${c.limit}` : ""}
                    </bdi>
                  </span>
                  <span className="flex justify-end">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={c.active}
                      aria-label={w.turnOn}
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggle(c);
                      }}
                      onKeyDown={(e) => e.stopPropagation()}
                      className={`relative inline-block h-[22px] w-[38px] shrink-0 rounded-full transition-colors duration-300 ${c.active ? "bg-ink" : "bg-dk-line"}`}
                    >
                      <span className={`absolute start-[3px] top-[3px] h-4 w-4 rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,.25)] transition-transform duration-[350ms] ${spring} ${c.active ? "translate-x-4 rtl:-translate-x-4" : ""}`} />
                    </button>
                  </span>
                </div>
              );
            })
          ) : (
            <div className={`border-t ${tone.line} py-3`}>
              <EmptyState compact live icon={<Icon name="ticket" size={32} />} hint={w.none} />
            </div>
          )}
        </div>
      </section>
    </>
  );
}

/* «اختر نوع الخصم»: each kind Bastah has on, with its icon, title, line and an arrow */
function TypePicker({ w, types, next, nextPlan, onPick, onClose }: { w: DiscountWords; types: DiscountType[]; next: boolean; nextPlan: { plan: PlanId | null } | null; onPick: (t: DiscountType, next?: boolean) => void; onClose: () => void }) {
  const { lang } = usePrefs();
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => first.current?.focus(), []);
  const row = (key: string, icon: DiscountType, t: string, d: string, pick: () => void, i: number) => (
    <button key={key} ref={i === 0 ? first : undefined} type="button" onClick={pick} className={`flex w-full items-center gap-3.5 border-t ${tone.line} px-[22px] py-4 text-start transition-colors duration-200 hover:bg-dk-soft focus-visible:bg-dk-soft focus-visible:outline-none`}>
      <span className="inline-grid shrink-0 place-items-center">
        <Icon name={icon} size={22} />
      </span>
      <span className="flex-1">
        <b className="block text-[14.5px] font-semibold">{t}</b>
        <small className={`mt-0.5 block text-[12.5px] ${tone.muted}`}>{d}</small>
      </span>
      <span aria-hidden className={`text-[22px] ${tone.muted}`}>{lang === "ar" ? "‹" : "›"}</span>
    </button>
  );
  return (
    <Modal labelledBy="dz-pick-t" onClose={onClose}>
      <header className="flex items-center justify-between px-[22px] pb-2.5 pt-3">
        <h2 id="dz-pick-t" className="text-[17px] font-semibold">{w.pickTitle}</h2>
        <CloseX label={w.close} onClick={onClose} />
      </header>
      {types.map((k, i) => row(k, k, w.types[k].t, w.types[k].d, () => onPick(k), i))}
      {/* next-order coupons: not in the mock-up, kept and built (owner, decision #37) */}
      {next && nextPlan && (
        <Link href={askPlanHref("nextOrder", nextPlan.plan)} className={`flex w-full items-center gap-3.5 border-t ${tone.line} px-[22px] py-4 text-start transition-colors duration-200 hover:bg-dk-soft`}>
          <LockIcon size={22} />
          <span className="flex-1">
            <b className="block text-[14.5px] font-semibold">{w.nextType.t}</b>
            <small className={`mt-0.5 block text-[12.5px] ${tone.muted}`}>{planLockWords[lang].chip(nextPlan.plan)}</small>
          </span>
          <span className="text-[12.5px] font-semibold text-primary">{planLockWords[lang].ask}</span>
        </Link>
      )}
      {next && !nextPlan && row("next", "order", w.nextType.t, w.nextType.d, () => onPick("order", true), types.length)}
      <footer className={`flex justify-end border-t ${tone.line} px-[22px] pb-1.5 pt-3`}>
        <button type="button" onClick={onClose} className={btnGhost}>{w.cancel}</button>
      </footer>
    </Modal>
  );
}
