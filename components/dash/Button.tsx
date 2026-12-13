"use client";

import Link from "next/link";
import { forwardRef } from "react";

/** The dashboard's one button style (mock-up html:91-98, app/globals.css .dk-btn): a round pill in Readex Pro that lifts
    1px on hover and shrinks to .97 while pressed.
    - ink: the espresso main button («+ تذكرة جديدة», «إنشاء التذكرة», «فتح»)
    - ghost: white with a thin line («إلغاء»)
    - line: the orange-outline pill of a row's second action («إغلاق التذكرة», «إعادة فتح»)
    - good / bad: green, soft red
    size: md (9×16), sm (6×12), row (34px tall, for table rows).
    Save buttons that send to the server stay StatefulButton (components/StatefulButton.tsx); give it
    `className={dkBtn("ink")}` to draw it the same way. */
export type DkVariant = "ink" | "ghost" | "line" | "good" | "bad";
export type DkSize = "md" | "sm" | "row";

export const dkBtn = (variant: DkVariant = "ink", size: DkSize = "md", extra = "") =>
  `dk-btn dk-btn--${variant}${size === "md" ? "" : ` dk-btn--${size}`}${extra ? ` ${extra}` : ""}`;

type Common = { variant?: DkVariant; size?: DkSize; className?: string; children: React.ReactNode };

export const Button = forwardRef<HTMLButtonElement, Common & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "className" | "children">>(
  function Button({ variant = "ink", size = "md", className = "", type = "button", children, ...rest }, ref) {
    return (
      <button ref={ref} type={type} className={dkBtn(variant, size, className)} {...rest}>
        {children}
      </button>
    );
  },
);

/** The same pill as a link to another page */
export function ButtonLink({ href, variant = "ink", size = "md", className = "", children, ...rest }: Common & { href: string } & Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, "className" | "children" | "href">) {
  return (
    <Link href={href} className={dkBtn(variant, size, className)} {...rest}>
      {children}
    </Link>
  );
}

/** The text link with the growing underline and the sliding arrow (mock-up html:99-105) */
export function TextLink({ href, onClick, children, className = "" }: { href?: string; onClick?: () => void; children: React.ReactNode; className?: string }) {
  const inner = (
    <>
      <span>{children}</span>
      <span className="dk-ar" aria-hidden>→</span>
    </>
  );
  return href ? (
    <Link href={href} className={`dk-link ${className}`}>{inner}</Link>
  ) : (
    <button type="button" onClick={onClick} className={`dk-link ${className}`}>{inner}</button>
  );
}
