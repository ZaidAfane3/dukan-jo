"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChangedMeanwhile } from "@/components/diwan/ChangedMeanwhile";
import { movedMeanwhile, saveFail, saveFailWords } from "@/components/diwan/saveFail";
import { useSaid, useSending } from "@/components/useSending";
import { createPortal } from "react-dom";
import { motion, Reorder } from "framer-motion";
import { askConfirm } from "@/components/diwan/dialogs";
import { Accent, Empty, area, Badge, Btn, SaveBtn, chip, field, Loaded, PageHead, send, useApi, useFmt, useT, type Tone } from "@/components/diwan/ui";
import { useSaveState } from "@/components/saveState";
import { OrderRow } from "@/components/dash/OrderRow";
import { useAskUnsaved } from "@/components/diwan/useUnsaved";
import { useLeaveGuard } from "@/components/leaveGuard";
import { THEME_CHECKOUT_CHARGES } from "@/components/diwan/platformSettings";
import { ThemesSkeleton } from "@/components/diwan/skeletons";
import { oneOf, useListScroll, useListState } from "@/components/diwan/useListState";
import { ThemePreview } from "@/components/ThemePreview";
import { latin } from "@/components/digits";
import { typedMoney } from "@/components/records";
import { visibleLength } from "@/components/safe";
import { defaultConfig } from "@/components/storefront/config";
import { designFrom } from "@/components/storefront/storage";
import { defaultTheme, designTheme, madaTheme, themeAddress, themes, withListing, type ThemeInfo } from "@/components/themes";
import { LISTING_LIMITS, listingProblem, listingProblemText, NEXT_STATUS, orderWith, themeIdOk, type Bi, type ListingRow, type ThemeStatus } from "@/components/themeListing";

/* The theme store, run by Bastah's staff. Every theme merchants can buy is listed here (components/themeListing.ts):
   - Bastah's code themes (Misk, Lamma): their look is in the code; here staff show or hide them, set the price, the order,
     "featured" and their words.
   - Themes made here: a copy of a design, changed in the store designer (/design?catalog=<id>). It starts
     Hidden (only staff see it); Live puts it in the merchants' theme store at once, and Hidden takes it out again (merchants
     who bought it keep it). Every change is in the activity log.
   The two free designs every store has (Bastah, Mada) are shown last, with their numbers; they are not sold. */

type Nums = { stores: number; bought: number; revenue: number };
type Data = { themes: ListingRow[]; nums: Record<string, Nums> };
type Entry = { row: ListingRow; theme: ThemeInfo };

const noNums: Nums = { stores: 0, bought: 0, revenue: 0 };
const statusTone: Record<ThemeStatus, Tone> = { draft: "grey", review: "amber", live: "green", hidden: "red" };
const FREE = [defaultTheme, madaTheme];

function useWords() {
  const t = useT();
  return {
    /* draft and review only exist in old rows, which start-up turns into hidden */
    status: (s: ThemeStatus) => (s === "live" ? t("Live", "منشور") : t("Hidden", "مخفي")),
    move: (_from: ThemeStatus, to: ThemeStatus) => (to === "live" ? t("Put in the store", "نشره في المتجر") : t("Hide from the store", "إخفاؤه من المتجر")),
    ask: (to: ThemeStatus) =>
      to === "live" ? t("Merchants will see it in the theme store and can buy it right away.", "سيظهر للتجار في متجر الثيمات ويمكنهم شراؤه فورًا.")
      : to === "hidden" ? t("Merchants can no longer find or buy it. Those who bought it keep it.", "لن يجده التجار ولن يستطيعوا شراءه. من اشتراه يبقى معه.")
      : "",
    missing: (m: string) =>
      m === "name" ? t("It needs a name in English and Arabic first.", "يحتاج اسمًا بالعربية والإنجليزية أولًا.")
      : m === "tagline" ? t("It needs a short line about it in English and Arabic first (Details).", "يحتاج سطرًا قصيرًا عنه بالعربية والإنجليزية أولًا (التفاصيل).")
      : t("It needs a design first: open it in the designer and save.", "يحتاج تصميمًا أولًا: افتحه في المصمّم واحفظ."),
  };
}

/** A listing as a theme the pages can show: a code theme with Diwan's words over it, or a theme made here */
function entryOf(row: ListingRow): Entry | null {
  if (row.source === "design") return { row, theme: designTheme(row) };
  const code = themes.find((x) => x.id === row.id);
  return code ? { row, theme: withListing(code, row) } : null;
}

/* all: every theme in one grid, the free designs too (the redesign mock-up); live / hidden: the store's two
   lists, with the free designs in their own section under them (kept from before) */
type Filter = "all" | "live" | "hidden";
/* the tab, kept in the address (?show=hidden) so Back brings the list back as it was */
const LIST = { show: oneOf(["all", "live", "hidden"]) };

