"use client";

/* The dashboard's one-of-many groups (owner, 10 Dec 2026: "apply this for any pills we have"): tabs, segmented switches
   and filter chips share one pill that glides from the old option to the new one, options shrink to .96 while pressed,
   and labels brighten on hover. Rebuilt in React from the redesign mock-up (redesign/wip/pill-nav.js), with the
   original's springs: springMorph {220, 32, 1} moves the pill, whileTap .96 uses framer-motion's own spring.

   Based on easyui Pill Navigation (https://easyui.site/components/pill-navigation, src/components/ui/PillNavigation.tsx
   + src/lib/motion-tokens.ts) — MIT License, Copyright (c) 2026 Suraj Maurya. Full text:
   licenses/pill-navigation-LICENSE.txt. */

import "./pill.css";
import { motion, useReducedMotion } from "framer-motion";
import { useId, useRef } from "react";

const MORPH = { type: "spring", stiffness: 220, damping: 32, mass: 1 } as const;

export type PillOption = { value: string; label: React.ReactNode; count?: number; disabled?: boolean };

/**
 * A row of options with one gliding pill under the chosen one.
 * - variant "tabs": a soft track with a white pill (the mock-up's .tabs); "segment": the same, options of equal width;
 *   "chips": separate chips, the chosen one espresso (the Support filter, mps.js .mp-chip); add face="outline" for the
 *   white outlined chips (html .chip).
 * - role: "tablist" (tabs) or "radiogroup" (chips and segments) by default; the options are tabs / radios to match.
 *   The arrow keys move the choice (the right way in Arabic and English), Home and End jump to the ends.
 * - count: a quieter number after the words («الكل 12»). lead: a word before the row («عرض»).
 */
export function PillGroup({
  options,
  value,
  onChange,
  variant = "tabs",
  face = "soft",
  role,
  "aria-label": ariaLabel,
  className = "",
  size = "md",
  lead,
}: {
  options: PillOption[];
  value: string;
  onChange: (value: string) => void;
  variant?: "tabs" | "chips" | "segment";
  face?: "soft" | "outline";
  role?: "tablist" | "radiogroup";
  "aria-label"?: string;
  className?: string;
  size?: "md" | "sm";
  lead?: React.ReactNode;
}) {
  const reduce = useReducedMotion();
  /* one pill per group: its own name, so two groups on a page never trade pills */
  const layoutId = `dk-pill-${useId()}`;
  const group = role ?? (variant === "tabs" ? "tablist" : "radiogroup");
  const itemRole = group === "tablist" ? "tab" : "radio";
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const enabled = options.map((o, i) => (o.disabled ? -1 : i)).filter((i) => i >= 0);
  const cur = options.findIndex((o) => o.value === value);
  /* the one option the Tab key lands on: the chosen one, else the first that can be chosen */
  const tabStop = cur >= 0 && !options[cur].disabled ? cur : enabled[0] ?? -1;

  const move = (to: number) => {
    const o = options[to];
    if (!o || o.disabled) return;
    refs.current[to]?.focus();
    if (o.value !== value) onChange(o.value);
  };
  const onKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!enabled.length) return;
    const rtl = getComputedStyle(e.currentTarget).direction === "rtl";
    const at = enabled.indexOf(cur >= 0 ? cur : enabled[0]);
    let next: number | null = null;
    const fwd = rtl ? "ArrowLeft" : "ArrowRight";
    const back = rtl ? "ArrowRight" : "ArrowLeft";
    if (e.key === fwd || e.key === "ArrowDown") next = enabled[(at + 1) % enabled.length];
    else if (e.key === back || e.key === "ArrowUp") next = enabled[(at - 1 + enabled.length) % enabled.length];
    else if (e.key === "Home") next = enabled[0];
    else if (e.key === "End") next = enabled[enabled.length - 1];
    if (next === null) return;
    e.preventDefault();
    move(next);
  };

  const cls = [
    "dk-pill",
    `dk-pill--${variant}`,
    variant === "chips" && face === "outline" ? "dk-pill--outline" : "",
    size === "sm" ? "dk-pill--sm" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div role={group} aria-label={ariaLabel} className={cls} onKeyDown={onKey}>
      {lead && <span className="dk-pill-lead">{lead}</span>}
      {options.map((o, i) => {
        const on = o.value === value;
        return (
          <motion.button
            key={o.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role={itemRole}
            aria-selected={itemRole === "tab" ? on : undefined}
            aria-checked={itemRole === "radio" ? on : undefined}
            tabIndex={i === tabStop ? 0 : -1}
            disabled={o.disabled}
            whileTap={reduce || o.disabled ? undefined : { scale: 0.96 }}
            onClick={() => !on && onChange(o.value)}
            className={`dk-pill-it${on ? " is-on" : ""}`}
          >
            {on &&
              (reduce ? (
                <span className="dk-pill-ind" aria-hidden="true" />
              ) : (
                <motion.span layoutId={layoutId} transition={MORPH} className="dk-pill-ind" style={{ borderRadius: 999 }} aria-hidden="true" />
              ))}
            <span className="dk-pill-tx">
              {o.label}
              {o.count !== undefined && <i className="dk-pill-n">{o.count}</i>}
            </span>
          </motion.button>
        );
      })}
    </div>
  );
}
