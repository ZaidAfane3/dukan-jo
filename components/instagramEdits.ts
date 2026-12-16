/* «استيراد من إنستغرام»: what the merchant changed on a post's product in the review step before importing it
   (components/InstagramImport.tsx, owner 16 Dec 2026: "he press on each and it shows as a big product to edit them").
   Shared by the page (which sends it, and applies it itself without an account) and the server (app/api/instagram/import,
   server/instagram.ts), which checks it here and then makes the product through records.ts cleanProduct, the same rules
   as every saved product. No React and no browser APIs. */

import { MAX_COUNT, money, PRODUCT_MAX, productCategories } from "./records";
import { LIMITED_STOCK_MAX } from "./safeOrder";
import { cleanLine, cleanLines, visibleLength } from "./safe";

/** The stock an imported product starts with (owner, 16 Dec 2026: "by default the quantity should be 100"): the review's
    starting quantity, the server's import (server/instagram.ts) and the import without an account */
export const IMPORTED_QUANTITY = 100;

/** The most pictures a product has (records.ts cleanProduct keeps 6) */
export const EDIT_PICTURES = 6;

/** One post's product as he set it in the review. `pictures`: which of the post's pictures, in his order (each the
    place of a picture in the post: 0 its first), the first the main one; the pictures themselves are fetched from
    Instagram only at the import. */
export type ImportEdit = {
  name: string;
  price: number | null;
  sale: number | null;
  quantity: number;
  unlimited: boolean;
  description: string;
  categories: string[];
  pictures: number[];
};

/** A list of picture places as sent: whole numbers from 0 to 5, each once, at most 6 (anything else left out) */
export function pictureOrder(v: unknown): number[] {
  if (!Array.isArray(v)) return [];
  const out: number[] = [];
  for (const i of v) if (Number.isInteger(i) && i >= 0 && i < EDIT_PICTURES && !out.includes(i)) out.push(i);
  return out;
}

/** The post's pictures he kept, in his order; none of them there (the post changed since): all of the post's */
export function pickPictures<T>(list: T[], order: number[] | undefined): T[] {
  const got = (order ?? []).filter((i) => i < list.length).map((i) => list[i]);
  return got.length ? got : list;
}

/** An edit as it came from the page, its fields cleaned as a saved product's are; null when it is not one (a field
    missing or of the wrong kind). A price or sale that is not an amount is none; more than LIMITED_STOCK_MAX pieces is
    unlimited, as the product form and a save do (StockChoice.tsx, server/storeOrders.ts bigStockUnlimited). */
export function cleanImportEdit(x: unknown): ImportEdit | null {
  if (!x || typeof x !== "object" || Array.isArray(x)) return null;
  const o = x as Record<string, unknown>;
  if (typeof o.name !== "string" || typeof o.description !== "string" || !Array.isArray(o.categories) || !Array.isArray(o.pictures)) return null;
  if (typeof o.quantity !== "number" || !Number.isFinite(o.quantity)) return null;
  const amount = (v: unknown) => (v === null || v === undefined || v === "" ? null : money(v));
  const quantity = Math.max(0, Math.min(MAX_COUNT, Math.floor(o.quantity)));
  return {
    name: cleanLine(o.name, PRODUCT_MAX.name),
    price: amount(o.price),
    sale: amount(o.sale),
    quantity,
    unlimited: o.unlimited === true || quantity > LIMITED_STOCK_MAX,
    description: cleanLines(o.description, PRODUCT_MAX.description),
    categories: productCategories({ categories: o.categories }),
    pictures: pictureOrder(o.pictures),
  };
}

/** The product fields an edit gives (the rest as an imported product starts). A name too short to be one keeps the
    caption's; a sale not below the price is no sale (cleanProduct says the same). */
export function editedFields(e: ImportEdit, captionName: string) {
  return {
    name: visibleLength(e.name) >= 2 ? e.name : captionName,
    price: e.price,
    sale: e.sale !== null && e.price !== null && e.sale < e.price ? e.sale : null,
    description: e.description,
    categories: e.categories,
    category: e.categories[0] ?? "",
    quantity: e.quantity,
    unlimited: e.unlimited,
  };
}
