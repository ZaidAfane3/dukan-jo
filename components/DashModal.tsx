"use client";

import { useEffect, useRef } from "react";

/* The dashboard's pop-up with a title, a body that scrolls and a row of buttons at the bottom (Marketing > Campaigns' form
   and details, Customer notifications' editor). Escape, the close button or a press outside closes it; it takes the
   focus to the element marked data-autofocus and gives it back to what opened it; the page behind doesn't scroll.
   `wide`: room for two columns side by side. `className`: added to the pop-up's box (the home page's "store open" one
   comes in with its own entrance, StoreOpenedPopup.tsx). */
export function DashModal({ title, onClose, children, footer, labelId, closeLabel, wide = false, className = "" }: {
  title: string; onClose: () => void; children: React.ReactNode; footer: React.ReactNode; labelId: string; closeLabel: string; wide?: boolean; className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const live = useRef(onClose);
  live.current = onClose;
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    box.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && live.current();
    document.addEventListener("keydown", onKey);
    const was = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = was;
      if (opener?.isConnected) opener.focus();
    };
  }, []);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/60 p-3 sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={box} role="dialog" aria-modal="true" aria-labelledby={labelId} className={`dash my-6 flex max-h-[calc(100dvh-3rem)] w-full ${wide ? "max-w-4xl" : "max-w-xl"} flex-col rounded-3xl bg-card text-fg shadow-2xl ring-1 ring-fg/10 ${className}`}>
        <div className="flex items-center justify-between gap-3 border-b border-fg/10 px-6 py-4">
          <h2 id={labelId} className="text-lg font-bold">{title}</h2>
          <button type="button" onClick={onClose} aria-label={closeLabel} className="grid h-9 w-9 place-items-center rounded-lg text-muted transition hover:bg-soft hover:text-fg">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden className="h-5 w-5"><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">{children}</div>
        <div className="flex flex-wrap items-center gap-2 border-t border-fg/10 px-6 py-4">{footer}</div>
      </div>
    </div>
  );
}