export default function ThemesPage() {
  const t = useT();
  const s = useApi<Data>("/api/diwan/themes");
  const [openId, setOpenId] = useState<string | null>(null);
  const [making, setMaking] = useState(false);
  const [ordering, setOrdering] = useState(false);
  const [list, setList] = useListState(LIST);
  const filter = list.show as Filter;
  const setFilter = (x: Filter) => setList({ show: x });
  useListScroll(s);
  return (
    <div>
      {/* the mock-up's heading: «ثيمات بسطة», no line, and the black «+ ثيم جديد» */}
      <PageHead
        title={t("Themes", "الثيمات")}
        headline={
          <>
            {t("Bastah ", "ثيمات ")}
            <Accent>{t("themes", "بسطة")}</Accent>
          </>
        }
        actions={
          <>
            <Btn kind="ghost" disabled={!s.data} onClick={() => setOrdering(true)}>{t("Order themes", "ترتيب الثيمات")}</Btn>
            <Btn onClick={() => setMaking(true)}>+ {t("New theme", "ثيم جديد")}</Btn>
          </>
        }
      />
      <Steps />
      <Loaded s={s} skeleton={<ThemesSkeleton />}>
        {(d) => {
          const all = d.themes.map(entryOf).filter((x): x is Entry => !!x);
          const shown = filter === "all" ? all : all.filter((e) => inFilter(e.row.status, filter));
          const open = openId ? all.find((e) => e.row.id === openId) : null;
          const openFree = openId ? FREE.find((x) => x.id === openId) : null;
          return (
            <div className="space-y-10">
              <section>
                <div className="mb-3 flex flex-wrap gap-2" role="tablist">
                  {(["all", "live", "hidden"] as Filter[]).map((f) => (
                    <button key={f} type="button" role="tab" aria-selected={filter === f} onClick={() => setFilter(f)} className={chip(filter === f)}>
                      {{ all: t("All", "الكل"), live: t("Live", "منشورة"), hidden: t("Hidden", "مخفية") }[f]}
                    </button>
                  ))}
                </div>
                {filter === "all" ? (
                  /* one grid of every theme, at least 260px each */
                  <div className="diwan-stagger grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(260px,1fr))]">
                    {shown.map((e) => <ThemeCard key={e.row.id} theme={e.theme} row={e.row} nums={d.nums[e.row.id] ?? noNums} onOpen={() => setOpenId(e.row.id)} />)}
                    {FREE.map((th) => <ThemeCard key={th.id} theme={th} nums={d.nums[th.id] ?? noNums} onOpen={() => setOpenId(th.id)} />)}
                  </div>
                ) : shown.length === 0 ? (
                  <Empty title={filter === "hidden" ? t("No hidden theme. A new theme starts here.", "لا يوجد ثيم مخفي. الثيم الجديد يبدأ هنا.") : t("No theme is in the store.", "لا يوجد ثيم في المتجر.")} />
                ) : (
                  <div className="diwan-stagger grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(260px,1fr))]">
                    {shown.map((e) => <ThemeCard key={e.row.id} theme={e.theme} row={e.row} nums={d.nums[e.row.id] ?? noNums} onOpen={() => setOpenId(e.row.id)} />)}
                  </div>
                )}
              </section>
              {filter !== "all" && <section>
                <h2 className="mb-1 text-lg font-bold">{t("Free designs every store has", "التصاميم المجانية لكل متجر")}</h2>
                <p className="mb-3 text-sm text-muted">{t("Not sold: every store has them. Their look is in Bastah's code.", "لا تُباع: كل متجر يملكها. شكلها في كود بسطة.")}</p>
                <div className="diwan-stagger grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(260px,1fr))]">
                  {FREE.map((th) => <ThemeCard key={th.id} theme={th} nums={d.nums[th.id] ?? noNums} onOpen={() => setOpenId(th.id)} />)}
                </div>
              </section>}
              {open && <ThemePanel entry={open} nums={d.nums[open.row.id] ?? noNums} reload={s.reload} onClose={() => setOpenId(null)} />}
              {openFree && <FreePanel theme={openFree} nums={d.nums[openFree.id] ?? noNums} onClose={() => setOpenId(null)} />}
              {ordering && <OrderThemes entries={all} rows={d.themes} reload={s.reload} onClose={() => setOrdering(false)} />}
              {making && (
                <NewTheme
                  from={all.map((e) => e.theme)}
                  taken={new Set(d.themes.map((r) => r.id))}
                  onClose={() => setMaking(false)}
                  onMade={(id) => {
                    setMaking(false);
                    setFilter("hidden");
                    s.reload();
                    setOpenId(id);
                  }}
                />
              )}
            </div>
          );
        }}
      </Loaded>
    </div>
  );
}

const inFilter = (s: ThemeStatus, f: Filter) => (f === "live" ? s === "live" : s !== "live");

/* The way a theme goes, so staff know what each step means */
function Steps() {
  const t = useT();
  const w = useWords();
  const steps: [ThemeStatus, string][] = [
    ["live", t("In the theme store: merchants can buy it.", "في متجر الثيمات: يستطيع التجار شراءه.")],
    ["hidden", t("Out of the store: new themes wait here, and buyers keep the ones they have.", "خارج المتجر: الثيمات الجديدة تنتظر هنا، ومن اشترى ثيمًا يبقى معه.")],
  ];
  return (
    <ol className="mb-6 grid gap-x-6 gap-y-3 border-y border-fg/10 py-4 sm:grid-cols-2">
      {steps.map(([s, text]) => (
        <li key={s} className="text-sm">
          <p className="flex items-center gap-2 font-bold">
            {w.status(s)}
          </p>
          <p className="mt-0.5 text-muted">{text}</p>
        </li>
      ))}
    </ol>
  );
}

/* A theme's card, the mock-up's theme card: a 4:3 picture with 18px corners that zooms a little under
   the pointer, and a dark glass caption over its foot with the name, the price («19.99 د.أ» or «مجاني») and «→». The
   picture is the theme's own live store (real, not a sketch). Under the card, what the app adds: its state, featured,
   made in Diwan, and its numbers. */
function ThemeCard({ theme: th, row, nums: n, onOpen }: { theme: ThemeInfo; row?: ListingRow; nums: Nums; onOpen: () => void }) {
  const t = useT();
  const f = useFmt();
  const w = useWords();
  return (
    <div className="min-w-0">
      {/* the preview holds a whole (inert) store with its own buttons, so the one real button is the caption's, stretched
          over the picture so a click anywhere on it opens the theme */}
      <div className="group relative aspect-[4/3] overflow-hidden rounded-[18px] border border-dk-line bg-dk-soft focus-within:ring-2 focus-within:ring-primary">
        <div className="pointer-events-none absolute inset-0 transition-transform duration-[1200ms] [transition-timing-function:var(--dk-ease)] group-hover:scale-[1.04] motion-reduce:transform-none" aria-hidden="true">
          <ThemePreview theme={th} height="100%" sample />
        </div>
        <div className="absolute inset-x-2.5 bottom-2.5 flex items-center justify-between gap-2 rounded-[12px] bg-fg/70 px-3 py-2.5 text-white backdrop-blur-[10px]">
          <div className="min-w-0">
            <button type="button" onClick={onOpen} dir="auto" className="block max-w-full truncate font-display font-bold after:absolute after:inset-0 after:content-[''] focus-visible:outline-none ltr:text-left rtl:text-right">
              {t(th.name.en, th.name.ar)}
            </button>
            <small className="block text-[12px] text-[rgb(var(--muted-on-dark))]">{th.price > 0 ? f.jod(th.price) : t("Free", "مجاني")}</small>
          </div>
          <span aria-hidden className="rtl:-scale-x-100">→</span>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1.5 px-1">
        {row ? <Badge tone={statusTone[row.status]}>{w.status(row.status)}</Badge> : <Badge tone="grey">{t("Free for every store", "مجاني لكل متجر")}</Badge>}
        {row?.featured && <Badge tone="primary">★ {t("Featured", "مميّز")}</Badge>}
        {row?.source === "design" && <Badge tone="blue">{t("Made in Diwan", "صُنع في الديوان")}</Badge>}
      </div>
      <p className="mt-1.5 px-1 text-xs text-muted">
        {f.count(n.stores, ["store uses it", "stores use it"], { one: "يستخدمه متجر واحد", two: "يستخدمه متجران", few: "متاجر تستخدمه", many: "متجرًا يستخدمه" })}
        {row && ` · ${t(`${f.num(n.bought)} bought`, `اشتراه ${f.num(n.bought)}`)}`}
        {row && ` · ${t("place", "الترتيب")} ${f.num(row.sort)}`}
      </p>
    </div>
  );
}

