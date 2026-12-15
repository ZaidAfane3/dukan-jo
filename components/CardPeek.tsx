"use client";

import type { Lang } from "./content";
import { focusStyle, type Focus } from "./FocusPicker";
import { moneyText } from "./moneyText";
import { productsCopy } from "./productsContent";
import { noPhotoHue, ProductPhoto } from "./storefront/NoPhoto";

/* The product form's «كيف يظهر في المتجر؟» / "How does it look in the store?" section (the mock-up, 13 Dec 2026): the
   store's product card, always in view and filled with what he types: the first picture with its focus, the label on it,
   the first category («أخرى» without one), the name, the price (the sale price with the old one crossed out) and «أضف إلى
   السلة». Under it one line says so, and when the short description is filled, that it shows on the product page only.
   (Until 13 Dec this was a small "!" beside each field, pointed at to see the card.) */
export function CardPreview({ lang, values }: { lang: Lang; values: { name: string; notes: string; badge: string; category: string; price: string; sale: string; photo?: string; focus?: Focus; /* the product being edited (its placeholder's colour) */ id?: number } }) {
  const p = productsCopy[lang];
  const price = values.price.trim() === "" ? null : Number(values.price);
  const sale = values.sale.trim() === "" ? null : Number(values.sale);
  const amount = (n: number) => (
    <span className="font-semibold">
      {moneyText(n)} <small className="text-[10.5px] font-medium text-[#6e5f52]">{p.currency}</small>
    </span>
  );
  return (
    <div className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-[18px] rounded-[20px] bg-[#f6f2ec] p-4 max-sm:grid-cols-1 max-sm:justify-items-center">
      <div className="grid w-[186px] overflow-hidden rounded-[18px] bg-white pb-3 shadow-[0_10px_30px_-14px_rgba(27,18,12,.3)]">
        <span className="relative block aspect-[3/4] overflow-hidden bg-[#ebe4da]">
          {/* no picture yet: the store's own placeholder, as the card will really show it */}
          <ProductPhoto src={values.photo} hue={noPhotoHue(values.id)} className="h-full w-full" imgStyle={focusStyle(values.focus)} />
          {values.badge.trim() && <em className="absolute start-2.5 top-2.5 rounded-full bg-[#e67726] px-[9px] py-[5px] text-[10.5px] font-semibold not-italic leading-none text-white">{values.badge.trim()}</em>}
        </span>
        <span className="px-3 pt-2.5 text-[10.5px] text-[#6e5f52]">{values.category.trim() || p.otherCategory}</span>
        <b dir="auto" className="break-words px-3 pt-0.5 text-[13.5px] font-semibold leading-snug">{values.name.trim() || p.untitled}</b>
        <span className="px-3 pt-1 text-[13.5px]">
          {price === null || Number.isNaN(price) ? (
            <span className="text-xs text-[#6e5f52]">{p.noPrice}</span>
          ) : sale !== null && !Number.isNaN(sale) ? (
            <>
              {amount(sale)} <s className="ms-1 text-xs text-[#6e5f52] [text-decoration-thickness:1.5px]">{moneyText(price)}</s>
            </>
          ) : (
            amount(price)
          )}
        </span>
        <span className="mx-3 mt-2.5 rounded-full bg-[#1b120c] py-[7px] text-center text-[11.5px] font-semibold text-[#f8f5ef]">{p.addToCart}</span>
      </div>
      <p className="mt-1 text-[12.5px] leading-relaxed text-[#6e5f52]">
        <b className="font-semibold">{p.peekTitle}.</b> {values.notes.trim() ? `${p.notes}: ${p.pageOnly}` : ""}
      </p>
    </div>
  );
}
