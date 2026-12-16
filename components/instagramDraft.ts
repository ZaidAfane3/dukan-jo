/* «استيراد من إنستغرام»: the review's draft (owner, 16 Dec 2026: "when he imports he can draft the import and get back
   to his updates"). The products he is about to import, with his changes, kept in this browser as he makes them, so he
   can close the pop-up or leave the page and later open «استيراد من إنستغرام» again and go on («أكمل المسودة»).

   Kept as the store's other drafts are (the design's «seen-design-draft»): one "seen-" key in this browser. For a
   signed-in merchant the browser keeps it under his account and also saves it with his store's data on the server
   (demoSandbox.ts installAccounts, serverSync.ts), so it is his alone and follows him to another device; without an
   account ("Continue without an account") it stays in this browser under its own name, sent nowhere; the platform
   tour keeps none. Nothing of it reaches Instagram or his products until he presses «استيراد».

   The pictures stay as the post's picture addresses on Instagram's servers (`urls`) and which of them he kept, in his
   order (`order`: each a place in the post). Those addresses stop working after a while (a few days): whenever his
   posts are read again (each time the pop-up opens while connected) a draft post takes the fresh addresses, and the
   import never uses them, as the server reads the post again and fetches only the pictures he kept, in his order
   (server/instagram.ts pickPictures). A picture whose old address no longer shows is drawn as the empty picture until
   then. */

import { amountText } from "./productFields";
import { EDIT_PICTURES, IMPORTED_QUANTITY, pictureOrder, type ImportEdit } from "./instagramEdits";
import { INSTAGRAM_ID, PRODUCT_MAX, money } from "./records";
import { cleanLine, cleanLines } from "./safe";

/** A post as the list gives it (app/api/instagram/posts, app/api/instagram/guest) */
export type Post = { id: string; thumb: string; urls: string[]; type: string; pictures: number; at: number; link: string; name: string; description: string; price: number | null; imported: boolean };

/** One product in the review, as the fields show it (typed amounts are strings, as in the product form) */
export type DraftItem = {
  id: string;
  urls: string[];
  order: number[];
  type: string;
  name: string;
  price: string;
  sale: string;
  quantity: string;
  unlimited: boolean;
  description: string;
  categories: string[];
  /* he saved it in the big editor at least once */
  edited: boolean;
};

/** The draft's key: the signed-in account's own (the browser scopes it to the account), or the guest's */
export const DRAFT_KEY = "seen-ig-draft";

/** A post as it starts in the review: what its caption gives, every picture in the post's order, 100 pieces */
export function itemOf(p: Post): DraftItem {
  const urls = (p.urls?.length ? p.urls : [p.thumb]).filter(Boolean).slice(0, EDIT_PICTURES);
  return {
    id: p.id,
    urls,
    order: urls.map((_, i) => i),
    type: p.type,
    name: p.name,
    price: amountText(p.price),
    sale: "",
    quantity: String(IMPORTED_QUANTITY),
    unlimited: false,
    description: p.description ?? "",
    categories: [],
    edited: false,
  };
}

/** A draft product read back from storage, checked again (it can be old or changed by hand); null when it is not one */
function cleanItem(x: unknown): DraftItem | null {
  if (!x || typeof x !== "object") return null;
  const o = x as Record<string, unknown>;
  if (typeof o.id !== "string" || !INSTAGRAM_ID.test(o.id)) return null;
  const urls = Array.isArray(o.urls) ? o.urls.filter((u): u is string => typeof u === "string" && u.length < 4000).slice(0, EDIT_PICTURES) : [];
  const order = pictureOrder(o.order).filter((i) => i < urls.length);
  const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
  return {
    id: o.id,
    urls,
    order: order.length ? order : urls.map((_, i) => i),
    type: str(o.type, 20),
    name: str(o.name, PRODUCT_MAX.name),
    price: str(o.price, 10),
    sale: str(o.sale, 10),
    quantity: str(o.quantity, 12),
    unlimited: o.unlimited === true,
    description: str(o.description, PRODUCT_MAX.description),
    categories: Array.isArray(o.categories) ? o.categories.filter((c): c is string => typeof c === "string").slice(0, PRODUCT_MAX.categories) : [],
    edited: o.edited === true,
  };
}

/** The draft kept under this key (none: an empty list) */
export function readDraft(key: string): DraftItem[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
    const list = raw && typeof raw === "object" && Array.isArray((raw as { items?: unknown }).items) ? (raw as { items: unknown[] }).items : [];
    const seen = new Set<string>();
    return list.map(cleanItem).filter((x): x is DraftItem => !!x && !seen.has(x.id) && !!seen.add(x.id));
  } catch {
    return [];
  }
}

/** Keeps the draft (an empty one is removed); false when the browser's storage refused it (full or blocked) */
export function writeDraft(key: string, items: DraftItem[]): boolean {
  try {
    if (!items.length) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify({ v: 1, at: Date.now(), items }));
    return true;
  } catch {
    return false;
  }
}

/** A draft product with the post as it was just listed: its fresh picture addresses (his order kept, a picture the
    post no longer has left out) */
export function withFreshPost(item: DraftItem, p: Post): DraftItem {
  const urls = (p.urls?.length ? p.urls : [p.thumb]).filter(Boolean).slice(0, EDIT_PICTURES);
  if (JSON.stringify(urls) === JSON.stringify(item.urls)) return item;
  const order = item.order.filter((i) => i < urls.length);
  return { ...item, urls, order: order.length ? order : urls.map((_, i) => i), type: p.type };
}

/** What the import sends for a draft product (components/instagramEdits.ts; the server checks it again) */
export function editOf(item: DraftItem): ImportEdit {
  const price = money(item.price);
  const sale = money(item.sale);
  return {
    name: cleanLine(item.name, PRODUCT_MAX.name),
    price,
    sale: sale !== null && price !== null && sale < price ? sale : null,
    quantity: Math.max(0, Math.floor(Number(item.quantity) || 0)),
    unlimited: item.unlimited,
    description: cleanLines(item.description, PRODUCT_MAX.description),
    categories: item.categories,
    pictures: item.order,
  };
}
