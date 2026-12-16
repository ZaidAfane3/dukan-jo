"use client";

/* The dashboard's checkbox, rebuilt from the redesign mock-up (wip/glass-checkbox.js). Look and motion adapted from
   Liquid Glass UI's Checkbox (https://liquidglass.onemorethink.dev/docs/checkbox), MIT License, Copyright (c) 2026
   Bilal Abdullah Gürşen: full text in licenses/liquidglass-LICENSE.txt. Drawn in CSS (components/dash/glass.css), no
   WebGL: a recessed box with the Lavender fill and a Dark tick under a cap of clear glass that swells while pressed. */

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import "./glass.css";

export type CheckboxProps = {
  checked?: boolean;
  defaultChecked?: boolean;
  /** the native change event, as an <input type="checkbox"> gives it */
  onChange?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  /** or just the new value */
  onCheckedChange?: (checked: boolean) => void;
  /** the dash of "some of them" (a select-all box over a part-chosen list) */
  indeterminate?: boolean;
  disabled?: boolean;
  name?: string;
  value?: string;
  id?: string;
  required?: boolean;
  /** the mock-up's sizes by place: sm 16 px (product list, columns), md 20 px (setup), lg 22 px (pages, delivery, invoices) */
  size?: "sm" | "md" | "lg";
  /** a round box instead of the rounded square */
  shape?: "rounded" | "circle";
  "aria-label"?: string;
  "aria-describedby"?: string;
  title?: string;
  /** on the outer element: the label when there are words, else the box */
  className?: string;
  /** the words beside the box; the whole row then toggles it */
  children?: React.ReactNode;
};

/* the tick and the dash, in a 100-unit box (the original's points around the centre) */
const MARK = (
  <svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">
    <path className="dk-gc-tick" pathLength={1} d="M23 52L42 70L79 30" />
    <path className="dk-gc-dash" pathLength={1} d="M28 50H72" />
  </svg>
);

/** A drop-in for `<input type="checkbox">` with the Liquid Glass look. The real input stays inside (invisible, laid over
    the drawing), so forms, labels, Space, focus and tests work as before. The ref is that input. */
export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox(
  { checked, defaultChecked, onChange, onCheckedChange, indeterminate = false, disabled, name, value, id, required, size = "md", shape = "rounded", className = "", children, title, ...aria },
  ref,
) {
  const input = useRef<HTMLInputElement>(null);
  useImperativeHandle(ref, () => input.current as HTMLInputElement);
  /* indeterminate is a property only, never an attribute */
  useEffect(() => {
    if (input.current) input.current.indeterminate = indeterminate;
  }, [indeterminate]);
  /* Space held on the keyboard swells the cap as a held mouse does (:active covers the mouse and touch) */
  const [press, setPress] = useState(false);

  const box = (
    <span className={`dk-gc dk-gc--${size}${shape === "circle" ? " dk-gc--circle" : ""}${press ? " dk-gc-press" : ""}${children ? "" : ` ${className}`}`} title={children ? undefined : title}>
      <input
        ref={input}
        type="checkbox"
        className="dk-gc-in"
        id={id}
        name={name}
        value={value}
        required={required}
        disabled={disabled}
        {...(checked !== undefined ? { checked } : { defaultChecked })}
        onChange={(e) => {
          onChange?.(e);
          onCheckedChange?.(e.target.checked);
        }}
        onKeyDown={(e) => e.key === " " && setPress(true)}
        onKeyUp={() => setPress(false)}
        onBlur={() => setPress(false)}
        aria-checked={indeterminate ? "mixed" : undefined}
        {...aria}
      />
      <span className="dk-gc-box" aria-hidden="true">
        <span className="dk-gc-fill">{MARK}</span>
      </span>
      <span className="dk-gc-cap" aria-hidden="true" />
    </span>
  );

  if (!children) return box;
  return (
    <label className={`dk-gc-row ${className}`} title={title}>
      {box}
      <span className="min-w-0">{children}</span>
    </label>
  );
});
