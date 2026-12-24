"use client";

import { forwardRef } from "react";
import { latin } from "./digits";

/* The box for a long code of letters and digits, sent instead of a 6-digit one when many were asked for
   (server/longCodes.ts). A 6-digit code still good is taken in the same box. */

/** As typed: capitals, digits and the dash. A whole code shows as in the email (ABCDE-FGHJK), however it was pasted. */
export const longCode = (v: string) => {
  const typed = latin(v).toUpperCase().replace(/[^A-Z0-9-]/g, "").replace(/-+/g, "-").replace(/^-/, "");
  const all = typed.replace(/-/g, "").slice(0, 10);
  return all.length === 10 ? `${all.slice(0, 5)}-${all.slice(5)}` : typed.slice(0, 11);
};
/** Enough to send: a long code, or 6 digits */
export const longReady = (v: string) => /^(\d{6}|[A-Z0-9]{10})$/.test(v.replace(/-/g, ""));

type Props = Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange"> & { onChange: (v: string) => void };
export const LongCodeInput = forwardRef<HTMLInputElement, Props>(function LongCodeInput({ onChange, className = "", ...rest }, ref) {
  return (
    <input ref={ref} dir="ltr" autoComplete="one-time-code" inputMode="text" autoCapitalize="characters" autoCorrect="off" spellCheck={false} placeholder="ABCDE-FGHJK" {...rest} onChange={(e) => onChange(longCode(e.target.value))} className={`${className} text-center !text-lg tracking-[0.15em]`} />
  );
});
