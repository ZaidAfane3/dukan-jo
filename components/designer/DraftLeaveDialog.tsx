"use client";

import { useLayoutEffect, useRef, type Ref } from "react";
import "./unsavedDialog.css";

/* The designer's leave question when his changes are kept as a draft (the store can't open yet, or its name or a contact
   number is missing): the Bastah stall half drawn in dashes and half built, with a «مسودة» stamp, beside the words and
   the three buttons (owner's spec, 18 Dec 2026: Downloads/Bastah-unsaved-popup-prompt.md). Only its look is here: what
   the buttons do, Escape, the keyboard trap and where focus goes back stay in Designer.tsx. The picture is a fixed
   drawing (dashed half on the left, built half on the right), never mirrored for English. */
export function DraftLeaveDialog({
  boxRef,
  lang,
  title,
  lead,
  text,
  stamp,
  saveLabel,
  stayLabel,
  leaveLabel,
  onSave,
  onStay,
  onLeave,
}: {
  boxRef: Ref<HTMLDivElement>;
  lang: "ar" | "en";
  title: string;
  lead: string;
  text: string;
  stamp: string;
  saveLabel: string;
  stayLabel: string;
  leaveLabel: string;
  onSave: () => void;
  onStay: () => void;
  onLeave: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  /* the spec's udPlay: the picture's entrance plays once each time the pop-up opens (it mounts on each opening), before
     the first paint so the built half never flashes; nothing moves with "reduce motion" on, nor while it just sits there */
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    el.classList.remove("is-playing");
    void el.getBoundingClientRect();
    el.classList.add("is-playing");
    const timer = window.setTimeout(() => el.classList.remove("is-playing"), 1700);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div
      ref={(el) => {
        root.current = el;
        if (typeof boxRef === "function") boxRef(el);
        else if (boxRef) boxRef.current = el;
      }}
      className="ud"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ud-title"
      aria-describedby="ud-text"
      dir={lang === "ar" ? "rtl" : "ltr"}
      lang={lang}
    >
      <div className="ud-in">
        <div className="ud-side" aria-hidden="true">
          <svg className="ud-stall" viewBox="0 0 160 144" aria-hidden="true">
            <ellipse cx="80" cy="134" rx="62" ry="6" fill="#000000" fillOpacity="0.25"></ellipse>
            <g className="ud-dash">
              <g fill="none" stroke="#AE72FF" strokeWidth="3" strokeDasharray="4 5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M80 14 H30 L20 44"></path>
                <path d="M20 44 a10 10 0 0 0 20 0"></path>
                <path d="M40 44 a10 10 0 0 0 20 0"></path>
                <path d="M60 44 a10 10 0 0 0 20 0"></path>
                <path d="M28 58 V130 M28 88 H80 M28 130 H80"></path>
              </g>
            </g>
            <g className="ud-seam">
              <path d="M80 8 V138" fill="none" stroke="#FFFFFF" strokeOpacity="0.35" strokeWidth="1.5" strokeDasharray="2 5"></path>
            </g>
            <g className="ud-counter">
              <g>
                <rect x="128" y="54" width="5" height="78" rx="2.5" fill="#FFFFFF"></rect>
                <path d="M80 86 H140 V98 H80 Z" fill="#FFFFFF"></path>
                <path d="M80 98 H136 V132 H80 Z" fill="#D9C2FF"></path>
              </g>
            </g>
            <g className="ud-roof">
              <g>
                <path d="M80 14 H130 L140 44 H80 Z" fill="#AE72FF"></path>
                <path d="M80 44 a10 10 0 0 0 20 0 Z" fill="#AE72FF"></path>
                <path d="M100 44 a10 10 0 0 0 20 0 Z" fill="#D9C2FF"></path>
                <path d="M120 44 a10 10 0 0 0 20 0 Z" fill="#AE72FF"></path>
              </g>
            </g>
            <g className="ud-goods">
              <g>
                <rect x="90" y="68" width="16" height="18" rx="3" fill="#9EEC98"></rect>
                <circle cx="120" cy="77" r="9" fill="#FFFFFF"></circle>
              </g>
            </g>
          </svg>
          <span className="ud-stamp">{stamp}</span>
        </div>
        <div className="ud-main">
          <h2 className="ud-title" id="ud-title">{title}</h2>
          <div id="ud-text">
            <p className="ud-lead">{lead}</p>
            <p className="ud-text">{text}</p>
          </div>
          <div className="ud-actions">
            {/* the product's own save icon (the one this pop-up had), at 18px */}
            <button className="ud-btn ud-save" type="button" onClick={onSave}>
              <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2Z" /><path d="M17 21v-8H7v8M7 3v5h8" /></svg>
              {saveLabel}
            </button>
            {/* the keyboard starts here, as before */}
            <button className="ud-btn ud-stay" type="button" autoFocus onClick={onStay}>{stayLabel}</button>
            <button className="ud-btn ud-leave" type="button" onClick={onLeave}>{leaveLabel}</button>
          </div>
        </div>
      </div>
    </div>
  );
}
