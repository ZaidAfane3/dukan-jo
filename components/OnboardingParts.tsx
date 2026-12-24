"use client";

import type { TwoToneIcon } from "./setupIcons";
import { createContext, useContext } from "react";
import type { Payment } from "./safeOrder";
import { FlagJO } from "./Flag";
import type { Outcome } from "./store/backend";
import type { Op } from "./store/ops";
import { useSaveState } from "./saveState";
import { StatefulButton } from "./StatefulButton";
import { Tilt } from "./ui";
import { typedPhone } from "./phone";
import type { ProofFile } from "./partnerProofs";
import type { DesignOp } from "./store/design";
import type { ProductKind, SizeStock } from "./safeOrder";

/* What the setup's steps share (Onboarding.tsx): what a step is given, its fields, its Save button, the preview beside it */

export type LogoFile = { url: string; name: string; size: string };

export type Store = {
  name: string;
  /* the description in Arabic and in English (setup.ts SavedSetup): the box shows and writes the dashboard's language */
  description: string;
  descriptionEn: string;
  logo: LogoFile | null;
  logoData: string;
  color: string;
  phone: string;
  /* WhatsApp for customers (+9627XXXXXXXX), "" for none, null while the step was never answered */
  whatsapp: string | null;
  slug: string;
  product: { kind: ProductKind; name: string; price: string; quantity?: number; image: string | null; description?: string; /* the product it became in the product list */ id?: number; /* clothing and shoes */ sizes?: SizeStock[]; shipping?: boolean } | null;
  /* `fee`: his own courier's delivery fee per order (0: free), asked in this step and on the Delivery page; `cities`: the
     cities his courier delivers to (English names, see safeOrder ownCities) */
  shipping: { mode: "own" | "seen"; kind: number; name: string; phone: string; proofs: ProofFile[]; city: string; address: string; fee?: number; cities?: string[] } | null;
  pickup: boolean;
  /* the ways to pay he takes, asked in the shipping step (undefined: an older store that never chose, every way Bastah
     has on; a new store starts with none) */
  pays?: Payment[];
};

/* `then`: what the step saves elsewhere (his design), done once the setup is kept; false when this browser could not.
   Gives what became of it (nothing: another Save is on its way). */
/* `also`: what goes with the step's save, in one. `by`: sends the setup's own change itself, with more in the same request */
export type StepProps = { store: Store; onSave: (patch: Partial<Store>, also?: DesignOp[], by?: (setup: Op[]) => Promise<Outcome>) => Promise<Outcome | undefined> };

export const inputClass =
  "w-full rounded-xl border border-control bg-card px-4 text-sm outline-none transition placeholder:text-muted/70 focus:border-primary focus:ring-2 focus:ring-primary/25";

/* ====================================================================
   Small shared pieces
   ==================================================================== */

/* A field he must fill gets a red border when he tries to go on without it (same as the product form) */
export const bad = "!border-rose-500 focus:!ring-rose-500/25";
const badWithin = "!border-rose-500 focus-within:!ring-rose-500/25";

export function Label({ title, hint, optional, required, htmlFor }: { title: string; hint?: string; optional?: string; required?: boolean; htmlFor?: string }) {
  return (
    <div className="mb-3">
      <div className="flex items-center gap-2">
        <label htmlFor={htmlFor} className="font-bold">
          {title}
          {required && <span className="ms-1 text-rose-600" aria-hidden>*</span>}
        </label>
        {optional && <span className="rounded-full bg-fg/10 px-2.5 py-0.5 text-[11px] font-medium text-muted">{optional}</span>}
      </div>
      {hint && <p className="mt-1 text-sm text-muted">{hint}</p>}
    </div>
  );
}

/** "Fields with * must be filled", at the top of a step that has required fields: only after he pressed save with one left empty. */
export function RequiredNote({ text, show }: { text: string; show: boolean }) {
  if (!show) return null;
  const [before, after] = text.split("*");
  return <p className="text-xs text-muted">{before}<span className="text-rose-600">*</span>{after}</p>;
}

