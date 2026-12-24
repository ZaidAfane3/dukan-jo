"use client";

import { useEffect, useState } from "react";
import type { Lang } from "./content";
import { focusStyle, type Focus } from "./pictureFocus";
import { moneyText } from "./moneyText";
import { productsCopy } from "./productsContent";
import { noPhotoHue, ProductPhoto, StoreToneContext } from "./storefront/NoPhoto";
import { loadConfig } from "./storefront/storage";
import { lightPage } from "./storefront/lightPage";
import { legibleOn } from "./storefront/footerColors";
import { useKind } from "./store/memory";
import { Jod } from "./Jod";

/* The colours of his store (its design's, as StorefrontTheme sets them: --sf-primary, --sf-bg, --sf-text), so the card's
   picture without a photo is the one his store really draws (NoPhoto StoreToneContext), never another brand's colour.
   Read in the browser once the page is there; Bastah's starting store colours until then. */
function useStoreColours(): React.CSSProperties {
  const [c, setC] = useState({ primary: "#ae72ff", bg: "#f5f4f6", text: "#1f0433" });
  const setup = useKind("setup");
  const design = useKind("design").value.config;
  useEffect(() => {
    if (setup.state === "loading") return;
    try {
      const d = lightPage(loadConfig());
      const bg = d.theme.background || "#f5f4f6";
      setC({ primary: d.theme.primary || setup.value.color, bg, text: legibleOn(d.theme.text, bg) });
    } catch {
      /* storage blocked: the starting colours */
    }
  }, [setup, design]);
  return { "--sf-primary": c.primary, "--sf-bg": c.bg, "--sf-text": c.text } as React.CSSProperties;
}

/* The product form's «كيف يظهر في المتجر؟» / "How does it look in the store?" section (the mock-up, 13 Dec 2026): the
   store's product card, always in view and filled with what he types: the first picture with its focus, the label on it,
   the first category («أخرى» without one), the name, the price (the sale price with the old one crossed out) and «أضف إلى
   السلة». Under it one line says so, and when the short description is filled, that it shows on the product page only.
   (Until 13 Dec this was a small "!" beside each field, pointed at to see the card.) */
export function CardPreview({ lang, values }: { lang: Lang; values: { name: string; notes: string; badge: string; category: string; price: string; sale: string; photo?: string; focus?: Focus; /* the product being edited (its placeholder's colour) */ id?: number } }) {
  const p = productsCopy[lang];
  const colours = useStoreColours();
  /* his store's «سطر قصير تحت الاسم» / "Short line under the name" card switch: the short description shows on this card too */
  const [short, setShort] = useState(false);
  const design = useKind("design").value.config;
  useEffect(() => {
    try {
      setShort(loadConfig().cards.showShort === true);
    } catch {
      /* storage blocked: off, as a new store has it */
    }
  }, [design]);
  const price = values.price.trim() === "" ? null : Number(values.price);
  const sale = values.sale.trim() === "" ? null : Number(values.sale);
  const amount = (n: number) => (
    <Jod n={n} lang={lang} className="font-semibold" curClass="text-[10.5px] font-medium text-dk-muted" />
  );
  return (
    <div className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-[18px] rounded-[20px] bg-dk-soft p-4 max-sm:grid-cols-1 max-sm:justify-items-center">
      <div className="grid w-[186px] overflow-hidden rounded-[18px] bg-white pb-3 shadow-[0_10px_30px_-14px_rgb(var(--dark)/.3)]">
        <span className="relative block aspect-[3/4] overflow-hidden bg-dk-line">
          {/* no picture yet: the store's own placeholder, as the card will really show it */}
          <span className="block h-full w-full" style={colours}>
            <StoreToneContext.Provider value={true}>
              <ProductPhoto src={values.photo} hue={noPhotoHue(values.id)} className="h-full w-full" imgStyle={focusStyle(values.focus)} />
            </StoreToneContext.Provider>
          </span>
          {values.badge.trim() && <em className="absolute start-2.5 top-2.5 rounded-full bg-brand px-[9px] py-[5px] text-[10.5px] font-semibold not-italic leading-none text-onink">{values.badge.trim()}</em>}
        </span>
        <span className="px-3 pt-2.5 text-[10.5px] text-dk-muted">{values.category.trim() || p.otherCategory}</span>
        <b dir="auto" className="break-words px-3 pt-0.5 text-[13.5px] font-semibold leading-snug">{values.name.trim() || p.untitled}</b>
        {short && values.notes.trim() && <span dir="auto" className="line-clamp-1 px-3 pt-0.5 text-[11px] text-dk-muted">{values.notes.trim()}</span>}
        <span className="px-3 pt-1 text-[13.5px]">
          {price === null || Number.isNaN(price) ? (
            <span className="text-xs text-dk-muted">{p.noPrice}</span>
          ) : sale !== null && !Number.isNaN(sale) ? (
            <>
              {amount(sale)} <s className="ms-1 text-xs text-dk-muted [text-decoration-thickness:1.5px]">{moneyText(price)}</s>
            </>
          ) : (
            amount(price)
          )}
        </span>
        <span className="mx-3 mt-2.5 rounded-full bg-dk-ink py-[7px] text-center text-[11.5px] font-semibold text-white">{p.addToCart}</span>
      </div>
      <p className="mt-1 text-[12.5px] leading-relaxed text-dk-muted">
        <b className="font-semibold">{p.peekTitle}.</b> {values.notes.trim() && !short ? `${p.notes}: ${p.pageOnly}` : ""}
      </p>
    </div>
  );
}