function PriceBadge({ price }: { price: number }) {
  const t = useT();
  const f = useFmt();
  return price > 0 ? <Badge tone="primary">{f.jod(price)}</Badge> : <Badge tone="green">{t("Free", "مجاني")}</Badge>;
}

/* ---------------- a window over the page ---------------- */

function Modal({ label, onClose, children, wide = true }: { label: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  const t = useT();
  const panel = useRef<HTMLDivElement>(null);
  /* the keyboard goes into the window (unless a field of it took it already) and back to the button that opened it */
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement && !panel.current?.contains(document.activeElement) ? document.activeElement : null;
    if (opener || document.activeElement === document.body) panel.current?.focus({ preventScroll: true });
    return () => {
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", key);
      document.body.style.overflow = before;
    };
  }, [onClose]);
  /* on the page's root: the entrance animation around it would keep the dark behind it to the content only */
  return createPortal(
    /* (no margin: the space between the page's blocks would leave a strip at the top uncovered) */
    <div className="fixed inset-0 z-50 !m-0 flex items-center justify-center bg-black/50 p-3 sm:p-6" onClick={onClose}>
      <div ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-label={label} className={`flex max-h-full w-full flex-col overflow-hidden rounded-2xl bg-card shadow-2xl outline-none ring-1 ring-fg/10 ${wide ? "max-w-6xl" : "max-w-lg"}`} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-3 border-b border-fg/10 px-5 py-3">
          <h3 className="truncate text-lg font-bold">{label}</h3>
          <button type="button" onClick={onClose} aria-label={t("Close", "إغلاق")} className="rounded-lg p-2 hover:bg-soft">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

function Num({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-xl bg-soft px-2 py-3 text-center">
      <p className="text-lg font-bold tabular-nums">{value}</p>
      <p className="text-[11px] text-muted">{label}</p>
    </div>
  );
}

/* ---------------- the order of the store ---------------- */

/* Every theme in the order merchants see, dragged by its handle or moved by its arrows, and saved together. Featured themes
   are always first in the store, so they are a list of their own. Hidden ones are here too, marked: their place is where
   they come back. */
function OrderThemes({ entries, rows, reload, onClose }: { entries: Entry[]; rows: ListingRow[]; reload: () => void; onClose: () => void }) {
  const t = useT();
  const f = useFmt();
  const w = useWords();
  /* the list as the window opened with it (or as it was read again): what is saved is checked against it */
  const [base, setBase] = useState(rows);
  const idsOf = (list: ListingRow[], featured: boolean) => list.filter((r) => r.featured === featured).map((r) => r.id);
  const [featured, setFeatured] = useState(() => idsOf(rows, true));
  const [others, setOthers] = useState(() => idsOf(rows, false));
  const saving = useSaveState();
  const [busy, setBusy] = useState(false);
  /* nothing moves while it saves, nor while "Saved" shows before the window closes */
  const still = busy || saving.state === "success";
  const order = orderWith(base, featured, others);
  const was = base.map((r) => r.id);
  const dirty = order.join() !== was.join();
  const [msg, setMsg] = useSaid([order.join()]);
  const [changed, setChanged] = useState(false);
  const leave = useLeaveGuard(dirty, busy);
  const byId = new Map(entries.map((e) => [e.row.id, e]));
  const fill = (list: ListingRow[]) => {
    setBase(list);
    setFeatured(idsOf(list, true));
    setOthers(idsOf(list, false));
    setChanged(false);
  };

  const save = async () => {
    if (busy || !dirty) return;
    setBusy(true);
    setMsg("");
    setChanged(false);
    saving.start();
    const r = await send("/api/diwan/themes", "PUT", { order, was });
    setBusy(false);
    saving.finish(r.ok);
    if (r.ok) {
      setBase([...base].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)));
      reload();
      saving.afterSaved(onClose);
    } else if (r.status === 409) {
      setChanged(true);
      reload();
    } else setMsg(saveFailWords(t, saveFail(r)));
  };

  const group = (ids: string[], set: (x: string[]) => void, from: number) => {
    const move = (i: number, d: -1 | 1) => {
      const next = [...ids];
      [next[i], next[i + d]] = [next[i + d], next[i]];
      set(next);
    };
    return (
      <Reorder.Group axis="y" values={ids} onReorder={(x: string[]) => !still && set(x)} className="grid gap-0.5">
        {ids.map((id, i) => {
          const e = byId.get(id);
          const name = e ? t(e.theme.name.en, e.theme.name.ar) : id;
          return (
            <OrderRow key={id} value={id} first={still || i === 0} last={still || i === ids.length - 1} onUp={() => move(i, -1)} onDown={() => move(i, 1)} words={{ drag: t(`Drag ${name}`, `اسحب ${name}`), up: t(`Move ${name} up`, `انقل ${name} للأعلى`), down: t(`Move ${name} down`, `انقل ${name} للأسفل`) }}>
              <span className="w-7 shrink-0 text-center text-xs tabular-nums text-muted">{f.num(from + i + 1)}</span>
              <b dir="auto" className="min-w-0 flex-1 truncate py-2.5 text-start text-sm font-semibold">{name}</b>
              {e && e.row.status !== "live" && <Badge tone={statusTone[e.row.status]}>{w.status(e.row.status)}</Badge>}
              {e && <span className="shrink-0 px-1 text-xs text-muted">{e.row.price > 0 ? f.jod(e.row.price) : t("Free", "مجاني")}</span>}
            </OrderRow>
          );
        })}
      </Reorder.Group>
    );
  };

  return (
    <Modal label={t("Order themes", "ترتيب الثيمات")} onClose={() => leave(onClose)} wide={false}>
      <p className="border-b border-fg/10 px-5 py-3 text-sm text-muted">{t("Drag a theme by its handle, or use the arrows. Merchants see the theme store in this order.", "اسحب الثيم من مقبضه أو استخدم الأسهم. يرى التجار متجر الثيمات بهذا الترتيب.")}</p>
      {/* layoutScroll: the rows are measured right while this box is scrolled */}
      <motion.div layoutScroll className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3">
        {featured.length > 0 && (
          <section>
            <h4 className="mb-1 px-2 text-sm font-bold">★ {t("Featured: always first", "المميّزة: دائمًا أولًا")}</h4>
            {group(featured, setFeatured, 0)}
          </section>
        )}
        <section>
          {featured.length > 0 && <h4 className="mb-1 px-2 text-sm font-bold">{t("The other themes", "بقية الثيمات")}</h4>}
          {group(others, setOthers, featured.length)}
        </section>
      </motion.div>
      <div className="flex flex-wrap items-center gap-3 border-t border-fg/10 px-5 py-3">
        <SaveBtn type="button" state={saving.state} disabled={!dirty && saving.state === "idle"} onClick={save}>{t("Save", "حفظ")}</SaveBtn>
        <Btn type="button" kind="ghost" disabled={busy} onClick={() => leave(onClose)}>{t("Cancel", "إلغاء")}</Btn>
        {changed && (
          <span role="alert" className="text-sm text-red-600">
            {t("Not saved: another staff member changed the list meanwhile.", "لم يُحفظ: غيّر أحد أعضاء الفريق القائمة في هذه الأثناء.")}{" "}
            <button type="button" disabled={rows.map((r) => r.id).join() === was.join()} onClick={() => fill(rows)} className="font-semibold underline disabled:opacity-50">{t("Load the new order", "تحميل الترتيب الجديد")}</button>
          </span>
        )}
        {msg && <span role="alert" className="text-sm text-red-600">{msg}</span>}
      </div>
    </Modal>
  );
}

