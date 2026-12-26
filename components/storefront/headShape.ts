import type { StorefrontConfig } from "./config";

/* What the merchant's header is made of, in words the themes' CSS can ask for (data-sf-headshape on the store's root):
   - nav-button | nav-links | nav-pill, and for the links links-below | links-start (under a name in the middle, or beside it)
   - name-start | name-center | name-end; cart-icon | cart-text; search-icon | search-bar, and for the bar bar-middle | bar-cart
   - menu, lang, sticky, cover (over the cover's picture), bar (a bar colour of its own), ink (a words colour of its own)
   - and the whole shape in one word, "place:name:cart:search" ("below:center:icon:icon")
   A theme's CSS that puts a button at a place of its own, hides or redraws an icon or changes the order is drawn for the
   header the theme ships with, so it asks for that shape (`:where([data-sf-headshape~="below:center:icon:icon"] *)`, which adds
   no weight). In any other header the merchant builds, the buttons stay in the normal row. */
export function headShape({ nav, header, identity }: Pick<StorefrontConfig, "nav" | "header" | "identity">, wordCart: boolean): string {
  const name = identity.align ?? "start";
  /* with the name at a side the links are always beside it, whatever `place` says */
  const place = nav.style !== "links" ? nav.style : name === "center" && nav.place !== "start" ? "below" : "start";
  const search = (nav.searchLook ?? (nav.style === "button" && name !== "center" ? "bar" : "icon")) === "bar" ? "bar" : "icon";
  const cart = wordCart && nav.style === "links" ? "text" : "icon";
  return [
    `nav-${nav.style}`,
    nav.style === "links" && `links-${place}`,
    `name-${name}`,
    `cart-${cart}`,
    `search-${search}`,
    search === "bar" && `bar-${nav.searchPlace === "cart" || nav.style !== "button" ? "cart" : "middle"}`,
    header.showMenu && "menu",
    header.showLanguage && "lang",
    header.sticky && "sticky",
    header.overCover && "cover",
    header.background && "bar",
    header.text && "ink",
    [place, name, cart, search].join(":"),
  ].filter(Boolean).join(" ");
}
