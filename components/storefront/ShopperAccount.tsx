"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type ComponentType, type CSSProperties, type ReactNode } from "react";
import { sendChange, type SendOptions } from "../sendChange";
import { sessionOver } from "../signedOut";
import { forgetWords, wordsOwner } from "./keptWords";
import { forgetCheckouts } from "./checkoutAttempt";

/* A shopper's account on Bastah stores (owner, 16 Dec 2026; the server side: server/shoppers.ts, app/api/shopper/*).
   One account across every Bastah store, by his mobile: made by his first order, signed in with his mobile and a 6-digit
   code sent to it. Drawn inside the store he is on, in that store's colours, fonts, corners and direction (its --sf-*
   variables: StorefrontTheme), so it fits every ready-made and designer-made theme.

   - AccountButton: the account icon of the store's header. Signed out it opens the sign-in; signed in, a small white
     drop-down card right under it: «الطلبات», «طلبات بانتظار الدفع», «حسابي», «الإعدادات», «تسجيل الخروج» (arrows move,
     Esc closes and gives the focus back to the icon, a click outside closes).
   - AccountView: the account's pages in place of the store's content (address ?account=<tab>, StorefrontTheme): the
     sign-in, his orders in every Bastah store, the ones waiting for his payment (with how to pay), «حسابي» and
     «الإعدادات». Everything comes from the server for the signed-in session only; nothing of it is kept in the browser.
     In a file of their own (ShopperPages.tsx), loaded when they are opened. */

export type Lang = "ar" | "en";
/* "returns": the return page (ReturnRequest.tsx), open without signing in too */
export type AccountTab = "signin" | "orders" | "pending" | "profile" | "settings" | "returns";
const ACCOUNT_TABS: AccountTab[] = ["signin", "orders", "pending", "profile", "settings", "returns"];
/** The tab an address names (?account=<tab>), or null */
export const accountTabOf = (v: string | null | undefined): AccountTab | null => (ACCOUNT_TABS.includes(v as AccountTab) ? (v as AccountTab) : null);

/* ---------------- words (Arabic and English in step) ---------------- */

/* (the account's pages add their own: ShopperPages.tsx) */
export const ACCOUNT_WORDS = {
  ar: {
    signIn: "تسجيل الدخول",
    orders: "الطلبات",
    pending: "طلبات بانتظار الدفع",
    account: "حسابي",
    settings: "الإعدادات",
    signOut: "تسجيل الخروج",
    signingOut: "جارٍ تسجيل الخروج…",
    signOutFailed: "تعذّر تسجيل الخروج. تحقق من اتصالك وحاول مرة أخرى.",
    menu: "قائمة الحساب",
    loading: "جارٍ التحميل…",
    hello: "أهلًا {name}",
    net: "تعذّر الاتصال. تأكد من اتصالك وحاول مرة أخرى.",
    retry: "حاول مرة أخرى",
  },
  en: {
    signIn: "Sign in",
    orders: "Orders",
    pending: "Awaiting payment",
    account: "My account",
    settings: "Settings",
    signOut: "Sign out",
    signingOut: "Signing out…",
    signOutFailed: "Couldn't sign out. Check your connection and try again.",
    menu: "Account menu",
    loading: "Loading…",
    hello: "Hello {name}",
    net: "Couldn't connect. Check your connection and try again.",
    retry: "Try again",
  },
};

/* ---------------- who is signed in (one answer for the whole page) ---------------- */

/* `account`: the signed-in account's tag (server/shoppers.ts shopperTag). `switched`: another account took the place of the
   one this page was showing (signed in from another tab), said once above the account's pages. `turn` goes up whenever the
   account signed in is not the one before it, so nothing opened for one person stays for the next. `ends` goes up when his
   session is over without his signing out here (from another tab, or it ran out). */