/* ---------------- one theme of the store ---------------- */

function ThemePanel({ entry: { row, theme: th }, nums: n, reload, onClose }: { entry: Entry; nums: Nums; reload: () => void; onClose: () => void }) {
  const t = useT();
  const f = useFmt();
  const w = useWords();
  const [tab, setTab] = useState<"release" | "details">("release");
  const [asking, setAsking] = useState<ThemeStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const next = NEXT_STATUS[row.source][row.status];
  /* Details stays open behind the Release tab, so what is typed there is kept; closing the window asks about it */
  const askUnsaved = useAskUnsaved();
  /* the theme's "last changed" before and after a step made here: Details saves against the new one */
  const [moved, setMoved] = useState<{ was: string; now: string } | null>(null);
  /* the "last changed" of the theme as this window shows it, sent when it goes in the store: the list's, or a newer one
     from a step or a save made here since */
  const [mine, setMine] = useState("");
  const listed = row.updatedAt ?? "";
  const seen = mine > listed ? mine : listed;
  /* a save on Details still on its way: a step waits for the "last changed" it brings */
  const [saving, setSaving] = useState(false);

  const move = async (to: ThemeStatus) => {
    setBusy(true);
    setMsg(null);
    const r = await send(`/api/diwan/themes/${row.id}`, "PATCH", to === "live" ? { status: to, updatedAt: seen } : { status: to });
    setBusy(false);
    setAsking(null);
    if (r.ok) {
      if (typeof r.data?.updatedAt === "string") {
        setMoved({ was: String(r.data.was ?? ""), now: r.data.updatedAt });
        /* not when somebody else's change came in between: that one is not on this window yet */
        if (r.data.was === seen) setMine(r.data.updatedAt);
      }
      setMsg({ ok: true, text: t(`Now: ${w.status(to)}`, `الآن: ${w.status(to)}`) });
      reload();
    } else {
      if (r.status === 409) reload();
      setMsg({ ok: false, text: r.data?.result === "not-ready" ? w.missing(r.data.missing) : movedMeanwhile(t, r) ?? saveFailWords(t, saveFail(r)) });
    }
  };

  const remove = async () => {
    setBusy(true);
    const r = await send(`/api/diwan/themes/${row.id}`, "DELETE");
    setBusy(false);
    if (r.ok) {
      onClose();
      reload();
    } else {
      if (r.status === 409) reload();
      setMsg({ ok: false, text: r.data?.result !== "not-allowed" || r.status !== 409 ? saveFailWords(t, saveFail(r)) : t("Only a hidden theme nobody bought can be deleted. Hide it instead.", "يمكن حذف الثيم المخفي الذي لم يشترِه أحد فقط. أخفِه بدلًا من ذلك.") });
    }
  };

  return (
    <Modal label={t(th.name.en, th.name.ar)} onClose={() => askUnsaved(onClose)}>
      <div className="grid min-h-0 flex-1 overflow-y-auto lg:grid-cols-[1fr_24rem] lg:overflow-hidden">
        <div className="p-4 lg:min-h-0 lg:overflow-y-auto">
          <ThemePreview theme={th} height="min(70vh, 640px)" scroll sample />
        </div>
        <div className="border-t border-fg/10 lg:min-h-0 lg:overflow-y-auto lg:border-s lg:border-t-0">
          <div className="flex flex-wrap items-center gap-1.5 px-5 pt-4">
            <Badge tone={statusTone[row.status]}>{w.status(row.status)}</Badge>
            <PriceBadge price={row.price} />
            {row.featured && <Badge tone="primary">★ {t("Featured", "مميّز")}</Badge>}
            <Badge tone={row.source === "design" ? "blue" : "grey"}>{row.source === "design" ? t("Made in Diwan", "صُنع في الديوان") : t("In Bastah's code", "في كود بسطة")}</Badge>
          </div>
          <div className="mx-5 mt-4 flex gap-1 rounded-xl bg-soft p-1" role="tablist">
            {(["release", "details"] as const).map((k) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`h-8 flex-1 rounded-lg text-sm font-semibold transition ${tab === k ? "bg-card shadow-sm" : "text-muted hover:text-fg"}`}>
                {k === "release" ? t("Release", "النشر") : t("Details", "التفاصيل")}
              </button>
            ))}
          </div>
          {tab === "release" && (
            <div className="space-y-5 p-5">
              <div className="grid grid-cols-3 gap-2">
                <Num label={t("Stores using it", "متاجر تستخدمه")} value={f.num(n.stores)} />
                <Num label={t("Bought", "مرات الشراء")} value={f.num(n.bought)} />
                {/* the theme checkout takes no money yet (THEME_CHECKOUT_CHARGES): a theme bought brought nothing in */}
                <Num label={t("Money in", "الدخل")} value={THEME_CHECKOUT_CHARGES ? f.jod(n.revenue) : t("Not charged", "دون تحصيل")} />
              </div>
              <div className="space-y-2">
                <p className="text-sm font-bold">{t("Where it is", "أين هو الآن")}</p>
                <p className="text-sm text-muted">
                  {row.status === "live" ? t("In the theme store: merchants can see and buy it.", "في متجر الثيمات: يراه التجار ويستطيعون شراءه.")
                    : row.releasedAt ? t("Out of the theme store. Merchants who bought it keep it.", "خارج متجر الثيمات. يبقى مع التجار الذين اشتروه.")
                    : t("Not in the theme store yet: only staff see it.", "ليس في متجر الثيمات بعد: يراه الفريق فقط.")}
                </p>
                {asking ? (
                  <div className="rounded-xl bg-amber-500/10 p-3 text-sm ring-1 ring-amber-500/30">
                    <p className="font-semibold">{w.move(row.status, asking)}?</p>
                    {w.ask(asking) && <p className="mt-1 text-muted">{w.ask(asking)}</p>}
                    <div className="mt-3 flex gap-2">
                      <Btn kind={asking === "hidden" ? "danger" : "primary"} disabled={busy || saving} onClick={() => move(asking)}>{t("Yes", "نعم")}</Btn>
                      <Btn kind="ghost" disabled={busy} onClick={() => setAsking(null)}>{t("Cancel", "إلغاء")}</Btn>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {next.map((to) => (
                      <Btn key={to} kind={to === "hidden" ? "ghost" : "primary"} disabled={busy} onClick={() => (to === "live" || to === "hidden" ? setAsking(to) : move(to))}>
                        {w.move(row.status, to)}
                      </Btn>
                    ))}
                  </div>
                )}
                {msg && <p role="status" className={`text-sm font-semibold ${msg.ok ? "text-success" : "text-red-600"}`}>{msg.text}</p>}
              </div>
              {row.source === "design" && (
                <div className="space-y-2">
                  <p className="text-sm font-bold">{t("Its design", "تصميمه")}</p>
                  <p className="text-sm text-muted">{t("Change its look in the store designer, with sample products. Save there, then come back.", "غيّر شكله في مصمّم المتجر مع منتجات تجريبية. احفظ هناك ثم ارجع.")}</p>
                  {row.status === "live" && <p className="text-xs text-amber-700">{t("It is live: a saved change reaches the theme store at once.", "إنه منشور: أي تعديل محفوظ يصل إلى متجر الثيمات فورًا.")}</p>}
                  <a href={`/design?catalog=${row.id}`} className="inline-flex h-10 items-center rounded-xl bg-ink px-4 text-sm font-semibold text-onink hover:bg-deep">{t("Open in the designer", "فتحه في المصمّم")}</a>
                </div>
              )}
              <dl className="space-y-1 text-xs text-muted">
                <div className="flex justify-between gap-2"><dt>{t("First released", "أول نشر")}</dt><dd>{f.date(row.releasedAt)}</dd></div>
                <div className="flex justify-between gap-2"><dt>{t("Last changed", "آخر تعديل")}</dt><dd>{f.dateTime(row.updatedAt)}</dd></div>
              </dl>
              {(row.status === "live" || row.releasedAt) && (
                <a href={`/store?theme=${themeAddress(row.id)}`} target="_blank" rel="noreferrer" className="block rounded-xl border border-fg/15 px-3 py-2 text-center text-sm font-semibold hover:bg-soft">
                  {t("Open the full sample store", "فتح المتجر التجريبي كاملًا")}
                </a>
              )}
              {row.source === "design" && row.status !== "live" && n.bought === 0 && (
                <button type="button" disabled={busy} onClick={async () => (await askConfirm({ title: t("Delete this theme for good?", "حذف هذا الثيم نهائيًا؟"), confirm: t("Delete", "حذف"), danger: true })) && remove()} className="text-sm font-semibold text-red-600 hover:underline">
                  {t("Delete this theme", "حذف هذا الثيم")}
                </button>
              )}
            </div>
          )}
          <div hidden={tab !== "details"}>
            <DetailsForm key={row.id} row={row} code={row.source === "code" ? themes.find((x) => x.id === row.id) ?? null : null} reload={reload} moved={moved} onSaved={setMine} busy={saving} setBusy={setSaving} />
          </div>
        </div>
      </div>
    </Modal>
  );
}

