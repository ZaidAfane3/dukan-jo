"use client";

/* How much of a product there is: two choices, "Limited quantity" (then the number of pieces is asked) or "Unlimited".
   A set number goes up to LIMITED_STOCK_MAX (999): more than that means "I don't run out" (owner, 14 Dec 2026), so the
   moment he types a bigger number the choice turns to Unlimited by itself, with a short note saying why. The server does
   the same with a save (server/storeOrders.ts bigStockUnlimited). Used in the product form and in the setup's first
   product. */

import { useState } from "react";
import { typedCount } from "./records";
import { LIMITED_STOCK_MAX } from "./safeOrder";

type Lang = "en" | "ar";

/** How many digits the box takes (anything above 999 turns to Unlimited anyway) */
export const QTY_DIGITS = 12;

const words = {
  en: {
    limited: "Limited quantity",
    limitedHint: "You have a set number of pieces",
    unlimited: "Unlimited",
    unlimitedHint: "You can always make or order more",
    quantity: "How many pieces do you have?",
    most: "Up to 999 pieces. More than that becomes unlimited.",
    madeUnlimited: "More than 999 pieces counts as unlimited, so it was set to unlimited.",
    /* a service, a file or a code is not counted in pieces */
    neutral: {
      limitedHint: "It can be ordered a set number of times",
      unlimitedHint: "It can be ordered any number of times",
      quantity: "How many times can it be ordered?",
      most: "Up to 999. More than that becomes unlimited.",
      madeUnlimited: "More than 999 counts as unlimited, so it was set to unlimited.",
    },
  },
  ar: {
    limited: "كمية محدودة",
    limitedHint: "لديك عدد معيّن من القطع",
    unlimited: "غير محدودة",
    unlimitedHint: "تستطيع دائمًا صنع المزيد أو طلبه",
    quantity: "كم قطعة لديك؟",
    most: "حتى 999 قطعة. أكثر من ذلك تصبح الكمية غير محدودة.",
    madeUnlimited: "أكثر من 999 قطعة تُعدّ كمية غير محدودة، لذلك صارت غير محدودة.",
    neutral: {
      limitedHint: "يمكن طلبه عددًا معيّنًا من المرات",
      unlimitedHint: "يمكن طلبه أي عدد من المرات",
      quantity: "كم مرة يمكن طلبه؟",
      most: "حتى 999. أكثر من ذلك يصبح غير محدود.",
      madeUnlimited: "أكثر من 999 يُعدّ بلا حد، لذلك صار غير محدود.",
    },
  },
};

export function StockChoice({
  lang,
  unlimited,
  quantity,
  onUnlimited,
  onQuantity,
  inputId,
  inputClass,
  error,
  required = false,
  neutral = false,
  unit,
  hint,
}: {
  lang: Lang;
  unlimited: boolean;
  /* only digits */
  quantity: string;
  onUnlimited: (on: boolean) => void;
  onQuantity: (digits: string) => void;
  inputId: string;
  /* the look of the page's other fields */
  inputClass: string;
  error?: string;
  required?: boolean;
  /* a service, a file or a code: asked how many times it can be ordered, not how many pieces there are */
  neutral?: boolean;
  /* the unit shown inside the box («قطعة» / "pcs") and the line under it (the product form's; not for a neutral kind) */
  unit?: string;
  hint?: string;
}) {
  const w = neutral ? { ...words[lang], ...words[lang].neutral } : words[lang];
  /* the choice turned to Unlimited by itself: the note under the cards says why, until he picks a choice himself */
  const [turned, setTurned] = useState(false);
  /* the mock-up's choice cards: the picked one tinted orange with an orange edge, no marks */
  // PARITY: use Pill (the gliding pill motion between the two choices)
  const choice = (on: boolean, title: string, hint: string) => (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      onClick={() => {
        setTurned(false);
        onUnlimited(title === w.unlimited);
      }}
      className={`grid gap-1 rounded-2xl border px-3.5 py-3 text-start transition-colors duration-300 ${on ? "border-primary bg-dk-tint shadow-[inset_0_0_0_1px_rgb(var(--primary))]" : "border-dk-line bg-white hover:border-dk-ink-2"}`}
    >
      <b className={`text-[13.5px] font-semibold leading-snug ${on ? "text-dk-brand-ink" : ""}`}>{title}</b>
      <small className="text-[11.5px] leading-relaxed text-dk-muted">{hint}</small>
    </button>
  );
  return (
    <div>
      <div role="radiogroup" className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {choice(!unlimited, w.limited, w.limitedHint)}
        {choice(unlimited, w.unlimited, w.unlimitedHint)}
      </div>
      {!unlimited && (
        <div className="mt-3.5">
          <label htmlFor={inputId} className="mb-[7px] block text-[13px] font-semibold">
            {w.quantity}
            {required && <span className="ms-1 text-primary" aria-hidden>*</span>}
          </label>
          {/* the unit inside the box, at its right edge (the number reads left to right) */}
          <span className="relative block" dir="ltr">
            <input
              id={inputId}
              dir="ltr"
              inputMode="numeric"
              value={quantity}
              onChange={(e) => {
                /* the number as it would be kept ("1.5" is 1, Arabic digits read as Latin), the same for both forms */
                const typed = typedCount(e.target.value.slice(0, QTY_DIGITS));
                setTurned(false);
                /* above 999 the product turns unlimited; only typing does it, so a product saved before this rule with
                   a bigger number opens as it is. The box keeps the number he had (back on Limited he finds it, not
                   the one that was too big) */
                if (Number(typed) > LIMITED_STOCK_MAX) {
                  onUnlimited(true);
                  setTurned(true);
                  return;
                }
                onQuantity(typed);
              }}
              maxLength={QTY_DIGITS}
              aria-required={required}
              aria-invalid={!!error}
              className={`${inputClass} h-11 text-start ${unit && !neutral ? "pe-14" : ""}`}
            />
            {unit && !neutral && <i aria-hidden className="pointer-events-none absolute end-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold not-italic text-dk-muted">{unit}</i>}
          </span>
          {hint && !neutral && <p className="mt-1 text-[12.5px] leading-relaxed text-dk-muted">{hint}</p>}
          <p className="mt-1 text-[12.5px] leading-relaxed text-dk-muted">{w.most}</p>
          {error && <p role="alert" className="mt-1.5 text-[12.5px] text-dk-bad">{error}</p>}
        </div>
      )}
      {/* it tells him his number was changed: in the red of the field errors (--dk-bad), not the brand brown (owner, 15 Dec) */}
      {unlimited && turned && <p role="status" className="mt-2.5 text-[12.5px] leading-relaxed text-dk-bad">{w.madeUnlimited}</p>}
    </div>
  );
}