export type Me = { status: "unknown" | "out" | "in"; name: string; account: string; switched: boolean; turn: number; last: string; ends: number };
export const NOBODY: Me = { status: "unknown", name: "", account: "", switched: false, turn: 0, last: "", ends: 0 };
/** Who is signed in after the server's answer (`here`: he signed out, or deleted his account, on this page) */
export function meAfter(was: Me, j: { signedIn?: boolean; name?: unknown; account?: unknown } | null, here = false): Me {
  if (!j?.signedIn) return { ...was, status: "out", name: "", account: "", switched: false, ends: was.ends + (was.status === "in" && !here ? 1 : 0) };
  const account = typeof j.account === "string" ? j.account : "";
  const other = was.last !== "" && was.last !== account;
  return { status: "in", name: typeof j.name === "string" ? j.name : "", account, switched: was.status === "in" && (other || was.switched), turn: was.turn + (other ? 1 : 0), last: account, ends: was.ends };
}
let me: Me = NOBODY;
export const meNow = () => me;
const SERVER_ME: Me = NOBODY;
const listeners = new Set<() => void>();
export const setMe = (v: Me) => {
  me = v;
  listeners.forEach((f) => f());
};
/* he signed out or deleted his account here: an answer asked for before that is an old one */
let outs = 0;
export const setOut = () => {
  outs++;
  setMe(meAfter(me, null, true));
  forgetWords();
};
let asking: Promise<void> | null = null;
/** Asks the server again whether this browser is signed in (after signing in or out, or a page that found it signed out) */
/** `ended`: the server just answered 401 (his session is gone), so a busy answer here still leaves him signed out */
export function refreshShopper(ended = false): Promise<void> {
  const at = outs;
  asking ??= fetch("/api/shopper/me", { cache: "no-store", credentials: "same-origin", headers: { accept: "application/json" } })
    /* a busy or failing answer (429, 500) is no answer: the state stays as it was, as when offline */
    .then((r) => (r.ok ? (r.json() as Promise<{ signedIn?: boolean; name?: unknown; account?: unknown }>) : Promise.reject(new Error(String(r.status)))))
    .then((j) => {
      if (at !== outs) return;
      setMe(meAfter(me, j));
      /* the words kept in this tab are only for who wrote them (keptWords.ts) */
      if (me.status === "out" || me.account) wordsOwner(me.account);
    })
    .catch(() => {
      if (ended || me.status === "unknown") setMe(meAfter(me, null));
      if (ended) wordsOwner("");
    })
    .finally(() => {
      asking = null;
    });
  return asking;
}
export function useShopper(enabled: boolean): Me {
  const v = useSyncExternalStore(
    (f) => (listeners.add(f), () => void listeners.delete(f)),
    () => me,
    () => SERVER_ME,
  );
  useEffect(() => {
    if (!enabled) return;
    if (me.status === "unknown") void refreshShopper();
    /* back on this tab: another shopper may have signed in from another one meanwhile */
    const back = () => {
      if (document.visibilityState === "visible" && me.status === "in") void refreshShopper();
    };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [enabled]);
  return v;
}
/* What the server just gave is another account's than this page shows: who is signed in is asked again, and the pages then
   open again for that person. False: it is this page's account. */
export async function notThisAccount(account: unknown): Promise<boolean> {
  if ((typeof account === "string" ? account : "") === me.account) return false;
  await refreshShopper();
  return true;
}

/* `status` 0: no answer came */
export async function post(url: string, body: unknown, o?: SendOptions): Promise<{ status: number; json: Record<string, unknown> | null }> {
  const r = await sendChange(url, "POST", body, o);
  return { status: r.status, json: r.data as Record<string, unknown> | null };
}
/** Signs out, and answers whether he is: only the server ends his session (its cookie can't be read or removed here).
    Once he is, what he typed at checkout goes from this browser too.
    An answer lost on the way, or refused: the server is asked whether he is still signed in. */
export async function signOutNow(): Promise<boolean> {
  const r = await post("/api/shopper/logout", {}, /* each sign-out is one of its own */ { fresh: true });
  if (sessionOver(r)) setOut();
  else await refreshShopper();
  const out = me.status === "out";
  if (out) forgetCheckouts();
  return out;
}
/* «تسجيل الخروج» where it is pressed: `done` runs only once he is signed out (and what he pressed is still there) */
export function useSignOut(done: () => void) {
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");
  const here = useRef(false);
  useEffect(() => {
    here.current = true;
    return () => void (here.current = false);
  }, []);
  const run = async (): Promise<boolean> => {
    if (state === "busy") return false;
    setState("busy");
    const out = await signOutNow();
    if (!here.current) return out;
    setState(out ? "idle" : "failed");
    if (out) done();
    return out;
  };
  const forget = useCallback(() => setState((s) => (s === "failed" ? "idle" : s)), []);
  return { state, run, forget };
}

/* ---------------- icons (thin outlines in the words' colour) ---------------- */

export const svg = { fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, viewBox: "0 0 24 24", "aria-hidden": true };
export const I = {
  orders: <svg {...svg} className="h-[18px] w-[18px]"><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z" /><path d="m4 7.5 8 4.5 8-4.5M12 12v9" /></svg>,
  pending: <svg {...svg} className="h-[18px] w-[18px]"><path d="M3 4h2l2.2 10.2a1.5 1.5 0 0 0 1.5 1.2h8.6a1.5 1.5 0 0 0 1.4-1.1L20 8H6.2" /><circle cx="9.5" cy="19.5" r="1.2" /><circle cx="17" cy="19.5" r="1.2" /></svg>,
  account: <svg {...svg} className="h-[18px] w-[18px]"><circle cx="12" cy="12" r="9" /><circle cx="12" cy="10" r="3" /><path d="M6.2 18.4a6.5 6.5 0 0 1 11.6 0" /></svg>,
  settings: <svg {...svg} className="h-[18px] w-[18px]"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" /></svg>,
  signOut: <svg {...svg} className="h-[18px] w-[18px] rtl:-scale-x-100"><path d="M14 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3" /><path d="M10 8 6 12l4 4M6 12h10" /></svg>,
  user: <svg {...svg} className="h-5 w-5"><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>,
};

export const MENU: { tab: Exclude<AccountTab, "signin" | "returns">; icon: ReactNode }[] = [
  { tab: "orders", icon: I.orders },
  { tab: "pending", icon: I.pending },
  { tab: "profile", icon: I.account },
  { tab: "settings", icon: I.settings },
];
export const tabWord = (t: Exclude<AccountTab, "signin" | "returns">, w: (typeof ACCOUNT_WORDS)["ar"]) => (t === "orders" ? w.orders : t === "pending" ? w.pending : t === "profile" ? w.account : w.settings);
/* the soft tint of a hovered or chosen row: the store's own colour, faint on white */
export const TINT = "color-mix(in srgb, var(--sf-primary) 10%, white)";
export const RED = "#c0262d"; /* sign-out and delete: the error red (not a store colour), readable on white */

/* "Hello {name}" with the name isolated (<bdi>), so an Arabic name in an English store (or the other way) keeps the line's
   own direction and alignment. In a flex line: a long name is cut at its own end, never at its first letters */
export const hello = (line: string, name: string) => {
  const [a, b = ""] = line.split("{name}");
  return (
    <>
      {a}
      <bdi className="cut-end">{name}</bdi>
      {b}
    </>
  );
};
/** While the account's pages are on their way */
export const AccountLoading = ({ lang, compact }: { lang: Lang; compact: boolean }) => <div className={`${compact ? "px-4 py-16" : "px-8 py-24"} text-center text-sm opacity-60`} role="status">{ACCOUNT_WORDS[lang].loading}</div>;
/** A page of the account whose code is loaded when it is opened. Not loaded (no connection): said in its place, with the
    store still around it */
export function loadedPage<P extends { lang: Lang; compact: boolean }>(load: () => Promise<ComponentType<P>>) {
  let page: ComponentType<P> | null = null;
  return function LoadedPage(props: P) {
    const [Page, setPage] = useState(() => page);
    const [failed, setFailed] = useState(false);
    const get = useCallback(() => {
      setFailed(false);
      load().then(
        (P) => {
          page = P;
          setPage(() => P);
        },
        () => setFailed(true),
      );
    }, []);
    useEffect(() => {
      if (!page) get();
    }, [get]);
    if (Page) return <Page {...props} />;
    if (!failed) return <AccountLoading lang={props.lang} compact={props.compact} />;
    const w = ACCOUNT_WORDS[props.lang];
    return (
      <div role="alert" className={`${props.compact ? "px-4 py-16" : "px-8 py-24"} text-center`}>
        <p className="text-sm font-semibold">{w.net}</p>
        <button type="button" onClick={get} className="mt-3 text-sm font-bold text-[var(--sf-primarytext,var(--sf-primary))] hover:underline">{w.retry}</button>
      </div>
    );
  };
}

/* ---------------- the header's account icon and its menu ---------------- */

/** The account icon of the store's header, drawn like the buttons beside it (`className`, `style`). `word`: a text
    header shows the word «حسابي» instead of the icon. */
/** The account button as the live store draws it, for the designer's preview (which has no shoppers): the same look in the
    same place, so what he designs matches his store; pressing it does nothing there */
export function AccountButtonLook({ lang, className, style, word = false }: { lang: Lang; className: string; style?: CSSProperties; word?: boolean }) {
  return (
    <span aria-hidden data-account-button="" className={`${className} pointer-events-none`} style={style}>
      {word ? ACCOUNT_WORDS[lang].account : I.user}
    </span>
  );
}

export function AccountButton({ lang, className, style, ink, word = false, onOpen, onSignOut }: { lang: Lang; className: string; style?: CSSProperties; /* the page's words worked out for white: the menu is a white card, also under a dark or see-through header, whose words are white */ ink?: CSSProperties; word?: boolean; onOpen: (tab: AccountTab) => void; /* signed out from the menu: the account's pages, if open, give way to the store */ onSignOut: () => void }) {
  const w = ACCOUNT_WORDS[lang];
  const who = useShopper(true);
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const menuId = useId();
  /* which edge the card hangs from: under the icon, toward the page's middle (so it never runs off the screen) */
  const [side, setSide] = useState<"left" | "right">("right");
  const { state: leaving, run: signOut, forget } = useSignOut(onSignOut);
  const close = useCallback((focusBack: boolean) => {
    setOpen(false);
    forget();
    if (focusBack) btn.current?.focus({ preventScroll: true });
  }, [forget]);
  useLayoutEffect(() => {
    if (!open || !btn.current) return;
    const r = btn.current.getBoundingClientRect();
    setSide(r.left + r.width / 2 > window.innerWidth / 2 ? "right" : "left");
    list.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus({ preventScroll: true });
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) close(false);
    };
    document.addEventListener("pointerdown", down);
    return () => document.removeEventListener("pointerdown", down);
  }, [open, close]);
  const keys = (e: React.KeyboardEvent) => {
    const items = Array.from(list.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? []);
    const at = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === "Escape") {
      e.preventDefault();
      close(true);
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const next = e.key === "ArrowDown" ? (at + 1) % items.length : (at - 1 + items.length) % items.length;
      items[next]?.focus();
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      items[e.key === "Home" ? 0 : items.length - 1]?.focus();
    } else if (e.key === "Tab") close(false);
  };
  const go = (tab: AccountTab) => {
    close(false);
    onOpen(tab);
  };
  const signedIn = who.status === "in";
  const label = signedIn ? w.menu : w.signIn;
  return (
    <div ref={box} className="relative shrink-0">
      <button
        ref={btn}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          if (!signedIn) return onOpen("signin");
          setOpen((v) => !v);
        }}
        onKeyDown={(e) => {
          if (signedIn && (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") && !open) {
            e.preventDefault();
            setOpen(true);
          }
        }}
        aria-label={word ? undefined : label}
        aria-haspopup={signedIn ? "menu" : undefined}
        aria-expanded={signedIn ? open : undefined}
        aria-controls={open ? menuId : undefined}
        data-account-button=""
        className={className}
        style={style}
      >
        {word ? w.account : I.user}
      </button>
      {open && (
        <div
          ref={list}
          id={menuId}
          role="menu"
          aria-label={w.menu}
          onKeyDown={keys}
          className="absolute top-full z-50 mt-2 w-64 overflow-hidden bg-white py-2 text-[var(--sf-text)] shadow-[0_12px_32px_-8px_rgba(0,0,0,0.22),0_2px_6px_rgba(0,0,0,0.06)] ring-1 ring-black/[0.06]"
          style={{ ...ink, [side]: 0, borderRadius: "min(var(--sf-r2), 16px)" } as CSSProperties}
        >
          {who.name && <p className="flex whitespace-pre px-4 pb-2 pt-1 text-xs font-semibold opacity-60">{hello(w.hello, who.name)}</p>}
          {MENU.map((m) => (
            <MenuRow key={m.tab} icon={m.icon} text={tabWord(m.tab, w)} onClick={() => go(m.tab)} />
          ))}
          <div aria-hidden className="mx-4 my-1 h-px bg-black/[0.06]" />
          <MenuRow
            icon={I.signOut}
            text={leaving === "busy" ? w.signingOut : w.signOut}
            red
            busy={leaving === "busy"}
            /* the menu closes once he is signed out; still signed in, it says so (open again if he closed it meanwhile) */
            onClick={() => void signOut().then((out) => (out ? close(!!list.current) : setOpen(true)))}
          />
          {leaving === "failed" && <p role="alert" className="px-4 pb-2 pt-1 text-xs font-semibold" style={{ color: RED }}>{w.signOutFailed}</p>}
        </div>
      )}
    </div>
  );
}

function MenuRow({ icon, text, onClick, red = false, busy = false }: { icon: ReactNode; text: string; onClick: () => void; red?: boolean; busy?: boolean }) {
  const [hot, setHot] = useState(false);
  return (
    <button
      type="button"
      role="menuitem"
      tabIndex={-1}
      aria-disabled={busy || undefined}
      onClick={() => !busy && onClick()}
      onMouseEnter={() => setHot(true)}
      onMouseLeave={() => setHot(false)}
      onFocus={() => setHot(true)}
      onBlur={() => setHot(false)}
      className="flex w-full items-center gap-3 px-4 py-2.5 text-start text-sm font-medium outline-none transition-colors"
      style={{ background: hot ? TINT : undefined, color: red ? RED : undefined }}
    >
      <span className={red ? "" : "opacity-60"}>{icon}</span>
      <span>{text}</span>
    </button>
  );
}