/* ---------------- its words, price and place ---------------- */

const biText = (v: Bi | null | undefined) => ({ en: v?.en ?? "", ar: v?.ar ?? "" });
const linesOf = (list: Bi[] | null | undefined) => ({ en: (list ?? []).map((x) => x.en).join("\n"), ar: (list ?? []).map((x) => x.ar).join("\n") });
function listOf(v: { en: string; ar: string }): Bi[] {
  const en = v.en.split("\n");
  const ar = v.ar.split("\n");
  return Array.from({ length: Math.max(en.length, ar.length) }, (_, i) => ({ en: (en[i] ?? "").trim(), ar: (ar[i] ?? "").trim() })).filter((x) => x.en || x.ar);
}

/* what the form shows for a theme */
const valuesOf = (r: ListingRow) => ({
  name: biText(r.name), tagline: biText(r.tagline), about: biText(r.about), features: linesOf(r.features), tags: linesOf(r.tags),
  price: String(r.price), sort: String(r.sort), featured: r.featured,
  demo: { name: biText(r.demo?.name), about: biText(r.demo?.about), color: r.demo?.color ?? "#1f0433" },
});

function DetailsForm({ row, code, reload, moved, onSaved, busy, setBusy }: { row: ListingRow; code: ThemeInfo | null; reload: () => void; moved: { was: string; now: string } | null; /* the new "last changed" */ onSaved: (now: string) => void; busy: boolean; setBusy: (busy: boolean) => void }) {
  const t = useT();
  const w = useWords();
  const [name, setName] = useState(biText(row.name));
  const [tagline, setTagline] = useState(biText(row.tagline));
  const [about, setAbout] = useState(biText(row.about));
  const [features, setFeatures] = useState(linesOf(row.features));
  const [tags, setTags] = useState(linesOf(row.tags));
  const [price, setPrice] = useState(String(row.price));
  const [sort, setSort] = useState(String(row.sort));
  const [featured, setFeatured] = useState(row.featured);
  const [demo, setDemo] = useState({ name: biText(row.demo?.name), about: biText(row.demo?.about), color: row.demo?.color ?? "#1f0433" });
  /* the theme's "last changed" this form was filled from: the server refuses the save when another staff member saved
     it since (app/api/diwan/themes/[id] PATCH, "changed"), instead of this form putting back what they changed */
  const [version, setVersion] = useState(row.updatedAt ?? "");
  /* what is saved, as the form shows it: anything else is a change not saved yet */
  const [base, setBase] = useState(() => JSON.stringify(valuesOf(row)));
  const typed = JSON.stringify({ name, tagline, about, features, tags, price, sort, featured, demo });
  const dirty = typed !== base;
  const fill = (r: ListingRow) => {
    setName(biText(r.name));
    setTagline(biText(r.tagline));
    setAbout(biText(r.about));
    setFeatures(linesOf(r.features));
    setTags(linesOf(r.tags));
    setPrice(String(r.price));
    setSort(String(r.sort));
    setFeatured(r.featured);
    setDemo({ name: biText(r.demo?.name), about: biText(r.demo?.about), color: r.demo?.color ?? "#1f0433" });
    setVersion(r.updatedAt ?? "");
    setBase(JSON.stringify(valuesOf(r)));
  };
  /* a step made on the Release tab changed nothing here */
  useEffect(() => {
    if (moved) setVersion((v) => (v === moved.was ? moved.now : v));
  }, [moved]);
  /* a newer copy arrived (another staff member's save) and nothing is typed here: the form shows it */
  useEffect(() => {
    if (!dirty && (row.updatedAt ?? "") > version) fill(row);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [row.updatedAt]);
  /* the fields wait while a save runs, so what is saved is what they show */
  useLeaveGuard(dirty, busy);
  /* Save shows the save reaching the server (StatefulButton.tsx): its "Saved" is the confirmation; the line beside it says
     why when it was not kept */
  const saving = useSaveState();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  /* a message about the form goes when the form is changed */
  useEffect(() => setMsg(null), [typed]);
  /* what another staff member saved since this form was filled */
  const [newer, setNewer] = useState<ListingRow | null>(null);
  /* on a code theme an empty box keeps the code's own words: they show greyed in it */
  const ph = (v: Bi | undefined, lang: "en" | "ar") => (code ? v?.[lang] ?? "" : "");
  const phList = (v: Bi[] | undefined, lang: "en" | "ar") => (code ? (v ?? []).map((x) => x[lang]).join("\n") : "");

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const words = { name, tagline, about, features: listOf(features), tags: listOf(tags), demo: row.source === "design" ? demo : undefined };
    const over = listingProblem(words);
    if (over) return setMsg({ ok: false, text: listingProblemText(over, t("en", "ar") as "en" | "ar") });
    setBusy(true);
    saving.start();
    setMsg(null);
    setNewer(null);
    const r = await send(`/api/diwan/themes/${row.id}`, "PATCH", { ...words, price, sort: Number(sort), featured, updatedAt: version });
    setBusy(false);
    saving.finish(r.ok);
    if (r.ok) {
      if (typeof r.data?.updatedAt === "string") {
        setVersion(r.data.updatedAt);
        onSaved(r.data.updatedAt);
      }
      setBase(typed);
      reload();
    } else if (r.data?.result === "changed" && r.data?.row) {
      /* someone else saved first: nothing of this one was saved, and what is typed stays until the newer values are asked for */
      setNewer(r.data.row as ListingRow);
      reload();
    } else if (r.data?.result === "not-ready") {
      /* it is in the store: it can't be saved without what merchants see there */
      setMsg({ ok: false, text: w.missing(r.data.missing) });
    } else {
      const fieldName = r.data?.field;
      setMsg({ ok: false, text: r.data?.why === "long" || r.data?.why === "many" ? listingProblemText(r.data, t("en", "ar") as "en" | "ar") : fieldName === "price" ? t(`The price must be 0 to ${LISTING_LIMITS.maxPrice} JOD.`, `يجب أن يكون السعر بين 0 و${LISTING_LIMITS.maxPrice} د.أ.`) : fieldName === "name" ? t("A theme made here needs a name.", "الثيم المصنوع هنا يحتاج اسمًا.") : fieldName === "sort" ? t("The place must be a whole number.", "يجب أن يكون الترتيب رقمًا صحيحًا.") : saveFailWords(t, saveFail(r)) });
    }
  };

  /* no maxLength: a browser cuts a pasted text at it without a word; Save says what is too long (listingProblem) */
  const Pair = ({ label, v, set, ml = false, phv }: { label: string; v: { en: string; ar: string }; set: (x: { en: string; ar: string }) => void; ml?: boolean; phv?: { en: string; ar: string } }) => (
    <fieldset className="space-y-1.5">
      <legend className="mb-1 text-sm font-semibold">{label}</legend>
      {(["en", "ar"] as const).map((l) =>
        ml ? (
          <textarea key={l} dir={l === "ar" ? "rtl" : "ltr"} lang={l} rows={3} className={area} aria-label={`${label} (${l === "ar" ? "العربية" : "English"})`} placeholder={phv?.[l] || (l === "ar" ? "بالعربية" : "In English")} value={v[l]} onChange={(e) => set({ ...v, [l]: e.target.value })} />
        ) : (
          <input key={l} dir={l === "ar" ? "rtl" : "ltr"} lang={l} className={field} aria-label={`${label} (${l === "ar" ? "العربية" : "English"})`} placeholder={phv?.[l] || (l === "ar" ? "بالعربية" : "In English")} value={v[l]} onChange={(e) => set({ ...v, [l]: e.target.value })} />
        ),
      )}
    </fieldset>
  );

  return (
    <form onSubmit={save} className="space-y-4 p-5">
      <fieldset disabled={busy} className="min-w-0 space-y-4">
      {code && <p className="rounded-xl bg-soft px-3 py-2 text-xs text-muted">{t("A theme in Bastah's code: an empty box keeps the code's own words (shown grey).", "ثيم في كود بسطة: الخانة الفارغة تُبقي كلمات الكود (تظهر باهتة).")}</p>}
      {Pair({ label: t("Name", "الاسم"), v: name, set: setName, phv: code ? { en: ph(code.name, "en"), ar: ph(code.name, "ar") } : undefined })}
      {Pair({ label: t("Short line", "سطر قصير"), v: tagline, set: setTagline, phv: code ? { en: ph(code.tagline, "en"), ar: ph(code.tagline, "ar") } : undefined })}
      {Pair({ label: t("About it", "عنه"), v: about, set: setAbout, ml: true, phv: code ? { en: ph(code.about, "en"), ar: ph(code.about, "ar") } : undefined })}
      {Pair({ label: t(`What it has (one a line, up to ${LISTING_LIMITS.features}, English and Arabic lines in the same order)`, `ما يحتويه (سطر لكل ميزة، ${LISTING_LIMITS.features} كحد أقصى، بنفس الترتيب بالعربية والإنجليزية)`), v: features, set: setFeatures, ml: true, phv: code ? { en: phList(code.features, "en"), ar: phList(code.features, "ar") } : undefined })}
      {Pair({ label: t(`Tags (one a line, up to ${LISTING_LIMITS.tags})`, `الوسوم (سطر لكل وسم، ${LISTING_LIMITS.tags} كحد أقصى)`), v: tags, set: setTags, ml: true, phv: code ? { en: phList(code.tags, "en"), ar: phList(code.tags, "ar") } : undefined })}
      <div className="grid grid-cols-2 gap-3">
        <label className="space-y-1 text-sm font-semibold">
          <span>{t("Price (JOD, 0 is free)", "السعر (د.أ، 0 مجاني)")}</span>
          <input inputMode="decimal" dir="ltr" className={field} value={price} onChange={(e) => setPrice(typedMoney(e.target.value))} />
        </label>
        <label className="space-y-1 text-sm font-semibold">
          <span>{t("Place in the store", "الترتيب في المتجر")}</span>
          <input inputMode="numeric" dir="ltr" className={field} value={sort} onChange={(e) => setSort(latin(e.target.value).replace(/\D/g, ""))} />
        </label>
      </div>
      <p className="-mt-2 text-xs text-muted">{t("Smaller places come first; featured themes come before all others.", "الترتيب الأصغر يظهر أولًا، والثيمات المميزة قبل غيرها.")}</p>
      <label className="flex items-center gap-2 text-sm font-semibold">
        <input type="checkbox" className="h-4 w-4" checked={featured} onChange={(e) => setFeatured(e.target.checked)} />
        {t("Featured: first in the store, with a mark", "مميّز: أولًا في المتجر مع علامة")}
      </label>
      {row.source === "design" && (
        <fieldset className="space-y-3 rounded-xl bg-soft p-3">
          <legend className="text-sm font-bold">{t("Its sample store", "متجره التجريبي")}</legend>
          {Pair({ label: t("Store name", "اسم المتجر"), v: demo.name, set: (x) => setDemo({ ...demo, name: x }) })}
          {Pair({ label: t("What it sells", "ماذا يبيع"), v: demo.about, set: (x) => setDemo({ ...demo, about: x }) })}
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input type="color" className="h-9 w-12 cursor-pointer rounded-lg border border-control bg-card" value={demo.color} onChange={(e) => setDemo({ ...demo, color: e.target.value })} />
            {t("Its colour", "لونه")}
          </label>
          <p className="text-xs text-muted">{t("Its pictures and texts are in its design (the designer).", "صوره ونصوصه في تصميمه (المصمّم).")}</p>
        </fieldset>
      )}
      </fieldset>
      <div className="flex items-center gap-3">
        <SaveBtn type="submit" state={saving.state}>{t("Save", "حفظ")}</SaveBtn>
        {newer && <p><ChangedMeanwhile onLoad={() => (fill(newer), setNewer(null))} /></p>}
        {msg && <p role="status" className={`text-sm font-semibold ${msg.ok ? "text-success" : "text-red-600"}`}>{msg.text}</p>}
      </div>
    </form>
  );
}

