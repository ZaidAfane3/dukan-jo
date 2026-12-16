"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { dateLocale } from "../content";
import { usePrefs } from "../Prefs";
import { DkIcon, type DkIconName } from "../dash/Icon";
import { EmptyState } from "../dash/EmptyState";
import { dkBtn } from "../dash/Button";
import { ArchOutline, type IconName } from "./icons";
import { navItemFor } from "./nav";
import type { Role } from "./perms";
import { noteNoConnection } from "../connection";
import { timeoutSignal } from "../timeoutSignal";
import { arManyAt } from "../undo";
import { toSignIn } from "./signInAgain";
import { StatefulButton, type StatefulButtonProps } from "../StatefulButton";

/* Diwan's shared building blocks, so every page looks and behaves the same. Every page reads live data from
   /api/diwan/... with useApi; there is no sample data anywhere in Diwan. Merchant text is always shown as plain text
   (React escapes it); never use dangerouslySetInnerHTML here. */

/** Who is signed in to Diwan (given by the frame, DiwanShell), for a greeting */
export type SignedInStaff = { name: string; email: string; role: Role };
export const StaffContext = createContext<SignedInStaff | null>(null);
export const useStaff = () => useContext(StaffContext);

/** Picks the English or Arabic text for the current language */
export function useT() {
  const { lang } = usePrefs();
  return useCallback((en: string, ar: string) => (lang === "ar" ? ar : en), [lang]);
}

export type ApiState<T> = { data: T | null; error: string | null; loading: boolean; reload: () => void };

/** Loads JSON from a Diwan API route. A signed-out answer sends the page to the sign-in, keeping the text typed on it
    and coming back here afterwards (signInAgain.tsx toSignIn). */
export function useApi<T>(url: string | null): ApiState<T> {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(!!url);
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!url) return;
    let alive = true;
    setLoading(true);
    /* stopped when the page closes or asks again, and given up after 20 s (the page shows its error and "Try again"
       instead of a spinner that turns forever) */
    const stop = new AbortController();
    fetch(url, { credentials: "same-origin", cache: "no-store", signal: timeoutSignal(20_000, stop.signal) })
      .then(async (r) => {
        if (r.status === 401) {
          toSignIn();
          return;
        }
        const j = await r.json().catch(() => null);
        if (!alive) return;
        if (!r.ok) setError(j?.result ?? `error ${r.status}`);
        else {
          setData(j as T);
          setError(null);
        }
      })
      .catch(() => alive && setError("offline"))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
      stop.abort();
    };
  }, [url, n]);
  return { data, error, loading, reload: () => setN((x) => x + 1) };
}

/** Sends a change to a Diwan API route. Resolves to the JSON answer and whether it worked. It never throws: with no
    connection it resolves to status 0 (like the sign-in form), so every page ends its "Saving…" and shows its message. */
/** A form that makes something (an announcement, a pop-up, a page): `key()` is its request's key, the same for a repeat
    of that request (a double click, a retry after a lost answer) and new once it was made (`made()`), so the server makes
    it once (server/onceKey.ts); `begin()` is false while a save is already on its way (a second click does nothing), and
    `end()` lets the next one go. */
export function useCreateOnce() {
  /* the key belongs to exactly what was sent: the same form sent again (its answer was lost) reuses it, so the server
     makes it once; a form changed since gets a new key, so its changes are saved, never answered with the first save */
  const key = useRef<{ what: string; key: string } | null>(null);
  const busy = useRef(false);
  return {
    key: (sent?: unknown) => {
      const what = JSON.stringify(sent ?? null);
      if (!key.current || key.current.what !== what)
        key.current = { what, key: typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `k${Date.now().toString(36)}${Math.random().toString(36).slice(2)}` };
      return key.current.key;
    },
    made: () => {
      key.current = null;
    },
    begin: () => !busy.current && (busy.current = true),
    end: () => {
      busy.current = false;
    },
  };
}

export async function send(url: string, method: "POST" | "PUT" | "PATCH" | "DELETE", body?: unknown): Promise<{ ok: boolean; status: number; data: any }> {
  let r: Response;
  try {
    r = await fetch(url, {
      method,
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      /* a save with no answer in a minute ends like one with no connection (a theme's design can be a few MB to send) */
      signal: timeoutSignal(60_000),
    });
  } catch {
    noteNoConnection();
    return { ok: false, status: 0, data: null };
  }
  if (r.status === 401) toSignIn();
  /* a change was made: the sidebar's red numbers are asked again (components/diwan/badges.tsx) */
  if (r.ok) window.dispatchEvent(new Event(DIWAN_CHANGED));
  return { ok: r.ok, status: r.status, data: await r.json().catch(() => null) };
}

/** The window event send() raises after every change that worked */
export const DIWAN_CHANGED = "diwan:changed";

/** What a refusal of the sign-in or of the request itself means, in words (null for any other answer). Diwan has no
    roles, so a 403 is not about what someone may do: "forbidden" is a change sent from a page opened at another address
    or left open from before (server/auth.ts sameOrigin), "not-allowed" what the account can't do; a 401 is a session
    that ended (the page is on its way to the sign-in). */
export function refusedWords(t: (en: string, ar: string) => string, r: { status: number; data: any }): string | null {
  if (r.status === 401) return t("You were signed out. Sign in again and try once more.", "انتهت جلستك. سجّل الدخول مجددًا وحاول مرة أخرى.");
  if (r.status !== 403) return null;
  if (r.data?.result === "not-allowed") return t("This account can't do this.", "لا يستطيع هذا الحساب القيام بذلك.");
  return t("This page is out of date or was opened from another address. Reload it from Bastah's own address and try again.", "هذه الصفحة قديمة أو فُتحت من عنوان آخر. أعد تحميلها من عنوان بسطة نفسها وحاول مجددًا.");
}

/* ---------------- formatting ---------------- */

/** The Arabic forms of a counted noun for f.count: one and two are whole phrases (no number), few (3–10, and 0) and many
    (11 and more) follow the number */
export type ArForms = { one: string; two: string; few: string; many: string };

