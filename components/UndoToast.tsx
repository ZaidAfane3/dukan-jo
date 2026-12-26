"use client";

/* The "Undo" note (components/undo.ts), shown in the shared toast stack (components/dash/Toast.tsx): what was just done,
   and an Undo button with a ring that fills up while it can still be pressed. Its time stops while the mouse is on the
   stack or the focus is in it, Esc closes it, and Ctrl+Z / Cmd+Z undoes too (never inside a text box, where it undoes the
   typing). Then "Undone" / "Can't undo" for a moment. Mounted once, by the dashboard bar. */

import { useEffect, useRef } from "react";
import { useReducedMotion } from "framer-motion";
import { usePrefs } from "./Prefs";
import type { Lang } from "./content";
import { UNDO_TOAST_MS, canUndo, hideUndo, hideUndoNote, runUndo, useUndo } from "./undo";
import { dismissToast, toast as showToast, updateToast, type ToastInput } from "./dash/Toast";

const words: Record<Lang, { undo: string; undoHint: string; close: string; undone: string; changed: string; offline: string; failed: string; refused: string }> = {
  en: {
    undo: "Undo",
    undoHint: "Undo (Ctrl+Z or ⌘Z)",
    close: "Close",
    undone: "Undone",
    changed: "Can't undo: it changed since.",
    offline: "Can't undo right now: no connection. Check your connection and try again.",
    failed: "Couldn't save. Try again.",
    refused: "Can't undo: Bastah didn't accept the change.",
  },
  ar: {
    undo: "تراجع",
    undoHint: "تراجع (Ctrl+Z أو ⌘Z)",
    close: "إغلاق",
    undone: "تم التراجع",
    changed: "تعذّر التراجع: تغيّر منذ ذلك الحين.",
    offline: "تعذّر التراجع الآن: لا يوجد اتصال. تحقق من اتصالك وحاول مرة أخرى.",
    failed: "تعذّر الحفظ. حاول مرة أخرى.",
    refused: "تعذّر التراجع: لم تقبل بسطة التغيير.",
  },
};

const R = 15;
const RING = 2 * Math.PI * R;

/* a key press in a place that keeps Ctrl+Z for itself: text boxes and editable text */
const typingIn = (t: EventTarget | null) => {
  if (!(t instanceof HTMLElement)) return false;
  if (t.isContentEditable || t.tagName === "TEXTAREA" || t.tagName === "SELECT") return true;
  if (t.tagName !== "INPUT") return false;
  return !["checkbox", "radio", "button", "submit", "reset", "range", "color", "file"].includes((t as HTMLInputElement).type);
};

/** Shows (or keeps up to date) the stack's toast under this key, and takes the one shown before it away. `stay`: what
    the one before becomes when a newer one takes its place (it stays in the stack, behind the new one). `since`: a new
    value starts its time again */
function useStackToast(key: string | null, input: () => ToastInput, deps: unknown[], stay?: (t: ToastInput) => ToastInput, since = 0) {
  const prev = useRef<string | null>(null);
  const last = useRef<ToastInput | null>(null);
  const from = useRef(since);
  useEffect(() => {
    if (prev.current && prev.current !== key) {
      if (key && stay && last.current) updateToast(prev.current, stay(last.current), { restart: true });
      else dismissToast(prev.current);
    }
    prev.current = key;
    last.current = null;
    if (!key) return;
    const t = { ...input(), key };
    last.current = t;
    if (!updateToast(key, t, { restart: from.current !== since })) showToast(t);
    from.current = since;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, since, ...deps]);
}

export function UndoToast() {
  const { lang } = usePrefs();
  const w = words[lang];
  const { toast, note } = useUndo();
  const reduce = !!useReducedMotion();

  /* the Undo toast: its time (UNDO_TOAST_MS) is counted by the stack, which fills the ring through --tp */
  useStackToast(
    toast ? `undo:${toast.id}` : null,
    () => {
      const id = toast!.id;
      return {
        tone: "none",
        title: toast!.label(lang),
        duration: UNDO_TOAST_MS,
        closable: true,
        closeLabel: w.close,
        onTimeout: () => hideUndo(id),
        onClose: () => hideUndo(id),
        action: ({ left }) => (
          <button type="button" onClick={() => void runUndo(id)} title={w.undoHint} aria-keyshortcuts="Control+Z Meta+Z" className="tst-act ps-1.5">
            <span className="relative grid h-7 w-7 place-items-center" aria-hidden>
              {/* the ring fills clockwise from the top (the other way in Arabic, which reads the other way) */}
              <svg viewBox="0 0 36 36" className="absolute inset-0 h-7 w-7 -rotate-90 rtl:-scale-y-100">
                <circle cx="18" cy="18" r={R} fill="none" stroke="currentColor" strokeOpacity="0.22" strokeWidth="3" />
                {!reduce && (
                  <circle cx="18" cy="18" r={R} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeDasharray={RING} style={{ strokeDashoffset: `calc(${RING}px * (1 - var(--tp, 0)))` }} />
                )}
              </svg>
              {reduce ? (
                <span dir="ltr" className="text-[10px] font-bold tabular-nums">{left}</span>
              ) : (
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 rtl:-scale-x-100" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M9 14 4 9l5-5" />
                  <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
                </svg>
              )}
            </span>
            {w.undo}
          </button>
        ),
      };
    },
    [toast, lang, reduce],
    /* a newer change took its place: it stays behind the new one for a moment as a plain note of what was done (its
       Undo goes: only the newest change has the button, Ctrl+Z still goes back step by step) */
    (t) => ({ key: t.key, tone: "none", title: t.title, duration: 3200 }),
    /* an undo that could not reach the server can be tried again: its time starts again (undo.ts) */
    toast?.at,
  );

  /* "Undone" / "Can't undo" shows for a moment */
  useStackToast(
    note ? `undo-note:${note.id}` : null,
    () => {
      const id = note!.id;
      return {
        tone: note!.kind === "undone" ? "good" : "warn",
        title: note!.why?.(lang) ?? w[note!.kind],
        duration: note!.kind === "undone" ? 2200 : 4000,
        onTimeout: () => hideUndoNote(id),
      };
    },
    [note, lang],
  );

  /* Ctrl+Z / Cmd+Z undoes the last change (not inside a text box, and not under an open dialog); Esc closes the toast */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && toast) {
        hideUndo(toast.id);
        return;
      }
      const z = e.code === "KeyZ" || (e.key ?? "").toLowerCase() === "z";
      if (!z || !(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.defaultPrevented) return;
      if (typingIn(e.target) || typingIn(document.activeElement)) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      if (!canUndo()) return;
      e.preventDefault();
      void runUndo();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toast]);

  return null;
}