/* ---------------- the free designs (read-only) ---------------- */

function FreePanel({ theme: th, nums: n, onClose }: { theme: ThemeInfo; nums: Nums; onClose: () => void }) {
  const t = useT();
  const f = useFmt();
  const about = t(th.about.en, th.about.ar) || t(th.tagline.en, th.tagline.ar);
  return (
    <Modal label={t(th.name.en, th.name.ar)} onClose={onClose}>
      <div className="grid min-h-0 flex-1 overflow-y-auto lg:grid-cols-[1fr_20rem] lg:overflow-hidden">
        <div className="p-4 lg:min-h-0 lg:overflow-y-auto">
          <ThemePreview theme={th} height="min(70vh, 640px)" scroll sample />
        </div>
        <div className="space-y-5 border-t border-fg/10 p-5 lg:overflow-y-auto lg:border-s lg:border-t-0">
          <Num label={t("Stores using it", "متاجر تستخدمه")} value={f.num(n.stores)} />
          {about && <p className="text-sm leading-relaxed">{about}</p>}
          <p className="text-xs text-muted">{t("Free for every store, so it is not in the theme store. Its look changes with Bastah's code; the starter design new stores get is in Platform settings.", "مجاني لكل متجر، لذلك ليس في متجر الثيمات. شكله يتغير مع كود بسطة، والتصميم الذي تبدأ به المتاجر الجديدة في إعدادات المنصة.")}</p>
          <a href={th.id === "dukkan" ? "/store?original=1" : `/store?theme=${th.id}`} target="_blank" rel="noreferrer" className="block rounded-xl border border-fg/15 px-3 py-2 text-center text-sm font-semibold hover:bg-soft">
            {t("Open the full sample store", "فتح المتجر التجريبي كاملًا")}
          </a>
        </div>
      </div>
    </Modal>
  );
}

