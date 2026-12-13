"use client";

/* How much of a product there is: two choices, "Limited quantity" (then the number of pieces is asked) or "Unlimited".
   A very big number (999 or more) is usually a mistake or means "I never run out", so he is asked once whether it is right
   or should be unlimited. Used in the product form and in the setup's first product. */

type Lang = "en" | "ar";

/** From this many pieces he is asked whether the number is right */
export const BIG_STOCK = 999;
/** The most pieces a product can have (the same limit the server keeps, components/safeAccount.ts) */
export const STOCK_MAX = 9_999_999;
/** How many digits the box takes: more than the most that can be saved (7), so a longer number is shown as he typed it
    with "the most you can enter" under it, never cut down to another number without a word */
export const QTY_DIGITS = 12;
/** True when the number is above what can be saved */
export const stockOverMax = (unlimited: boolean, quantity: string) => !unlimited && Number(quantity) > STOCK_MAX;

/** True while a big quantity has not been confirmed: the form should not save yet */
export const stockNeedsAnswer = (unlimited: boolean, quantity: string, okFor: string) => !unlimited && Number(quantity) >= BIG_STOCK && okFor !== quantity;

const words = {
  en: {
    limited: "Limited quantity",
    limitedHint: "You have a set number of pieces",
    unlimited: "Unlimited",
    unlimitedHint: "You can always make or order more",
    quantity: "How many pieces do you have?",
    big: (n: string) => `${Number(n).toLocaleString("en")} pieces is a lot. Is this number right, or do you never run out?`,
    keep: "Yes, the number is right",
    makeUnlimited: "Make it unlimited",
    confirmed: "Number confirmed",
    over: "The most you can enter is 9,999,999 pieces. If you never run out, make it unlimited.",
    /* a service, a file or a code is not counted in pieces */
    neutral: {
      limitedHint: "It can be ordered a set number of times",
      unlimitedHint: "It can be ordered any number of times",
      quantity: "How many times can it be ordered?",
      big: (n: string) => `${Number(n).toLocaleString("en")} is a lot. Is this number right, or is there no limit?`,
      over: "The most you can enter is 9,999,999. If there is no limit, make it unlimited.",
    },
  },
  ar: {
    limited: "كمية محدودة",
    limitedHint: "لديك عدد معيّن من القطع",
    unlimited: "غير محدودة",
    unlimitedHint: "تستطيع دائمًا صنع المزيد أو طلبه",
    quantity: "كم قطعة لديك؟",
    big: (n: string) => `${Number(n).toLocaleString("en")} قطعة كمية كبيرة. هل هذا الرقم صحيح، أم أن المنتج لا ينفد؟`,
    keep: "نعم، الرقم صحيح",
    makeUnlimited: "اجعلها غير محدودة",
    confirmed: "تم تأكيد الكمية",
    over: "أكبر عدد يمكنك إدخاله 9,999,999 قطعة. إن كان المنتج لا ينفد فاجعله غير محدود.",
    neutral: {
      limitedHint: "يمكن طلبه عددًا معيّنًا من المرات",
      unlimitedHint: "يمكن طلبه أي عدد من المرات",
      quantity: "كم مرة يمكن طلبه؟",
      big: (n: string) => `${Number(n).toLocaleString("en")} عدد كبير. هل هذا الرقم صحيح، أم أنه بلا حد؟`,
      over: "أكبر عدد يمكنك إدخاله 9,999,999. إن لم يكن له حد فاجعله غير محدود.",
    },
  },
};

export function StockChoice({
  lang,
  unlimited,
  quantity,
  okFor,
  onUnlimited,
  onQuantity,
  onConfirm,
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
  /* the big quantity he said is right */
  okFor: string;
  onUnlimited: (on: boolean) => void;
  onQuantity: (digits: string) => void;
  onConfirm: (quantity: string) => void;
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
  /* above the limit only that is said (one note, not the "is this right?" question too, which could not be saved) */
  const over = stockOverMax(unlimited, quantity);
  const ask = !over && stockNeedsAnswer(unlimited, quantity, okFor);
  /* the mock-up's choice cards: the picked one tinted orange with an orange edge, no marks */
  // PARITY: use Pill (the gliding pill motion between the two choices)
  const choice = (on: boolean, title: string, hint: string) => (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      onClick={() => onUnlimited(title === w.unlimited)}
      className={`grid gap-1 rounded-2xl border px-3.5 py-3 text-start transition-colors duration-300 ${on ? "border-[#e67726] bg-[#fdebdc] shadow-[inset_0_0_0_1px_#e67726]" : "border-[#ebe4da] bg-white hover:border-[#34251a]"}`}
    >
      <b className={`text-[13.5px] font-semibold leading-snug ${on ? "text-[#8f4512]" : ""}`}>{title}</b>
      <small className="text-[11.5px] leading-relaxed text-[#6e5f52]">{hint}</small>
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
            {required && <span className="ms-1 text-[#e67726]" aria-hidden>*</span>}
          </label>
          {/* the unit inside the box, at its right edge (the number reads left to right) */}
          <span className="relative block" dir="ltr">
            <input
              id={inputId}
              dir="ltr"
              inputMode="numeric"
              value={quantity}
              onChange={(e) => onQuantity(e.target.value.slice(0, QTY_DIGITS))}
              maxLength={QTY_DIGITS}
              aria-required={required}
              aria-invalid={!!error || ask || over}
              className={`${inputClass} h-11 text-start ${unit && !neutral ? "pe-14" : ""}`}
            />
            {unit && !neutral && <i aria-hidden className="pointer-events-none absolute end-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold not-italic text-[#6e5f52]">{unit}</i>}
          </span>
          {hint && !neutral && <p className="mt-1 text-[12.5px] leading-relaxed text-[#6e5f52]">{hint}</p>}
          {/* the box below says what is wrong with a number that is too big or needs a "yes": no second message here */}
          {error && !over && !ask && <p role="alert" className="mt-1.5 text-[12.5px] text-[#c0362c]">{error}</p>}
        </div>
      )}
      {over && (
        <div role="alert" className="mt-2.5 rounded-[14px] bg-[#fbe6e4] px-3.5 py-3">
          <p className="mb-2.5 text-[12.5px] text-[#c0362c]">{w.over}</p>
          <button type="button" onClick={() => onUnlimited(true)} className="rounded-full border border-[#ebe4da] bg-white px-3 py-1.5 text-xs font-semibold transition hover:border-[#34251a]">{w.makeUnlimited}</button>
        </div>
      )}
      {ask && (
        <div role="alert" className="mt-2.5 rounded-[14px] bg-[#fff4d6] px-3.5 py-3">
          <p className="mb-2.5 text-[12.5px] text-[#8a6100]">{w.big(quantity)}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => onConfirm(quantity)} className="rounded-full border border-[#ebe4da] bg-white px-3 py-1.5 text-xs font-semibold transition hover:border-[#34251a]">{w.keep}</button>
            <button type="button" onClick={() => onUnlimited(true)} className="rounded-full border border-[#ebe4da] bg-white px-3 py-1.5 text-xs font-semibold transition hover:border-[#34251a]">{w.makeUnlimited}</button>
          </div>
        </div>
      )}
      {!unlimited && okFor === quantity && Number(quantity) >= BIG_STOCK && <p className="mt-2 text-[12.5px] text-[#1f7a4d]">✓ {w.confirmed}</p>}
    </div>
  );
}