export function useFmt() {
  const { lang } = usePrefs();
  /* the same dates as the rest of Bastah: يناير … ديسمبر, Western digits (components/content.ts) */
  const loc = dateLocale(lang);
  return {
    date: (v: string | number | null | undefined) => (v ? new Date(v).toLocaleDateString(loc, { day: "numeric", month: "short", year: "numeric" }) : "—"),
    dateTime: (v: string | number | null | undefined) =>
      v ? new Date(v).toLocaleString(loc, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—",
    /** An amount the way the store pages write one (components/storefront/parts.tsx money): each amount on its own, a
        whole one without decimals ("22"), any other with at least two ("12.50", never "12.5"; fils kept: "4.125") */
    jod: (v: number | string | null | undefined) => {
      const n = Number(v ?? 0) || 0;
      const whole = Math.round(n * 1000) % 1000 === 0;
      return `${n.toLocaleString(loc, { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 3 })} ${lang === "ar" ? "د.أ" : "JOD"}`;
    },
    num: (v: number | string | null | undefined) => Number(v ?? 0).toLocaleString(loc),
    /** A counted noun in the page's language, the one way every Diwan count is written: English "1 store" / "2 stores";
        Arabic by its own forms, 1 «متجر واحد», 2 «متجران», 3–10 «3 متاجر», 11 and more «11 متجرًا», 0 «0 متاجر» (the
        rule of components/undo.ts arCount, with the number written as f.num writes it). A form can carry the words
        that go with it ("store matches" / "stores match", «متجر واحد مطابق» …). */
    count: (n: number, en: readonly [one: string, many: string], ar: ArForms) => {
      const num = Number(n).toLocaleString(loc);
      if (lang !== "ar") return `${n === 1 ? "1" : num} ${n === 1 ? en[0] : en[1]}`;
      if (n === 1) return ar.one;
      if (n === 2) return ar.two;
      const r = Math.abs(n) % 100;
      return `${num} ${n === 0 || (r >= 3 && r <= 10) ? ar.few : arManyAt(n, ar.many)}`;
    },
    /** The day as the mock-up's short tables write it (html:1326): «اليوم» / «أمس» ("Today" / "Yesterday"), else the date */
    day: (v: string | number | null | undefined) => {
      if (!v) return "—";
      const d = new Date(v);
      const start = new Date();
      start.setHours(0, 0, 0, 0);
      if (d >= start) return lang === "ar" ? "اليوم" : "Today";
      if (d.getTime() >= start.getTime() - 86_400_000) return lang === "ar" ? "أمس" : "Yesterday";
      return d.toLocaleDateString(loc, { day: "numeric", month: "short", year: d.getFullYear() === start.getFullYear() ? undefined : "numeric" });
    },
    /** The clock time only, «10:42» (the mock-up's logs, html:1339); `day` goes with it on lines older than today */
    time: (v: string | number | null | undefined) => (v ? new Date(v).toLocaleTimeString(loc, { hour: "2-digit", minute: "2-digit" }) : "—"),
    ago: (v: string | number | null | undefined) => {
      if (!v) return "—";
      const s = (Date.now() - new Date(v).getTime()) / 1000;
      const rtf = new Intl.RelativeTimeFormat(loc, { numeric: "auto" });
      if (s < 3600) return rtf.format(-Math.max(1, Math.round(s / 60)), "minute");
      if (s < 86400) return rtf.format(-Math.round(s / 3600), "hour");
      return rtf.format(-Math.round(s / 86400), "day");
    },
  };
}

/* ---------------- pieces ---------------- */

/* a card (the mock-up's .card, html:118): white, a thin Silver line, 18px corners. Written in Tailwind classes (not the
   shared .dk-card) so a page can still change its padding (`${card} p-0`). `cardHov`: it lifts 3px with the soft
   Dark shadow under the pointer (.card.hov, html:119), for cards in a grid. */
export const card = "rounded-[18px] border border-dk-line bg-white p-5";
export const cardHov = "transition-[box-shadow,transform] duration-[350ms] [transition-timing-function:var(--dk-ease)] hover:-translate-y-[3px] hover:shadow-[var(--dk-shadow)] motion-reduce:transform-none";
export const field =
  "h-10 w-full rounded-xl border border-control bg-card px-3 text-sm outline-none transition placeholder:text-muted/70 focus:border-primary focus:ring-2 focus:ring-primary/25";
export const area =
  "w-full rounded-xl border border-control bg-card px-3 py-2 text-sm outline-none transition placeholder:text-muted/70 focus:border-primary focus:ring-2 focus:ring-primary/25";

/** The one warm colour: saffron, only for what needs someone (open tickets, new reports). Calm things have no colour. */
export const ATTENTION = "text-amber-700";

/** The one accent word of a page's headline (the mock-up's acc(), html:1131): Ruq'ah in Arabic, Amiri italic in
    English, in brand purple (app/globals.css .dk-accent) */
export function Accent({ children }: { children: React.ReactNode }) {
  return <span className="dk-accent">{children}</span>;
}

/** A page's header (the mock-up's head(), html:1132): the Lavender-wash pill with the page's own menu icon and its name,
    then the big headline with one accent word (`headline`, built with Accent; the plain `title` when there is none), an
    optional short line, and the page's buttons at the end. `eyebrow` replaces the pill's words (Overview: the date).
    `icon` is kept for older callers; the pill takes the menu's icon. */
export function PageHead({ title, headline, sub, actions, eyebrow }: { title: string; headline?: React.ReactNode; sub?: string; actions?: React.ReactNode; icon?: IconName; eyebrow?: string }) {
  const t = useT();
  const path = usePathname() ?? "";
  const item = navItemFor(path);
  const pill = eyebrow ?? (item ? t(item.en, item.ar) : title);
  return (
    <>
      <span className="dk-eyebrow">
        {item && <DkIcon name={item.icon} size={15} />}
        {pill}
      </span>
      <div className="dk-phead">
        <div className="min-w-0">
          <h1 className="break-words">{headline ?? title}</h1>
          {sub && <p>{sub}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </>
  );
}

/** A list's top row, the same on every Diwan list: its tabs (the status chips, "Waiting · Approved · Rejected …") at the
    start and its filters (search, lists, dates, sort) at the end, on one line, so in Arabic the row is mirrored (tabs on
    the right, filters on the left). From 1280px wide the row never breaks (the owner's rule): the filters keep their
    size and the tabs, when they don't all fit beside them, scroll sideways in their own strip, the chosen tab kept in
    view. Narrower than that, the filters move under the tabs, still at the end. A page with only one of them keeps it
    on its own side. Tabs come first for the keyboard, then the filters.
    `bottom`: the two sides meet at their bottom edge instead of their middle (underlined tabs sitting on a line). */
export function ListBar({ tabs, filters, className = "mb-4", bottom = false }: { tabs?: React.ReactNode; filters?: React.ReactNode; className?: string; bottom?: boolean }) {
  const strip = useRef<HTMLDivElement>(null);
  const shown = useRef<Element | null>(null);
  /* the chosen tab (a tab or a pressed chip) brought into the strip's view when it changes, by scrolling the strip
     only (scrollIntoView would move the page too); measured on the screen, so it works the same in Arabic */
  useEffect(() => {
    const box = strip.current;
    const on = box?.querySelector('[aria-selected="true"],[aria-pressed="true"]') ?? null;
    /* nothing to do while every tab shows; noted only once it was looked at with the strip too narrow */
    if (!box || !on || on === shown.current || box.scrollWidth <= box.clientWidth) return;
    shown.current = on;
    const b = box.getBoundingClientRect();
    const r = on.getBoundingClientRect();
    if (r.right > b.right) box.scrollBy({ left: r.right - b.right + 8 });
    else if (r.left < b.left) box.scrollBy({ left: r.left - b.left - 8 });
  });
  return (
    <div className={`flex flex-wrap xl:flex-nowrap ${bottom ? "items-end" : "items-center"} gap-x-6 gap-y-3 xl:gap-x-4 ${className}`}>
      {/* from xl: one line of tabs (a group of them inside too: *:flex-nowrap) that scrolls sideways; the padding and
          the same margin taken back leave room for the chips' rings, focus rings and underlines, which a scrolling box
          would otherwise cut off, without moving anything */}
      {tabs && (
        <div ref={strip} className="flex min-w-0 flex-wrap items-center gap-2 xl:-m-1 xl:flex-nowrap xl:overflow-x-auto xl:whitespace-nowrap xl:p-1 xl:[scrollbar-width:thin] xl:*:flex-nowrap">
          {tabs}
        </div>
      )}
      {filters && <div className="ms-auto flex min-w-0 flex-wrap items-center justify-end gap-2 max-sm:w-full xl:shrink-0 xl:flex-nowrap">{filters}</div>}
    </div>
  );
}

/** A filter chip (the mock-up's .chip, html:133-136): a white pill with a thin line, its border turning Lavender under the
    pointer; the chosen one Dark with white words. */
// PARITY: use <PillNav> (the gliding pill, wip/pill-nav.js) around every chip row once build-shared-2026-12-13 has it
export const chip = (on: boolean) =>
  `inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-[5px] text-[12.5px] transition-[background-color,border-color,color] duration-[250ms] [transition-timing-function:var(--dk-ease)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
    on ? "border-dk-ink bg-dk-ink text-white" : "border-dk-line bg-white text-dk-ink-2 hover:border-brand"
  }`;

/** Tabs in a soft pill (the mock-up's .tabs, html:130-132): the chosen one white with a small shadow. Overview's
    period («7 أيام / 30 يوماً / الكل»). */
// PARITY: use <PillNav> (the gliding pill, wip/pill-nav.js) once build-shared-2026-12-13 has it
export function Seg<V extends string>({ value, options, onChange, label }: { value: V; options: { value: V; label: string }[]; onChange: (v: V) => void; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="inline-flex flex-wrap gap-0.5 rounded-full bg-dk-soft p-[3px]">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={`rounded-full px-[13px] py-[5px] text-[12.5px] transition-[background-color,color,box-shadow] duration-[250ms] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
            value === o.value ? "bg-white text-dk-ink shadow-[0_1px_2px_rgb(var(--dark)/.1)]" : "text-dk-muted hover:text-dk-ink"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** One number on a card: a quiet label, the number large. (`icon` and `tone` are kept for older callers and not drawn.) */
export function Stat({ label, value, hint, children }: { label: string; value: React.ReactNode; hint?: string; icon?: IconName; tone?: string; children?: React.ReactNode }) {
  return (
    <div className={card}>
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 text-3xl font-extrabold tabular-nums tracking-tight">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
      {children}
    </div>
  );
}

export type Figure = { label: string; value: React.ReactNode; note?: React.ReactNode; attention?: boolean; extra?: React.ReactNode };

/** A row of figures, like the masthead of a paper: big numbers with a small label, split by hairlines, no boxes. Wraps to
    two columns on a phone. */
export function Figures({ items }: { items: Figure[] }) {
  return (
    <dl className="grid grid-cols-2 gap-y-6 border-y border-fg/10 py-6 sm:grid-cols-3 lg:flex lg:divide-x lg:divide-fg/10 lg:py-7 rtl:lg:divide-x-reverse">
      {items.map((f, i) => (
        <div key={i} className="min-w-0 px-1 sm:px-4 lg:flex-1 lg:px-6 lg:first:ps-0 lg:last:pe-0">
          <dt className="text-[13px] text-muted">{f.label}</dt>
          <dd className={`mt-1 text-[34px] font-extrabold leading-none tabular-nums tracking-tight sm:text-[40px] ${f.attention ? ATTENTION : ""}`}>{f.value}</dd>
          {f.note && <dd className="mt-2 text-xs leading-snug text-muted">{f.note}</dd>}
          {f.extra}
        </div>
      ))}
    </dl>
  );
}

/** Nothing to show yet: an empty arch (Diwan's doorway) and a line, instead of an empty box */
/** A log as a timeline in one card (the mock-up's logs, html:1339, css html:412-413): each line the clock time, a Lavender
    diamond and «<who> · <what>». The mock-up shows only the time, so the day is a small heading each time it changes
    («اليوم», «أمس», then the date); the full date and time is in each time's tooltip. Used by the Staff log, the Merchant
    log and a store's history. */
export function Timeline({ rows, empty, className = "max-w-[820px]", compact = false }: { rows: { id: string; at: string; who?: React.ReactNode; what: React.ReactNode; more?: React.ReactNode }[]; empty?: string; className?: string; compact?: boolean }) {
  const f = useFmt();
  let lastDay = "";
  if (rows.length === 0 && empty)
    return (
      <div className={className}>
        <Empty title={empty} compact={compact} />
      </div>
    );
  return (
    <div className={`${card} py-2 ${className}`}>
      {rows.map((r) => {
        const day = f.day(r.at);
        const head = day !== lastDay;
        lastDay = day;
        return (
          <div key={r.id}>
            {head && <p className="pb-1 pt-3 text-[11px] font-semibold text-dk-muted">{day}</p>}
            <div className="grid grid-cols-[70px_18px_1fr] gap-2.5 border-b border-dk-line py-2.5 text-[13px] last:border-0">
              <span className="text-dk-muted tabular-nums" title={f.dateTime(r.at)}>{f.time(r.at)}</span>
              <i aria-hidden className="mt-[5px] h-2.5 w-2.5 rotate-45 bg-brand" />
              <div className="min-w-0 break-words">
                {r.who && (
                  <>
                    <b className="font-semibold">{r.who}</b>
                    {" · "}
                  </>
                )}
                {r.what}
                {r.more && <div className="mt-0.5 text-[12px] text-dk-muted">{r.more}</div>}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Nothing to show: the app's one empty state (components/dash/EmptyState.tsx, drawn as the merchant's Discounts page):
    the big Silver card with Diwan's two-tone arch (or `icon`), the line, and the page's own action under it.
    `compact`: the same card, smaller, inside a detail page's part or a narrow column. */
export function Empty({ icon, title, sub, action, compact = false }: { icon?: DkIconName; title: string; sub?: string | false; action?: React.ReactNode; compact?: boolean }) {
  return (
    <EmptyState
      icon={icon ?? <ArchOutline />}
      title={title}
      hint={sub || undefined}
      action={action ? <>{action}</> : undefined}
      compact={compact}
    />
  );
}

/* a status is a coloured pill (the mock-up's .pill, html:136-142): Lavender wash for new, pale yellow for waiting, pale
   green for live / done, pale red for bad, pale blue for ideas, grey for drafts and the closed */
const tones = {
  grey: "bg-dk-soft text-dk-muted",
  green: "bg-dk-good-tint text-dk-good",
  red: "bg-dk-bad-tint text-dk-bad",
  amber: "bg-dk-warn-tint text-dk-warn",
  blue: "bg-dk-info-tint text-dk-info",
  primary: "bg-dk-tint text-dk-brand-ink",
};
export type Tone = keyof typeof tones;
export function Badge({ tone = "grey", children }: { tone?: Tone; children: React.ReactNode }) {
  return <span className={`inline-block whitespace-nowrap rounded-full px-[9px] py-0.5 text-[11px] font-semibold leading-[1.55] ${tones[tone]}`}>{children}</span>;
}

/* Diwan's buttons are the mock-up's pills (html:91-98, the shared .dk-btn): the main action black, the second white with
   a thin line, a removal or decline pale red, an approval green. They lift 1px on hover and shrink while pressed. */
type BtnKind = "primary" | "ghost" | "danger" | "good";
const btnClass = (kind: BtnKind, className: string) =>
  dkBtn(kind === "primary" ? "ink" : kind === "danger" ? "bad" : kind === "good" ? "good" : "ghost", "md", className);

export function Btn({ kind = "primary", className = "", ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { kind?: BtnKind }) {
  return <button {...p} className={btnClass(kind, className)} />;
}

/** A Save button that shows the save happening (StatefulButton.tsx: "Saving", then "Saved", "Try again" or "Check connection"), looking
    like Btn. The page drives `state` (useSaveState). */
export function SaveBtn({ kind = "primary", className = "", ...p }: StatefulButtonProps & { kind?: BtnKind }) {
  return <StatefulButton {...p} className={btnClass(kind, className)} />;
}

/** A table that scrolls sideways on its own on small screens, never the page. Airy rows, soft lines between them. */
/** dense: narrower cell padding (use tdDense in its rows), for a table with many columns that must fit its card */
/** fit: no smallest width, for a small table in a narrow column (a few rows on the overview): its cells truncate
    instead, so it never scrolls sideways */
/** empty: the line shown, in the app's one empty state in place of the table (no header row over nothing), when the
    list has no rows; pass it only then (false otherwise). compactEmpty: the small form, for a table inside a detail page. */
export function DataTable({ head, children, empty, dense = false, fit = false, compactEmpty = false }: { head: React.ReactNode[]; children: React.ReactNode; empty?: string | false; dense?: boolean; fit?: boolean; compactEmpty?: boolean }) {
  if (empty) return <Empty title={empty} compact={compactEmpty} />;
  return (
    <div className={`${card} overflow-x-auto p-0`}>
      <table className={`w-full text-sm ${fit ? "" : "min-w-[640px]"}`}>
        <thead>
          <tr className="border-b border-dk-line text-start text-[12px] text-dk-muted">
            {head.map((h, i) => (
              <th key={i} className={`${dense ? "whitespace-nowrap px-3" : "px-5"} py-3.5 text-start font-medium`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-dk-line [&>tr]:transition-colors [&>tr:hover]:bg-dk-soft">{children}</tbody>
      </table>
    </div>
  );
}

export const td = "px-5 py-4 align-top";
export const tdDense = "px-3 py-3.5 align-top";

/** What a detail page shows when its thing isn't there (a wrong or old link): what is missing, in words, and the way back
    to its list */
export type Missing = { title: string; back: { href: string; label: string } };

/* the answers that mean "there is no such thing": the routes' own words for it and a 404 without words; on a detail page
   also an address its route can't read (an id that is not a number) */
const NOT_FOUND = new Set(["none", "not-found", "gone", "error 404"]);
const BAD_ADDRESS = new Set(["invalid", "bad"]);

/** A load that did not work, in words in the page's language (never the server's code): a missing thing with the way
    back to its list (`missing`, on detail pages), or what went wrong with "Try again". */
export function LoadProblem({ error, reload, missing }: { error: string; reload?: () => void; missing?: Missing }) {
  const t = useT();
  if (error === "not-allowed") return <p className={`${card} text-sm text-muted`}>{t("You can't open this page.", "لا يمكنك فتح هذه الصفحة.")}</p>;
  if (NOT_FOUND.has(error) || (missing && BAD_ADDRESS.has(error)))
    return (
      <Empty
          title={missing?.title ?? t("This wasn't found. It may have been deleted.", "لم يُعثر على هذا. ربما حُذف.")}
          sub={missing && t("Check the link, or find it again from the list.", "تحقّق من الرابط، أو ابحث عنه مجددًا في القائمة.")}
          action={missing && (
            <Link href={missing.back.href} className={dkBtn("ghost")}>
              {missing.back.label}
            </Link>
          )}
      />
    );
  const words =
    error === "offline"
      ? t("Bastah couldn't be reached. Check your connection and try again.", "تعذّر الوصول إلى بسطة. تحقّق من اتصالك وحاول مجددًا.")
      : error === "slow-down"
        ? t("Too many requests in a short time. Wait a minute and try again.", "طلبات كثيرة في وقت قصير. انتظر دقيقة وحاول مجددًا.")
        : error === "forbidden"
          ? t("This page is out of date or was opened from another address. Reload it from Bastah's own address.", "هذه الصفحة قديمة أو فُتحت من عنوان آخر. أعد تحميلها من عنوان بسطة نفسها.")
          : t("This couldn't be loaded. Try again in a moment.", "تعذّر تحميل هذا. حاول مجددًا بعد قليل.");
  return (
    <p role="alert" className={`${card} text-sm text-red-600`}>
      {words}{" "}
      {reload && (
        <button type="button" className="font-semibold underline" onClick={reload}>
          {t("Try again", "حاول مجددًا")}
        </button>
      )}
    </p>
  );
}

/** Loading / error / content, the same way on every page. `skeleton`: the page's own shape while it loads (built from the
    pieces below: SkelTable, SkelCards, SkelList, SkelForm, SkelFigures...), so nothing jumps when the data arrives;
    without one, a plain block (never number boxes a page doesn't have). A load that did not work shows in words
    (LoadProblem); a detail page passes `missing` for its "doesn't exist" state. */
export function Loaded<T>({ s, children, skeleton, missing }: { s: ApiState<T>; children: (d: T) => React.ReactNode; skeleton?: React.ReactNode; missing?: Missing }) {
  /* while "Try again" asks again, the skeleton, so the click shows it did something */
  if (s.error && !s.loading) return <LoadProblem error={s.error} reload={s.reload} missing={missing} />;
  if (!s.data || s.error) return <Busy>{skeleton ?? <SkelBlock />}</Busy>;
  return <>{children(s.data)}</>;
}

/* ---------------- skeletons: a loading page shaped like itself ----------------
   Grey bars (bg-fg/10) where the words and numbers will be, pulsing gently (not at all with reduced motion). Loaded
   shows a page's own skeleton while its data loads, and each Diwan route's loading.tsx shows the same one (SkelPage,
   in place of the page's heading) while the route itself loads, so the page keeps one shape from the first frame. */

/** One grey bar */
export function Bone({ className = "", style }: { className?: string; style?: React.CSSProperties }) {
  return <span aria-hidden style={style} className={`block rounded-full bg-fg/10 ${className}`} />;
}

/** Marks a skeleton as loading for screen readers, and makes it pulse */
export function Busy({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  const t = useT();
  return (
    <div role="status" aria-label={t("Loading…", "جارٍ التحميل…")} className={`animate-pulse motion-reduce:animate-none ${className}`}>
      {children}
    </div>
  );
}

/** The place of one line of words: exactly as tall as the line the words will make (the same size and line height,
    `text`; `accent`: the line holds an Accent word, whose own font makes it taller), with a grey bar (`bar`) in it */
export function SkelLine({ text, bar, accent = false, className = "" }: { text: string; bar: string; accent?: boolean; className?: string }) {
  return (
    <div aria-hidden className={`relative ${text} ${className}`}>
      {accent && <span className="dk-accent invisible">{"\u200b"}</span>}
      {/* an invisible letter of the page's language: Arabic letters come from a font with a taller line than the Latin
          one, so the line is as tall as the Arabic words will make it */}
      <span className="invisible">
        {"\u200b"}
        <span className="ltr:hidden">{"\u0627"}</span>
      </span>
      <Bone className={`absolute start-0 top-1/2 -translate-y-1/2 ${bar}`} />
    </div>
  );
}

/** A button's place in a page's heading: the size of a .dk-btn (40px, round), `w` its width */
export const SkelBtn = ({ w = "w-28" }: { w?: string }) => <Bone className={`h-10 ${w}`} />;

/** The place of a page's heading (PageHead), the same size as the real one in both languages: its pill, its title (with
    its Accent word, `accent`), the line under it (`sub`), and the heading's buttons at the end (`actions`: true for one
    button, or the buttons' own skeleton) */
export function SkelHead({ actions = false, sub = true, accent = true }: { actions?: boolean | React.ReactNode; sub?: boolean; accent?: boolean }) {
  return (
    <>
      <Bone className="h-[29px] w-28" />
      <div className="dk-phead">
        <div className="min-w-0 flex-1">
          <SkelLine text="font-display text-[32px] font-bold leading-[1.2] rtl:leading-[1.35]" bar="h-8 w-72 max-w-full" accent={accent} />
          {sub && <SkelLine text="mt-1.5 text-[14px] leading-[1.55]" bar="h-3.5 w-80 max-w-full" />}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions === true ? <SkelBtn /> : actions}</div>}
      </div>
    </>
  );
}

/** A list's top row while it loads, as FilterBar / ListBar lay it out: its tabs at the start (`tabs`: each one's width;
    `chips`: the small 31px chips, else the 32px tabs), and at the end the search box (`search`: its width) and the
    "Filters" button (`filters`), or other things of the page's own (`end`). `className` is the row's own margin. */
export function SkelBar({ tabs, chips = true, search, filters = true, end, className = "mb-5" }: { tabs?: number[]; chips?: boolean; search?: string; filters?: boolean; end?: React.ReactNode; className?: string }) {
  return (
    <ListBar
      className={className}
      tabs={tabs?.length ? <div className="flex flex-wrap gap-2">{tabs.map((w, i) => <Bone key={i} className={chips ? "h-[31px]" : "h-8"} style={{ width: w }} />)}</div> : undefined}
      filters={
        search || filters || end ? (
          <>
            {search && <Bone className={`h-10 !rounded-xl ${search}`} />}
            {filters && <Bone className="h-10 w-[120px] !rounded-xl" />}
            {end}
          </>
        ) : undefined
      }
    />
  );
}

/** A whole page while its route loads (a route's loading.tsx): the heading's place (SkelHead: `actions`, `sub`, `accent`),
    then what the page draws above its data (`bar`: its tabs and filters, SkelBar, or its own lines), then the page's own
    skeleton, the same one its Loaded shows */
export function SkelPage({ children, bar, actions = false, sub = true, accent = true, head = true }: { children?: React.ReactNode; bar?: React.ReactNode; actions?: boolean | React.ReactNode; sub?: boolean; accent?: boolean; head?: boolean }) {
  return (
    <Busy>
      {head && <SkelHead actions={actions} sub={sub} accent={accent} />}
      {bar}
      {children ?? <SkelBlock />}
    </Busy>
  );
}

/** A conversation (a bug report or an idea, TicketChat's own page): the way back, the number's pill beside the title and
    its labels, then the conversation's box (the messages on the soft ground, the reply bar at its foot) beside the side
    cards (the store, the status lists) */
export function SkelChat() {
  return (
    <>
      <SkelLine text="text-sm" bar="h-3.5 w-28" />
      <div className="mb-5 mt-2 flex flex-wrap items-start gap-3">
        <Bone className="mt-0.5 h-10 w-40 !rounded-xl" />
        <div className="min-w-0 flex-1">
          <SkelLine text="text-2xl font-bold" bar="h-6 w-96 max-w-full" />
          <div className="mt-2 flex gap-2">
            {[40, 110, 56, 80].map((w) => (
              <Bone key={w} className="h-[21px]" style={{ width: w }} />
            ))}
          </div>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <div className={`${card} flex h-[calc(100dvh-14rem)] min-h-[32rem] flex-col overflow-hidden !p-0`}>
          <SkelThread />
          <SkelReplyBar />
        </div>
        <aside className="space-y-4">
          <div className={`${card} space-y-3`}>
            <Bone className="h-3 w-14" />
            <Bone className="h-5 w-40" />
            <Bone className="h-3 w-48" />
            <Bone className="h-3 w-32" />
            <Bone className="!mt-4 h-9 w-28 !rounded-full" />
          </div>
          <div className={`${card} space-y-5`}>
            {[0, 1, 2].map((i) => (
              <div key={i} className="space-y-2">
                <Bone className="h-3 w-20" />
                <div aria-hidden className="h-10 w-full rounded-xl bg-fg/10" />
              </div>
            ))}
          </div>
        </aside>
      </div>
    </>
  );
}

/** A conversation's messages while they load: the soft ground with a few messages from both sides (TicketChat's thread) */
export function SkelThread({ className = "flex-1" }: { className?: string }) {
  return (
    <div aria-hidden className={`flex min-h-0 flex-col gap-4 overflow-hidden bg-dk-soft px-4 py-5 sm:px-5 ${className}`}>
      <Bone className="mx-auto my-2 h-3 w-24" />
      {[0, 1, 2].map((i) => (
        <div key={i} className={`flex ${i % 2 ? "justify-end" : ""}`}>
          <div className={`h-16 rounded-2xl bg-fg/10 ${i % 2 ? "w-2/5" : "w-3/5"}`} />
        </div>
      ))}
    </div>
  );
}

/** The reply bar at a conversation's foot (TicketChat's Composer, one line): its three small buttons (note, ready
    answers, picture), the writing box and Send */
export function SkelReplyBar() {
  return (
    <div aria-hidden className="flex shrink-0 items-end gap-2 border-t border-dk-line bg-white p-3">
      {[0, 1, 2].map((i) => (
        <Bone key={i} className="h-9 w-9 shrink-0" />
      ))}
      <div className="h-[38px] min-w-0 flex-1 rounded-full bg-fg/[0.07]" />
      <Bone className="h-[38px] w-[72px] shrink-0" />
    </div>
  );
}

/** A plain block of lines, for a page with no better shape */
export function SkelBlock({ lines = 5 }: { lines?: number }) {
  return (
    <div className={`${card} space-y-3`}>
      <Bone className="h-4 w-1/3" />
      {Array.from({ length: lines }, (_, i) => (
        <Bone key={i} className={`h-3 ${i % 3 === 2 ? "w-2/3" : "w-full"}`} />
      ))}
    </div>
  );
}

/** The row of big figures (Figures) */
export function SkelFigures({ n = 4 }: { n?: number }) {
  return (
    <div className="grid grid-cols-2 gap-y-6 border-y border-fg/10 py-6 sm:grid-cols-3 lg:flex lg:divide-x lg:divide-fg/10 lg:py-7 rtl:lg:divide-x-reverse">
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="min-w-0 px-1 sm:px-4 lg:flex-1 lg:px-6 lg:first:ps-0 lg:last:pe-0">
          <Bone className="h-3 w-20" />
          <Bone className="mt-2 h-9 w-16" />
          <Bone className="mt-3 h-2.5 w-28" />
        </div>
      ))}
    </div>
  );
}

/** Number boxes (Stat cards), only for a page that has them */
export function SkelStats({ n = 4, className = "grid gap-4 sm:grid-cols-2 xl:grid-cols-4" }: { n?: number; className?: string }) {
  return (
    <div className={className}>
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className={card}>
          <Bone className="h-3 w-1/2" />
          <Bone className="mt-3 h-8 w-1/3" />
          <Bone className="mt-3 h-2.5 w-2/3" />
        </div>
      ))}
    </div>
  );
}

/** A DataTable with its columns: the heading's labels when given (they don't change while it loads), and `rows` rows */
export function SkelTable({ cols, rows = 8, dense = false }: { cols: number | React.ReactNode[]; rows?: number; dense?: boolean }) {
  const head = typeof cols === "number" ? null : cols;
  const n = typeof cols === "number" ? cols : cols.length;
  const cell = dense ? "px-3 py-3.5" : "px-5 py-4";
  return (
    <div className={`${card} overflow-x-auto p-0`}>
      <table className="w-full min-w-[640px] text-sm">
        <thead>
          <tr className="border-b border-dk-line text-start text-[12px] text-dk-muted">
            {Array.from({ length: n }, (_, i) => (
              <th key={i} className={`${dense ? "whitespace-nowrap px-3" : "px-5"} py-3.5 text-start font-medium`}>
                {head ? head[i] : <Bone className="h-3 w-16" />}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-fg/[0.06]">
          {Array.from({ length: rows }, (_, r) => (
            <tr key={r}>
              {Array.from({ length: n }, (_, c) => (
                <td key={c} className={`${cell} align-top`}>
                  <Bone className={`h-3.5 ${c === 0 ? "w-28" : (r + c) % 3 === 0 ? "w-12" : "w-20"}`} />
                  {c === 0 && <Bone className="mt-2 h-2.5 w-20" />}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Cards in a grid (themes, feedback, the ways to pay...): a title line and `lines` lines each; `picture`: a preview
    picture on top (theme cards) */
export function SkelCards({ n = 6, lines = 3, className = "grid gap-4 md:grid-cols-2 xl:grid-cols-3", picture = false }: { n?: number; lines?: number; className?: string; picture?: boolean }) {
  return (
    <div className={className}>
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className={`${card} space-y-3`}>
          {picture && <div aria-hidden className="aspect-[4/3] w-full rounded-lg bg-fg/10" />}
          <div className="flex items-center gap-2">
            <Bone className="h-3 w-16" />
            <Bone className="ms-auto h-3 w-12" />
          </div>
          <Bone className="h-4 w-2/3" />
          {Array.from({ length: lines }, (_, l) => (
            <Bone key={l} className={`h-3 ${l === lines - 1 ? "w-1/2" : "w-full"}`} />
          ))}
        </div>
      ))}
    </div>
  );
}

/** Cards one under the other (announcements, documents, reports...): a title, lines, and room for its buttons (`side`) */
export function SkelList({ n = 4, lines = 2, side = false }: { n?: number; lines?: number; side?: boolean }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className={`${card} flex flex-wrap items-start gap-3`}>
          <div className="min-w-0 flex-1 space-y-3">
            <Bone className="h-3 w-24" />
            <Bone className="h-4 w-1/2" />
            {Array.from({ length: lines }, (_, l) => (
              <Bone key={l} className={`h-3 ${l === lines - 1 ? "w-2/3" : "w-full"}`} />
            ))}
          </div>
          {side && <Bone className="h-9 w-24 !rounded-lg" />}
        </div>
      ))}
    </div>
  );
}

/** A settings form: cards with a title and labelled fields */
export function SkelForm({ cards = 2, fields = 3, className = "grid items-start gap-6 xl:grid-cols-2" }: { cards?: number; fields?: number; className?: string }) {
  return (
    <div className={className}>
      {Array.from({ length: cards }, (_, i) => (
        <div key={i} className={`${card} space-y-4 p-6`}>
          <Bone className="h-4 w-40" />
          <Bone className="h-3 w-2/3" />
          {Array.from({ length: fields }, (_, f) => (
            <div key={f} className="space-y-2">
              <Bone className="h-3 w-24" />
              <div aria-hidden className="h-10 w-full rounded-xl bg-fg/10" />
            </div>
          ))}
          <Bone className="h-10 w-28 !rounded-lg" />
        </div>
      ))}
    </div>
  );
}

/* ---------------- long lists: "Load more" instead of pages ---------------- */

export type MoreState<T> = ApiState<T> & { more: () => void; hasMore: boolean; moreLoading: boolean; moreFailed: boolean };

/** A list that grows: the first batch from `url`, then each "Load more" asks for the next one (nextOf gives its query,
    `page=2` or `before=123`, or null when there is no more) and adds its rows below the ones shown, so the page stays
    where it is. New filters or a reload start again from the first batch. data.rows is every row loaded so far; the
    rest of data comes from the newest batch. */
/* a row's identity in a list (its id or number, and its kind where two kinds share numbers: Payments) */
const rowKey = (r: unknown): string | null => {
  const o = r as Record<string, unknown> | null;
  const id = o && typeof o === "object" ? o.id ?? o.number : undefined;
  return typeof id === "string" || typeof id === "number" ? `${String(o?.kind ?? "")}|${id}` : null;
};

export function useMore<T extends { rows: unknown[] }>(url: string | null, nextOf: (d: T, loaded: number) => string | null): MoreState<T> {
  const first = useApi<T>(url);
  /* the batches after the first, kept only while the first batch they follow is the one shown */
  const [extra, setExtra] = useState<{ base: T | null; rows: T["rows"]; last: T | null; loaded: number }>({ base: null, rows: [], last: null, loaded: 1 });
  const [moreLoading, setMoreLoading] = useState(false);
  const [moreFailed, setMoreFailed] = useState(false);
  const fresh = !!first.data && extra.base === first.data;
  const last = fresh && extra.last ? extra.last : first.data;
  const loaded = fresh ? extra.loaded : 1;
  const data = useMemo(
    () => (first.data && last ? ({ ...last, rows: [...first.data.rows, ...(fresh ? extra.rows : [])] } as T) : null),
    [first.data, last, fresh, extra.rows],
  );
  const next = last ? nextOf(last, loaded) : null;
  const more = () => {
    const base = first.data;
    if (!url || !base || !next || moreLoading) return;
    setMoreLoading(true);
    setMoreFailed(false);
    fetch(`${url}${url.includes("?") ? "&" : "?"}${next}`, { credentials: "same-origin", cache: "no-store", signal: timeoutSignal(20_000) })
      .then(async (r) => {
        if (r.status === 401) {
          toSignIn();
          return;
        }
        const j = (await r.json().catch(() => null)) as T | null;
        if (!r.ok || !j?.rows) return setMoreFailed(true);
        setExtra((e) => {
          const prev = e.base === base ? e : { base, rows: [] as T["rows"], last: null, loaded: 1 };
          /* a list sorted by something that moves (the last update) can give again a row already shown when rows
             moved up since the first batch: it is shown once */
          const shown = new Set([...base.rows, ...prev.rows].map(rowKey).filter((k): k is string => k !== null));
          const added = j.rows.filter((r) => {
            const k = rowKey(r);
            return k === null || !shown.has(k);
          });
          return { base, rows: [...prev.rows, ...added] as T["rows"], last: j, loaded: prev.loaded + 1 };
        });
      })
      .catch(() => setMoreFailed(true))
      .finally(() => setMoreLoading(false));
  };
  return { ...first, data, more, hasMore: !!next, moreLoading, moreFailed };
}

/** The button under a growing list, and how many are shown of how many */
export function LoadMore({ s, total }: { s: MoreState<{ rows: unknown[] }>; total?: number }) {
  const t = useT();
  const f = useFmt();
  const shown = s.data?.rows.length ?? 0;
  if (!shown) return null;
  return (
    <div className="mt-5 flex flex-col items-center gap-2 text-sm">
      {total != null && <p className="text-xs text-muted">{t(`Showing ${f.num(shown)} of ${f.num(total)}`, `يظهر ${f.num(shown)} من ${f.num(total)}`)}</p>}
      {s.hasMore && (
        <Btn kind="ghost" onClick={s.more} disabled={s.moreLoading}>
          {s.moreLoading ? t("Loading…", "جارٍ التحميل…") : t("Load more", "عرض المزيد")}
        </Btn>
      )}
      {s.moreFailed && <p role="alert" className="text-xs text-red-600">{t("Couldn't load more. Try again.", "تعذّر تحميل المزيد. حاول مجددًا.")}</p>}
    </div>
  );
}

/** Downloads rows as a CSV file (Excel-friendly: UTF-8 with BOM so Arabic shows correctly) */
export function downloadCsv(name: string, rows: (string | number | null | undefined)[][]) {
  const esc = (v: string | number | null | undefined) => {
    let s = v == null ? "" : String(v);
    /* a cell starting with = + - @ would run as a formula in Excel */
    if (/^[=+\-@]/.test(s)) s = `'${s}`;
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const blob = new Blob(["﻿" + rows.map((r) => r.map(esc).join(",")).join("\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/* ---------------- right after a save: the saved row in the list at once ---------------- */

export type SavedNoteState = { id: string; text: string; step: 0 | 1 | 2; n: number };

/** For a list a form saves into (announcements, pop-ups, pages). After the server confirms a save, `show` puts the saved
    row in the list at once (the row the server answered with, or one built from what was sent), until the list's next
    load (started with the save) brings the server's copy in its place: same key, so nothing flickers or jumps. The row is
    lit for a moment (`ring`, on an element with id `row-<id>`), brought into view if the closed form left it off screen,
    and a line above the list (SavedNote) says what happened. `data` is the list's useApi data. */
export function useJustSaved<D, R extends { id: string }>(data: D | null) {
  const [fresh, setFresh] = useState<{ base: D | null; row: R; names?: Record<string, { name: string; slug?: string | null }> } | null>(null);
  const [note, setNote] = useState<SavedNoteState | null>(null);
  const n = note?.n;
  const id = note?.id;
  useEffect(() => {
    if (n === undefined || id === undefined) return;
    const frame = requestAnimationFrame(() => {
      const el = document.getElementById(`row-${id}`);
      const box = el?.getBoundingClientRect();
      if (el && box && (box.top < 72 || box.bottom > window.innerHeight))
        el.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    });
    /* lit, then the light fades (its transition), then the line fades and goes */
    const at = (ms: number, step: SavedNoteState["step"] | null) =>
      setTimeout(() => setNote((x) => (!x || x.n !== n ? x : step === null ? null : { ...x, step })), ms);
    const timers = [at(1600, 1), at(4000, 2), at(4600, null)];
    return () => {
      cancelAnimationFrame(frame);
      timers.forEach(clearTimeout);
    };
  }, [n, id]);
  const now = fresh && fresh.base === data ? fresh : null;
  return {
    /** the saved row, the confirmation's words, and the names of shops chosen in it that the list may not know yet */
    show: (row: R, text: string, names?: Record<string, { name: string; slug?: string | null }>) => {
      setFresh({ base: data, row, names });
      setNote((x) => ({ id: row.id, text, step: 0, n: (x?.n ?? 0) + 1 }));
    },
    /** the list with the saved row in it (in place on an edit, else first, then in `order` when given) */
    rows: (rows: R[], order?: (a: R, b: R) => number) => {
      const r = now?.row;
      if (!r) return rows;
      const out = rows.some((x) => x.id === r.id) ? rows.map((x) => (x.id === r.id ? r : x)) : [r, ...rows];
      return order ? out.sort(order) : out;
    },
    /** the list's shop names with the saved row's */
    names: <N extends Record<string, { name: string; slug?: string | null }>>(base: N): N => (now?.names ? { ...base, ...now.names } : base),
    /** the classes of a row: a soft ring while it is lit, fading in and out (no fade with reduced motion) */
    ring: (rowId: string) => `transition-shadow duration-700 motion-reduce:transition-none ${note?.id === rowId && note.step === 0 ? "!ring-2 !ring-primary/45" : ""}`,
    note,
  };
}

/** The line above the list after a save, inside an element with `relative` around the list. It takes no room (it sits in
    the space above the list), so nothing moves when it comes and goes. */
export function SavedNote({ note }: { note: SavedNoteState | null }) {
  return (
    <p
      role="status"
      className={`pointer-events-none absolute bottom-full start-0 mb-2 flex items-center gap-1.5 whitespace-nowrap text-sm font-semibold text-success transition-opacity duration-500 motion-reduce:transition-none ${note && note.step < 2 ? "opacity-100" : "opacity-0"}`}
    >
      {note && (
        <>
          <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
          {note.text}
        </>
      )}
    </p>
  );
}

type SavedAudience = { all: true } | { newStores: true } | { accounts: (number | string)[] };

/** How many stores a row built in the page after a save reaches, until the server counts it: as before when its audience
    did not change, the stores chosen, every store (as any row for everyone says), none yet for new stores from a time
    still to come; null when only the server can tell. `since` is when it goes out (a start, or a page's first publish). */
export function reachOf(
  a: SavedAudience, since: string | null, rows: { audience: SavedAudience; reach: number | null }[],
  prev?: { audience: SavedAudience; reach: number | null }, prevSince?: string | null,
): number | null {
  const key = (x: SavedAudience | undefined) =>
    !x || typeof x !== "object" ? "" : "accounts" in x && Array.isArray(x.accounts) ? `a:${x.accounts.map(String).sort().join(",")}` : "newStores" in x ? "new" : "all" in x ? "all" : "";
  const time = (v: string | null | undefined) => (v ? new Date(v).getTime() : null);
  if (prev && key(prev.audience) === key(a) && (key(a) !== "new" || time(since) === time(prevSince))) return prev.reach;
  if ("accounts" in a) return new Set(a.accounts.map(String)).size;
  if ("all" in a) return rows.find((r) => key(r.audience) === "all")?.reach ?? null;
  return !since || new Date(since).getTime() >= Date.now() - 60_000 ? 0 : null;
}
