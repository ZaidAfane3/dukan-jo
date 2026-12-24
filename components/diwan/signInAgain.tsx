"use client";

import { useEffect, useState } from "react";
import { usePrefs } from "../Prefs";
import { StackToast, ToastHost } from "../dash/Toast";
import { safeNext } from "./safeNext";
import { forgetTicketDrafts } from "./ticketDrafts";
import { releaseLeave } from "../leaveGuard";

/* When a staff session ends (12 hours, or 60 minutes with nothing done) the next request answers 401 and the page goes
   to the sign-in. Before it goes, the text typed on the page and not sent yet (a ticket reply, a note, a form) is kept
   in this tab only (sessionStorage, gone when the tab closes, and dropped after 12 hours), and the sign-in is given
   the page's address (?next=), so a staff member who signs in again comes back to the same page with that text put back
   in its fields. Only an address inside Diwan on this same site is followed (safeNext). Passwords and codes are never
   kept. */

const KEY = "diwan-drafts";
/* a session lasts 12 hours at most: text older than that is not put back */
const KEEP_MS = 12 * 3600_000;
/* how long a page that just opened is watched to put the text back (its fields can appear only once its data loaded) */
const RESTORE_MS = 10_000;

type Kept = { at: number; /* the staff member who typed it (their email): nobody else gets it back */ who: string; page: string; fields: { key: string; value: string }[] };

/** Where the sign-in form goes once signed in: the page the staff member was on (?next=), else the overview */
export const nextPage = () => (typeof window === "undefined" ? "/diwan" : safeNext(new URLSearchParams(window.location.search).get("next")));

/** The header a page's own background load (a ticket looked at again every few seconds) sends, so it is not counted as
    the staff member doing something: the 60 minutes with nothing done still end the session (server/staff.ts) */
export const BACKGROUND = { "X-Diwan-Background": "1" } as const;

/* the staff member signed in on this page (DraftsBack), "" while not known */
let typing = "";

const here = () => `${window.location.pathname}${window.location.search}`;

type TextField = HTMLInputElement | HTMLTextAreaElement;
/* fields people type text into; never passwords, codes, files, choices, dates or the list searches (those are in the
   address already) */
const TYPED = new Set(["", "text", "email", "url", "tel", "number"]);
const typedFields = (): TextField[] =>
  Array.from(document.querySelectorAll<TextField>("textarea, input")).filter(
    (el) =>
      !el.disabled &&
      !el.readOnly &&
      (el instanceof HTMLTextAreaElement || TYPED.has(el.type)) &&
      el.autocomplete !== "one-time-code" &&
      !/password/i.test(el.autocomplete),
  );

/* a field's name on the page: what it is called (its name, label or hint) and which of the fields with that name it
   is, so it is found again once the page is open again. React's own ids (":r1:", "«r1»") can change, so they come last. */
function keysOf(list: TextField[]): string[] {
  const seen = new Map<string, number>();
  return list.map((el) => {
    const label = el.labels?.[0]?.textContent?.trim() ?? "";
    const name = el.name || el.getAttribute("aria-label") || el.placeholder || label || (/[:«]/.test(el.id) ? "" : el.id);
    const base = `${el.tagName}|${name}`;
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    return `${base}#${n}`;
  });
}

/** Keeps the text typed on this page (in this tab only) and opens the sign-in, which comes back here afterwards */
export function toSignIn() {
  if (typeof window === "undefined") return;
  try {
    const list = typedFields();
    const keys = keysOf(list);
    const fields = list.map((el, i) => ({ key: keys[i], value: el.value })).filter((f) => f.value.trim());
    if (fields.length && typing) sessionStorage.setItem(KEY, JSON.stringify({ at: Date.now(), who: typing, page: here(), fields } satisfies Kept));
  } catch {
    /* storage blocked or full: the sign-in still brings the staff member back to the page */
  }
  const page = here();
  /* the typed text is kept above: the browser must not ask whether to leave */
  releaseLeave();
  window.location.href = page.startsWith("/diwan/login") ? "/diwan/login" : `/diwan/login?next=${encodeURIComponent(page)}`;
}

/** Forgets any kept text (signing out on purpose) */
export function forgetDrafts() {
  forgetTicketDrafts();
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* nothing kept */
  }
}

function forgetKept() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* storage off: nothing kept */
  }
}

function takeKept(): Kept | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const k = JSON.parse(raw) as Kept;
    /* (another staff member signed in on this tab: it is not theirs to read or send) */
    if (!k || k.who !== typing || typeof k.at !== "number" || Date.now() - k.at > KEEP_MS || !Array.isArray(k.fields)) {
      sessionStorage.removeItem(KEY);
      return null;
    }
    if (k.page !== here()) return null;
    /* not removed here: it is let go once the text is back, or the staff member types or clicks, or RESTORE_MS is over.
       An effect stopped before any of that (React running it twice in development, the frame mounted again) leaves it
       for the next run (QA) */
    return k;
  } catch {
    return null;
  }
}

/* sets a field the way typing would, so the page's own state (React) takes the text */
function put(el: TextField, value: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

/** Puts the kept text back once the page it was typed on is open again, and says so in a short line at the bottom.
    Mounted once by the console's frame (Shell); `page` is the address, so it looks again on every page change, and `who` the staff member signed in. */
export function DraftsBack({ page, who }: { page: string; who: string }) {
  const { lang } = usePrefs();
  const [shown, setShown] = useState(false);
  useEffect(() => {
    typing = who;
    const kept = takeKept();
    if (!kept) return;
    const left = new Map(kept.fields.map((f) => [f.key, f.value]));
    let stopped = false;
    /* the page's fields can arrive late, and loading its data can fill them again: the text is put back until the
       staff member types or clicks, or for RESTORE_MS at most */
    const tryPut = () => {
      if (stopped) return;
      const list = typedFields();
      const keys = keysOf(list);
      list.forEach((el, i) => {
        const v = left.get(keys[i]);
        if (v !== undefined && el.value !== v) {
          put(el, v);
          setShown(true);
          forgetKept();
        }
      });
    };
    const stop = () => {
      stopped = true;
      window.clearInterval(timer);
      window.clearTimeout(end);
      window.removeEventListener("keydown", done, true);
      window.removeEventListener("pointerdown", done, true);
    };
    /* typing, clicking or the time running out lets the kept text go; the effect only being stopped does not */
    const done = () => {
      stop();
      forgetKept();
    };
    const timer = window.setInterval(tryPut, 300);
    const end = window.setTimeout(done, RESTORE_MS);
    window.addEventListener("keydown", done, true);
    window.addEventListener("pointerdown", done, true);
    tryPut();
    return stop;
  }, [page, who]);
  useEffect(() => {
    if (!shown) return;
    const h = window.setTimeout(() => setShown(false), 8000);
    return () => window.clearTimeout(h);
  }, [shown]);
  /* in the shared toast stack (components/dash/Toast.tsx), which this draws on the page too */
  if (!shown) return <ToastHost />;
  return (
    <StackToast
      tone="info"
      title={lang === "ar" ? "انتهت جلستك فسجّلت الدخول مجددًا؛ أعدنا النص الذي كتبته ولم يُرسل بعد." : "Your session had ended, so you signed in again; the text you typed and had not sent yet is back."}
      action={
        <button type="button" onClick={() => setShown(false)} className="tst-act">
          {lang === "ar" ? "حسنًا" : "OK"}
        </button>
      }
    />
  );
}
