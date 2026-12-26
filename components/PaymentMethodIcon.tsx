/* A way to pay, the same everywhere one is shown: the dashboard, the stores, Diwan, invoices (owner, 22 Dec 2026: "we
   always show the logos for the payment method", everywhere, with no box around them). CliQ, a card (Visa) and Apple Pay
   are their logo alone, named for screen readers; cash and a bank transfer have no logo, so they are two-tone drawings
   (CLAUDE.md, Icons: a 1.5 outline in --icon-line over one --icon-tint shape, nothing behind) with their words beside them.
   - PaymentMark: the way as it is read or picked (its logo, or its drawing and words). Use this one.
   - PaymentMethodIcon: only the mark, in a slot of the same width for each, where the words are placed apart (the
     checkout's cards).
   The logos are dark letters: on a dark or coloured surface they need a white tile behind them (the store's footer,
   storefront/StorefrontTheme.tsx). */

export type PaymentMethod = "cliq" | "card" | "apple" | "cod" | "cash" | "bank";

/* each logo's height beside the drawings' (Visa is wider, so a little lower: they look the same size) */
const LOGOS: Partial<Record<PaymentMethod, { src: string; h: number }>> = {
  cliq: { src: "/logos/cliq-tight.png", h: 0.75 },
  card: { src: "/logos/visa.png", h: 0.58 },
  apple: { src: "/logos/applepay.png", h: 0.72 },
};

/** Whether the way is shown by its logo alone (its words are then only for screen readers) */
export const hasPayLogo = (method: PaymentMethod) => !!LOGOS[method];

const TWO_TONE: Record<"cash" | "bank", { tint: string; line: string }> = {
  /* a banknote with another behind it */
  cash: {
    tint: "M2.5 9.5A1.5 1.5 0 0 1 4 8h13a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 17 19H4a1.5 1.5 0 0 1-1.5-1.5Z",
    line: "M2.5 9.5A1.5 1.5 0 0 1 4 8h13a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 17 19H4a1.5 1.5 0 0 1-1.5-1.5ZM12.7 13.5a2.2 2.2 0 1 1-4.4 0a2.2 2.2 0 1 1 4.4 0ZM5.5 5h14A1.5 1.5 0 0 1 21 6.5V15",
  },
  /* a bank: its roof and columns */
  bank: {
    tint: "M3 9.5 12 4l9 5.5Z",
    line: "M3 9.5 12 4l9 5.5ZM5 10v7M9.5 10v7M14.5 10v7M19 10v7M3 20h18",
  },
};

function Mark({ method, size }: { method: PaymentMethod; size: number }) {
  const logo = LOGOS[method];
  if (logo)
    // eslint-disable-next-line @next/next/no-img-element -- a small fixed logo from public/logos
    return <img src={logo.src} alt="" className="block max-w-none shrink-0" style={{ height: Math.round(size * logo.h), width: "auto" }} />;
  const draw = TWO_TONE[method === "bank" ? "bank" : "cash"];
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="var(--icon-line)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="block shrink-0">
      <path d={draw.tint} fill="var(--icon-tint)" stroke="none" />
      <path d={draw.line} />
    </svg>
  );
}

/** Only the mark, unseen by screen readers. `size`: the drawing's size in px (22 beside a row's name, the icon rule's 20
    to 22); a logo is drawn a little lower than that, as wide as it needs. "cod" and "cash" are the same. */
export function PaymentMethodIcon({ method, size = 22, className = "" }: { method: PaymentMethod; size?: number; className?: string }) {
  return (
    <span aria-hidden="true" className={`grid shrink-0 place-items-center ${className}`} style={{ height: size, width: Math.round(size * 1.82) }}>
      <Mark method={method} size={size} />
    </span>
  );
}

/** A way to pay as it is read or picked: its logo alone (`name` for screen readers and on hover), or the drawing with
    `name` beside it when it has no logo. `short`: the words written there where the room is small (an order's card);
    screen readers and hover still get `name`. */
export function PaymentMark({ method, name, short, size = 20, className = "" }: { method: PaymentMethod; name: string; short?: string; size?: number; className?: string }) {
  const logo = hasPayLogo(method);
  const hidden = logo || !!short;
  return (
    <span className={`inline-flex items-center gap-[0.45em] whitespace-nowrap align-middle ${className}`} style={{ minHeight: size }} title={hidden ? name : undefined}>
      <span aria-hidden="true" className="inline-flex shrink-0">
        <Mark method={method} size={size} />
      </span>
      <span className={hidden ? "sr-only" : undefined}>{name}</span>
      {!logo && short && <span aria-hidden="true">{short}</span>}
    </span>
  );
}
