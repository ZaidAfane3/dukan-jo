"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePrefs } from "../Prefs";
import { DkIcon, type DkIconName } from "./Icon";

/** The dashboard's side drawer (mock-up html:220-228; used by Support's new ticket and conversation, mps.js:1527-1540,
    :1592-1618): it slides in from the side away from the sidebar over a blurred espresso scrim, with a header (icon,
    title, the note under it, × close), a scrolling body and a footer for the buttons. Escape and the scrim close it.
    While it is open the toasts move to the other side (globals.css body:has(.dk-drawer.on)).

    <Drawer open={open} onClose={close} icon="tickets" title="تذكرة جديدة" note="…" footer={<>…</>}>…</Drawer>

    `head` replaces the title block with your own (the conversation's subject, status and actions). */
export function Drawer({
  open,
  onClose,
  icon,
  title,
  note,
  head,
  footer,
  children,
  width,
  className = "",
  bodyRef,
  onBodyScroll,
  bodyClassName = "",
  footerClassName = "",
}: {
  open: boolean;
  onClose: () => void;
  icon?: DkIconName;
  title?: React.ReactNode;
  note?: React.ReactNode;
  head?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
  /** CSS width (default min(520px, 94vw)) */
  width?: string;
  className?: string;
  /** the scrolling body, for a page that follows its end (the ticket conversation) */
  bodyRef?: React.Ref<HTMLDivElement>;
  onBodyScroll?: React.UIEventHandler<HTMLDivElement>;
  bodyClassName?: string;
  /** the footer's own layout (default: buttons at the end) */
  footerClassName?: string;
}) {
  const { lang } = usePrefs();
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);
  /* the content stays while it slides out, then goes */
  const [shown, setShown] = useState(open);
  const [on, setOn] = useState(false);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (open) {
      setShown(true);
      /* one frame closed first, so it slides in instead of appearing */
      const r = requestAnimationFrame(() => requestAnimationFrame(() => setOn(true)));
      return () => cancelAnimationFrame(r);
    }
    setOn(false);
    const t = window.setTimeout(() => setShown(false), 500);
    return () => window.clearTimeout(t);
  }, [open]);

  /* the newest onClose, read when it is needed: a page passes a new function on every render, and the effect below must
     run only when the drawer opens or closes (else each keystroke would move the focus back to the first field) */
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    const back = document.activeElement as HTMLElement | null;
    /* an Escape something inside already used (a dropdown's list closing: dash/Select.tsx marks it with preventDefault;
       React's own listener on the document runs before this one) closes only that, not the drawer */
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) {
        e.stopPropagation();
        closeRef.current();
      }
    };
    document.addEventListener("keydown", onKey);
    /* focus moves into the drawer, and back to what opened it when it closes */
    const f = window.setTimeout(() => {
      const first = panel.current?.querySelector<HTMLElement>("[autofocus], input, textarea, select, button:not([data-dk-x])");
      (first ?? panel.current)?.focus();
    }, 60);
    return () => {
      document.removeEventListener("keydown", onKey);
      window.clearTimeout(f);
      back?.focus?.();
    };
  }, [open]);

  if (!mounted || !shown) return null;
  return createPortal(
    <>
      <div className={`dk-scrim${on ? " on" : ""}`} onClick={onClose} aria-hidden />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-t`}
        tabIndex={-1}
        dir={lang === "ar" ? "rtl" : "ltr"}
        style={width ? { width } : undefined}
        className={`dk-drawer${on ? " on" : ""} ${className}`}
      >
        <header>
          {head ?? (
            <>
              {icon && <DkIcon name={icon} size={22} />}
              <div className="min-w-0 flex-1">
                <h2 id={`${id}-t`} className="font-display text-[17px] font-semibold leading-snug">{title}</h2>
                {note && <p className="mt-0.5 text-[12.5px] leading-relaxed text-dk-muted">{note}</p>}
              </div>
            </>
          )}
          {head && <span id={`${id}-t`} className="sr-only">{title}</span>}
          <button
            type="button"
            data-dk-x
            onClick={onClose}
            aria-label={lang === "ar" ? "إغلاق" : "Close"}
            className="grid h-[38px] w-[38px] shrink-0 place-items-center self-start rounded-full border border-dk-line bg-white text-dk-ink transition hover:-translate-y-px"
          >
            <svg viewBox="0 0 24 24" width={16} height={16} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
              <path d="M7 7L17 17M17 7L7 17" />
            </svg>
          </button>
        </header>
        <div ref={bodyRef} onScroll={onBodyScroll} className={`dk-drawer-body ${bodyClassName}`}>{children}</div>
        {footer && <footer className={footerClassName}>{footer}</footer>}
      </div>
    </>,
    document.body,
  );
}
