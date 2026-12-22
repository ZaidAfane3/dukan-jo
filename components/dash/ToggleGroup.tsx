"use client";

/* Formatting buttons together in one pill (owner, 22 Dec 2026: the page and policy editor's toolbar, components/InfoPages.tsx).
   A pressed button sinks into a pale fill: buttons that are on by themselves (bold, italic) each fade their own fill in, and
   two neighbours that are both on join into one shape; where only one can be on (the alignment) one fill glides across.
   PillGroup.tsx is the one for tabs and filters.

   Based on Arc's Toggle group (https://uiarc.dev/components/toggle-group, registry: https://uiarc.dev/r/toggle-group.json).
   MIT License, Copyright (c) 2026 Elia Kuratli. Full text: licenses/uiarc-LICENSE.txt. Rebuilt here with framer-motion
   (Arc uses "motion", the same library under its new name), our colours, and right-to-left arrows and corners. The press
   shrink is the shared one (components/PressFeel.tsx). */

import "./toggle.css";
import { Fragment, useId, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";

/* Arc's motionTokensV2.spring.morph: settles without passing its place */
const MORPH = { type: "spring", visualDuration: 0.24, bounce: 0 } as const;
const NONE = { duration: 0 } as const;

export type ToggleItem = {
  id: string;
  /** its accessible name and tooltip */
  label: string;
  /** what it shows: an icon or a letter */
  face: React.ReactNode;
  /** whether it is on; left out for a button that only does something (insert a link, clear) */
  on?: boolean;
  /** the icon turns round in Arabic */
  mirror?: boolean;
  press: () => void;
};
/** `one`: at most one of its buttons is on (they are radios, and need the group's name) */
export type ToggleSet = { id: string; items: ToggleItem[]; one?: string };

/**
 * A toolbar of toggle buttons in one pill, in sets with a thin line between them.
 * Tab lands on one button; the arrow keys (the right way in Arabic and English), Home and End move between them without
 * pressing. A press never takes the text selection from the editor beside it.
 * `lead`: a control before the buttons (a select with the class dk-tg-select); it keeps its own Tab stop and arrow keys.
 */
export function ToggleGroup({ label, sets, lead, disabled = false }: { label: string; sets: ToggleSet[]; lead?: React.ReactNode; disabled?: boolean }) {
  const reduce = useReducedMotion();
  const uid = useId();
  const root = useRef<HTMLDivElement>(null);
  /* the button the Tab key comes back to: the last one used, else the first */
  const [last, setLast] = useState<string | null>(null);
  /* from the keyboard the fill moves at once, as in Arc */
  const [keyboard, setKeyboard] = useState(false);
  const all = sets.flatMap((s) => s.items);
  const tabStop = all.some((i) => i.id === last) ? last : all[0]?.id;

  const onKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const list = Array.from(root.current?.querySelectorAll<HTMLButtonElement>(".dk-tg-it:not(:disabled)") ?? []);
    const at = list.findIndex((b) => b === e.target);
    if (at < 0) return;
    setKeyboard(true);
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const rtl = getComputedStyle(e.currentTarget).direction === "rtl";
    let to: number;
    if (e.key === "ArrowDown" || e.key === (rtl ? "ArrowLeft" : "ArrowRight")) to = (at + 1) % list.length;
    else if (e.key === "ArrowUp" || e.key === (rtl ? "ArrowRight" : "ArrowLeft")) to = (at - 1 + list.length) % list.length;
    else if (e.key === "Home") to = 0;
    else if (e.key === "End") to = list.length - 1;
    else return;
    e.preventDefault();
    list[to].focus();
  };

  return (
    <div ref={root} role="toolbar" aria-label={label} aria-disabled={disabled || undefined} className="dk-tg" onKeyDown={onKey} onPointerDownCapture={() => setKeyboard(false)}>
      {lead}
      {sets.map((s, n) => {
        const now = s.items.find((i) => i.on)?.id ?? "";
        return (
          <Fragment key={s.id}>
            {(n > 0 || lead) && <span className="dk-tg-sep" aria-hidden="true" />}
            <div className="dk-tg-set" {...(s.one ? { role: "radiogroup", "aria-label": s.one } : {})}>
              {s.items.map((i) => (
                <button
                  key={i.id}
                  type="button"
                  disabled={disabled}
                  title={i.label}
                  aria-label={i.label}
                  {...(s.one ? { role: "radio", "aria-checked": !!i.on } : i.on !== undefined ? { "aria-pressed": i.on } : {})}
                  data-on={i.on || undefined}
                  tabIndex={i.id === tabStop ? 0 : -1}
                  onFocus={() => setLast(i.id)}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={i.press}
                  className="dk-tg-it"
                >
                  {s.one ? (
                    /* layoutDependency: it glides only when the choice changes, not when the page above it moves */
                    i.on && <motion.span layoutId={`dk-tg-${uid}-${s.id}`} layoutDependency={now} initial={false} transition={reduce || keyboard ? NONE : MORPH} className="dk-tg-fill" style={{ borderRadius: 14 }} aria-hidden="true" />
                  ) : (
                    i.on !== undefined && <span className="dk-tg-fill dk-tg-fill--own" aria-hidden="true" />
                  )}
                  <span className={`dk-tg-face${i.mirror ? " dk-tg-face--mirror" : ""}`}>{i.face}</span>
                </button>
              ))}
            </div>
          </Fragment>
        );
      })}
    </div>
  );
}
