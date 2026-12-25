/* When the cart opens and closes, as what, and at which step: the one place that says it (StorefrontTheme sends a move,
   Cart.tsx follows `turn` and `start`). "Buy it now" is the checkout of one product; the basket is never touched by it.

   A design with a cart page (config cart.page; "side first": theme.fx cartFoot shows a side panel before the page)

   the shopper                                         cart closed            on the page: cart, details   on the page: "Buy it now"
   ------------------------------------------------    -------------------    -------------------------    ------------------------------
   presses the header's cart button                    the products (*)       the products                 the basket's products, as a page
   adds a product that opens the cart                  the products (*)       -                            -
   presses "View cart" on the added card               the products, a page   -                            -
   presses "Checkout" on the added card                his details, a page    -                            -
   presses "Buy it now"                                its own details        -                            -
   opens a reminder's link                             the products (*)       -                            -
   opens a product, a category, a page, his account,
     search results or a part of the home page         stays closed           closes: what opened shows    closes: what opened shows
   changes the language, types in the search, opens
     the menu or a dropdown, opens a link in a new tab  stays closed          stays, at the same step      stays, the order kept
   goes Back / Forward                                 Forward: the products  closes, the page under it    closes, the page under it
   presses Escape, "Home", "Continue shopping"         stays closed           closes                       closes
   (*) in a side panel first in a "side first" design; there "View cart" and "Checkout" turn it into the page

   What was typed in the checkout stays whatever closes the cart (Cart.tsx keeps the form), and a thank-you not seen yet
   shows before anything else. Every other design keeps its cart over the whole store, header included: only its own
   buttons and Escape close it, and it opens again at the step it was left on. */

export type CartNow = {
  open: boolean;
  /* drawn as the page although the design shows a side panel first */
  wide: boolean;
  /* "Buy it now": the one product bought now (basketKeys.ts key: how many). null: the cart is the basket */
  quick: Record<string, number> | null;
  /* the step it opens at, set again on every `turn` */
  start: "cart" | "details";
  turn: number;
};
/* `page`: the design has a cart page. `side`: it shows the side panel first */
export type CartKind = { page: boolean; side: boolean };
export type CartMove =
  /* header: its cart button. added: a product just added opens it. view, checkout: the added card's (or box's) two
     buttons. link: a reminder's link. history: Back or Forward came to the cart page's own place */
  | { to: "open"; from: "header" | "added" | "view" | "checkout" | "link" | "history" }
  | { to: "buy"; item: Record<string, number> }
  /* the side panel's "View cart" and "Checkout" */
  | { to: "widen" }
  /* the cart's own buttons, a press beside it and Escape */
  | { to: "close" }
  /* something of the store opened under the cart page */
  | { to: "away" };

export const cartClosed: CartNow = { open: false, wide: false, quick: null, start: "cart", turn: 0 };

/** The cart is drawn as a page under the header now (closed: how it would be drawn) */
export const cartIsPage = (now: Pick<CartNow, "wide" | "quick">, kind: CartKind): boolean => kind.page && (!kind.side || now.wide || !!now.quick);

export function cartMove(now: CartNow, move: CartMove, kind: CartKind): CartNow {
  const onPage = now.open && cartIsPage(now, kind);
  switch (move.to) {
    case "open":
      return {
        open: true,
        /* already on the page, it stays a page */
        wide: kind.page && (onPage || move.from === "view" || move.from === "checkout" || move.from === "history"),
        /* a cart over the whole store: its header button can't be pressed while "Buy it now" is open */
        quick: !kind.page && move.from === "header" ? now.quick : null,
        start: move.from === "checkout" ? "details" : "cart",
        turn: now.turn + 1,
      };
    case "buy":
      return { ...now, open: true, quick: move.item };
    case "widen":
      return { ...now, wide: true };
    case "close":
      return { ...cartClosed, turn: now.turn };
    case "away":
      return onPage ? { ...cartClosed, turn: now.turn } : now;
  }
}