/** Red message under a field he still has to fix. */
export function FieldError({ id, children }: { id: string; children: React.ReactNode }) {
  return <p id={id} className="mt-2 text-xs text-rose-600">{children}</p>;
}

/** Brings the first field with a mistake into view with the cursor in it. */
export function focusFirst(ids: string[]) {
  const el = ids.length ? document.getElementById(ids[0]) : null;
  el?.scrollIntoView({ behavior: "smooth", block: "center" });
  el?.focus({ preventScroll: true });
}

/* The open task's Save: it shows the save reaching the server (StatefulButton.tsx). The page holds its state (a task's
   form closes once it says "Saved"); a task that does slow work before it saves (the logo upload, the link check) starts
   it itself, and puts it back when it stops before saving. `why`: why the last one was not kept, said above the button. */
export const StepSave = createContext<(ReturnType<typeof useSaveState> & { why: string }) | null>(null);

export function SaveButton({ disabled = false, onClick, children }: { disabled?: boolean; onClick: () => void; children: React.ReactNode }) {
  const saving = useContext(StepSave);
  const state = saving?.state ?? "idle";
  return (
    <>
    {saving?.why && <p role="alert" className="text-xs text-rose-600">{saving.why}</p>}
    <StatefulButton
      type="button"
      state={state}
      disabled={disabled}
      /* already on its way, or saved and about to close */
      onClick={() => state !== "loading" && state !== "success" && onClick()}
      /* the pale look only when it can't be pressed yet; while saving it keeps its colour */
      className={`h-12 w-full rounded-xl text-sm font-semibold transition ${disabled ? "cursor-not-allowed bg-primary/20 text-muted" : "bg-ink text-onink enabled:hover:-translate-y-0.5 enabled:hover:bg-deep disabled:cursor-wait"}`}
    >
      {children}
    </StatefulButton>
    </>
  );
}

export function PhoneField({ id, value, onChange, onBlur, placeholder, label, invalid = false }: { id?: string; value: string; onChange: (v: string) => void; onBlur?: () => void; placeholder: string; label: string; invalid?: boolean }) {
  return (
    <span dir="ltr" className={`flex h-12 items-center overflow-hidden rounded-xl border border-control bg-card text-sm transition focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/25 ${invalid ? badWithin : ""}`}>
      <span className="flex h-full items-center gap-2 border-e border-fg/15 bg-soft/60 px-3 font-semibold">
        <FlagJO />+962
      </span>
      <input
        id={id}
        aria-invalid={invalid}
        type="tel"
        inputMode="tel"
        value={value}
        onChange={(e) => onChange(typedPhone(e.target.value))}
        onBlur={onBlur}
        placeholder={placeholder}
        aria-label={label}
        className="h-full min-w-0 flex-1 bg-transparent px-3 outline-none placeholder:text-muted/70"
      />
    </span>
  );
}

export const icon = {
  viewBox: "0 0 24 24",
  className: "h-5 w-5",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.7,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

export function TwoTone({ icon: { line, tint, dots } }: { icon: TwoToneIcon }) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0 text-[color:var(--icon-line)]">
      <path d={tint} stroke="none" className="fill-[var(--icon-tint)]" />
      <path d={line} />
      {dots && <path d={dots} fill="currentColor" stroke="none" />}
    </svg>
  );
}

/** Tinted panel that holds a live preview. */
export function PreviewPanel({ hint, children }: { hint?: string; children: React.ReactNode }) {
  return (
    <div className="rounded-3xl bg-soft p-4 pb-6">
      {hint && <p className="px-2 pb-4 pt-2 text-center text-sm font-semibold">{hint}</p>}
      <Tilt max={20} className="store-preview">{children}</Tilt>
    </div>
  );
}

/* a Dark shadow at the old shadow's strength (a coloured one showed as a haze under the brand card) */
export const card3d = "rounded-2xl bg-card shadow-[0_28px_55px_-25px_rgb(var(--dark)/0.5)]";