/* ---------------- a new theme ---------------- */

const codeNameOf = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").replace(/^[^a-z]+/, "").slice(0, 31);

/* A theme's permanent id, which stores and purchases point to. Staff never see or type it: it comes from the English name,
   with a number added when that one is taken or belongs to Bastah ("noir-blanc", "noir-blanc-2"...). */
function themeIdFor(nameEn: string, taken: Set<string>): string {
  const base = (codeNameOf(nameEn) || "theme").slice(0, 27).replace(/-+$/, "");
  for (let n = 1; n < 1000; n++) {
    const id = n === 1 ? base : `${base}-${n}`;
    if (themeIdOk(id) && !taken.has(id)) return id;
  }
  return `theme-${Date.now().toString(36)}`;
}

function NewTheme({ from, taken, onClose, onMade }: { from: ThemeInfo[]; taken: Set<string>; onClose: () => void; onMade: (id: string) => void }) {
  const t = useT();
  const [name, setName] = useState({ en: "", ar: "" });
  const [start, setStart] = useState("starter");
  const making = useSending();
  const busy = making.busy;
  const [err, setErr] = useSaid([name, start]);
  const leave = useLeaveGuard(!!(name.en.trim() || name.ar.trim()), busy);
  const close = () => leave(onClose);
  /* what was sent and got no answer: the same choices send exactly that again (the list may have loaded since, with the
     theme made then in it, and the id made here would be another) */
  const tried = useRef({ choice: "", body: {} as { id: string; name: typeof name; design: unknown } });
  const choices = useMemo(() => [{ id: "starter", label: t("The starter design (Platform settings)", "التصميم الأساسي (إعدادات المنصة)") }, { id: "original", label: t("Bastah's original design", "تصميم بسطة الأصلي") }, ...[madaTheme, ...from].map((x) => ({ id: `theme:${x.id}`, label: t(`A copy of ${x.name.en}`, `نسخة من ${x.name.ar}`) }))], [from, t]);

  const make = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    if (visibleLength(name.en) < 2 || visibleLength(name.ar) < 2) return setErr(t("Give it a name in English and Arabic.", "أعطه اسمًا بالعربية والإنجليزية."));
    const over = listingProblem({ name });
    if (over) return setErr(listingProblemText(over, t("en", "ar") as "en" | "ar"));
    const r = await making.send(makeIt, (x) => x !== "no-design" && x.ok);
    if (!r) return;
    /* no answer from the starter design: nothing is made from the wrong one */
    if (r === "no-design") return setErr(t("The starter design could not be loaded, so no theme was made. Try again.", "تعذّر تحميل التصميم الأساسي، فلم يُنشأ أي ثيم. حاول مجددًا."));
    if (r.ok) onMade(r.data?.id ?? tried.current.body.id);
    else setErr(saveFailWords(t, saveFail(r)));
  };
  const makeIt = async () => {
    const choice = JSON.stringify([name, start]);
    if (tried.current.choice === choice) return send("/api/diwan/themes", "POST", tried.current.body);
    let design: unknown = defaultConfig;
    if (start === "starter") {
      const j = await fetch("/api/platform/template", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
      /* template null: Bastah uses its original design. No answer is not that */
      if (!j || !("template" in j)) return "no-design" as const;
      design = j.template ? designFrom(j.template) : defaultConfig;
    } else if (start.startsWith("theme:")) {
      const src = [madaTheme, ...from].find((x) => x.id === start.slice(6));
      /* the theme as a merchant gets it, never with the reviews, products and pages made up for its preview */
      if (src) design = src.build("en", { samples: false });
    }
    const body = { id: themeIdFor(name.en, taken), name, design };
    const r = await send("/api/diwan/themes", "POST", body);
    tried.current = r.status === 0 || r.status >= 500 ? { choice, body } : { choice: "", body };
    return r;
  };

  return (
    <Modal label={t("New theme", "ثيم جديد")} onClose={close} wide={false}>
      <form onSubmit={make} className="space-y-4 overflow-y-auto p-5">
        <p className="text-sm text-muted">{t("It starts hidden: only staff see it. Then change its look in the designer, write its details, and put it in the store.", "يبدأ مخفيًا يراه الفريق فقط. بعدها غيّر شكله في المصمّم، واكتب تفاصيله، ثم انشره في المتجر.")}</p>
        <fieldset disabled={busy} className="space-y-1.5">
          <legend className="mb-1 text-sm font-semibold">{t("Name", "الاسم")}</legend>
          <input dir="ltr" lang="en" className={field} placeholder="In English" aria-label={t("Name in English", "الاسم بالإنجليزية")} value={name.en} onChange={(e) => setName({ ...name, en: e.target.value })} autoFocus />
          <input dir="rtl" lang="ar" className={field} placeholder="بالعربية" aria-label={t("Name in Arabic", "الاسم بالعربية")} value={name.ar} onChange={(e) => setName({ ...name, ar: e.target.value })} />
        </fieldset>
        <label className="block space-y-1 text-sm font-semibold">
          <span>{t("Start from", "ابدأ من")}</span>
          <select className={field} value={start} onChange={(e) => setStart(e.target.value)}>
            {choices.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
        </label>
        {err && <p role="alert" className="text-sm font-semibold text-red-600">{err}</p>}
        <div className="flex gap-2">
          <Btn type="submit" disabled={busy}>{busy ? t("Making…", "جارٍ الإنشاء…") : t("Make the theme", "إنشاء الثيم")}</Btn>
          <Btn type="button" kind="ghost" onClick={close}>{t("Cancel", "إلغاء")}</Btn>
        </div>
      </form>
    </Modal>
  );
}
