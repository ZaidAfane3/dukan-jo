import type { Lang } from "../content";

/* Real screenshots of the merchant's dashboard for the landing page's story (public/landing/shots/story-*): its Products and
   Orders pages with their rows, counts and store name left out, and where those were, so StoryDash.tsx draws the visitor's
   own in the same places. Numbers are pixels of the page as it was captured (`w` x `h`), from its left and top. When
   either page's look changes, take both pictures again and measure them again. */

type Box = readonly [left: number, top: number, width: number, height: number];
export type ProductsShot = { avatar: Box; count: Box; row: Box };
export type OrdersShot = { avatar: Box; name: Box; bell: Box; cols: readonly number[]; top: number };

export const PRODUCTS_PAGE = { w: 820, h: 720, widths: [800, 1200, 1600] };
export const PRODUCTS_SHOT: Record<Lang, ProductsShot> = {
  ar: { avatar: [59.3, 15.3, 30, 30], count: [240.5, 312.4, 29.1, 19], row: [44.5, 408.9, 731, 84] },
  en: { avatar: [730.8, 15.3, 30, 30], count: [535.4, 362.4, 29.1, 19], row: [44.5, 458.9, 731, 84] },
};

export const ORDERS_PAGE = { w: 1180, h: 740, widths: [800, 1200, 1600, 2000] };
/** `cols`: the left of each column (new, awaiting review, preparing, out for delivery, delivered); `top`: theirs */
export const ORDERS_SHOT: Record<Lang, OrdersShot> = {
  ar: { avatar: [132.1, 15.3, 30, 30], name: [57, 19.8, 69, 20.8], bell: [170.9, 7.9, 18.8, 18.8], cols: [718.3, 548.1, 377.9, 207.7, 37.5], top: 232.5 },
  en: { avatar: [989.3, 15.3, 30, 30], name: [1027.3, 19.8, 96, 20.8], bell: [961.8, 7.9, 18.8, 18.8], cols: [305.5, 475.7, 645.9, 816.1, 986.3], top: 277.4 },
};
/** A column's width, and a card's place in it */
export const COL_W = 156.2;
export const CARD = { x: 12, y: 56, w: 132.2, h: 93, step: 101 };
