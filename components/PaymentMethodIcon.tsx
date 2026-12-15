/* A way to pay's mark, the same everywhere a list of ways to pay is shown (the merchant's switches in Delivery.tsx
   PaysPicker, used by settings and the setup's shipping step; the customer's choice at checkout). Owner, 15 Dec: "use the
   icons, it's more professional". CliQ shows its own logo; cash on delivery and card have no brand of their own, so they
   are two-tone drawings (CLAUDE.md, Icons: a 1.5 outline in --icon-line over one --icon-tint shape, nothing behind).
   Every mark sits in a slot of the same width, so the names beside them line up. */

export type PaymentMethod = "cliq" | "cod" | "cash" | "card";

const TWO_TONE: Record<"cash" | "card", { tint: string; line: string }> = {
  /* a banknote with another behind it */
  cash: {
    tint: "M2.5 9.5A1.5 1.5 0 0 1 4 8h13a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 17 19H4a1.5 1.5 0 0 1-1.5-1.5Z",
    line: "M2.5 9.5A1.5 1.5 0 0 1 4 8h13a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 17 19H4a1.5 1.5 0 0 1-1.5-1.5ZM12.7 13.5a2.2 2.2 0 1 1-4.4 0a2.2 2.2 0 1 1 4.4 0ZM5.5 5h14A1.5 1.5 0 0 1 21 6.5V15",
  },
  /* a bank card: its stripe and a short line */
  card: {
    tint: "M2.5 6.5A1.5 1.5 0 0 1 4 5h16a1.5 1.5 0 0 1 1.5 1.5v11A1.5 1.5 0 0 1 20 19H4a1.5 1.5 0 0 1-1.5-1.5Z",
    line: "M2.5 6.5A1.5 1.5 0 0 1 4 5h16a1.5 1.5 0 0 1 1.5 1.5v11A1.5 1.5 0 0 1 20 19H4a1.5 1.5 0 0 1-1.5-1.5ZM2.5 9.5h19M6 15h4",
  },
};

/** `method`: "cliq", "cod" (or "cash", the same: cash on delivery) or "card". `size`: the drawing's size in px (22 beside
    a row's name, the icon rule's 20 to 22); the CliQ logo is drawn a little lower than that, as wide as it needs. */
export function PaymentMethodIcon({ method, size = 22, className = "" }: { method: PaymentMethod; size?: number; className?: string }) {
  const draw = method === "cliq" ? null : TWO_TONE[method === "card" ? "card" : "cash"];
  return (
    <span aria-hidden="true" className={`grid shrink-0 place-items-center ${className}`} style={{ height: size, width: Math.round(size * 1.82) }}>
      {draw ? (
        <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="var(--icon-line)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d={draw.tint} fill="var(--icon-tint)" stroke="none" />
          <path d={draw.line} />
        </svg>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src="/logos/cliq-tight.png" alt="" style={{ height: Math.round(size * 0.73), width: "auto" }} />
      )}
    </span>
  );
}
