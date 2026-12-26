import { EDIT_PICTURES, IMPORTED_QUANTITY, pictureOrder, type ImportEdit } from "../instagramEdits";
import { merchantMoney } from "../moneyText";
import { INSTAGRAM_ID, money, PRODUCT_MAX } from "../records";
import { cleanLine, cleanLines } from "../safe";
import { renamedCategories, type CategoryRenames } from "../storefront/categories";
import type { CategoryHolder } from "./categories";
import { hasExactly, same } from "./item";
import type { ListKind, ListRule } from "./kinds";
import type { Op, OpRule } from "./ops";
import { isObj } from "../isObj";

/* THE INSTAGRAM IMPORT'S DRAFT: the posts he is about to import, each as he changed it in the review, so he can leave and
   go on later. The same for the server and the pages. One tab at a time changes it, so what is sent last stays.

   The pictures stay as the post's own addresses on Instagram's servers (`urls`), and which of them he kept in his order
   (`order`: each a place in the post). Those addresses stop working after a few days: the posts are read again each time
   the window opens (withFreshPost), and the import never uses them, it reads the post again itself. */

/** A post as the list gives it (app/api/instagram/posts) */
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
  /** he saved it in the big editor at least once */
  edited: boolean;
};

/** A saved amount as a box shows it: two decimals, three when it has fils, no commas */
export const amountText = (n: number | null) => (n === null ? "" : merchantMoney(n).replace(/,/g, ""));

const urlsOf = (p: Post) => (p.urls?.length ? p.urls : [p.thumb]).filter(Boolean).slice(0, EDIT_PICTURES);
const orderOf = (order: number[], urls: string[]) => {
  const there = order.filter((i) => i < urls.length);
  return there.length ? there : urls.map((_, i) => i);
};

/** A post as it starts in the review: what its caption gives, every picture in the post's order */
export function itemOf(p: Post): DraftItem {
  const urls = urlsOf(p);
  return {
    id: p.id,
    urls,
    order: orderOf([], urls),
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

/** A draft product with the post as it was just listed: its fresh picture addresses (his order kept, a picture the post
    no longer has left out) */
export function withFreshPost(item: DraftItem, p: Post): DraftItem {
  const urls = urlsOf(p);
  return same(urls, item.urls) ? item : { ...item, urls, order: orderOf(item.order, urls), type: p.type };
}

/** What the import sends for a draft product (instagramEdits.ts; the server checks it again) */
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

/** A draft product as saved or sent, checked; null when it is not one */
export function cleanItem(o: Record<string, unknown>): DraftItem | null {
  if (typeof o.id !== "string" || !INSTAGRAM_ID.test(o.id)) return null;
  const urls = Array.isArray(o.urls) ? o.urls.filter((u): u is string => typeof u === "string" && u.length < 4000).slice(0, EDIT_PICTURES) : [];
  const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
  return {
    id: o.id,
    urls,
    order: orderOf(pictureOrder(o.order), urls),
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

const DRAFTS = "igDraft" as unknown as ListKind;
/** For LISTS in kinds.ts. Changed by the op below only. */
export const draftList: ListRule<DraftItem> = { key: "seen-ig-draft", clean: cleanItem, groups: [] };

/** What the op needs of the server, for `Facts` in ops.ts: the posts he imported already, and the most a draft holds (the
    posts his account can list) */
export type DraftFacts = { imported?: ReadonlySet<string>; draftMost?: number };
/** The address of what is done to the draft */
export const DRAFT = "draft";
/** What changed in the review: the products to keep as they are now, and the ones that are out of it; or all of it out */
export type DraftPart = { put?: DraftItem[]; out?: string[] } | { clear: true };

const isIds = (v: unknown) => Array.isArray(v) && v.length > 0 && v.every((id) => typeof id === "string" && INSTAGRAM_ID.test(id)) && new Set(v).size === v.length;
/** For OPS in ops.ts */
export const draftOps: Readonly<Record<string, OpRule>> = {
  draft: {
    read(v) {
      if (v.id !== DRAFT) return null;
      if (hasExactly(v, ["op", "kind", "id", "clear"])) return v.clear === true ? (v as Op) : null;
      if (!hasExactly(v, ["op", "kind", "id"], ["put", "out"]) || (v.put === undefined && v.out === undefined)) return null;
      const put = v.put === undefined || (Array.isArray(v.put) && v.put.every(isObj) && isIds(v.put.map((x) => x.id)));
      return put && (v.out === undefined || isIds(v.out)) ? (v as Op) : null;
    },
    async run(held, op: { put?: Record<string, unknown>[]; out?: string[]; clear?: true }, { facts }) {
      const { imported, draftMost = Infinity } = facts as DraftFacts;
      const rows = await held.rows(DRAFTS);
      if (op.clear) {
        if (rows.length) held.setRows(DRAFTS, []);
        return;
      }
      /* one he imported meanwhile stays out: it is a product now */
      const put = new Map((op.put ?? []).flatMap((x) => cleanItem(x) ?? []).filter((x) => !imported?.has(x.id)).map((x) => [x.id, x]));
      const there = rows.filter((r) => !op.out?.includes(String(r.id)));
      const next = [...there.map((r) => put.get(String(r.id)) ?? r), ...[...put.values()].filter((x) => !there.some((r) => r.id === x.id))];
      if (next.length > draftMost && next.length > rows.length) return { no: "full" };
      if (!same(next, rows)) held.setRows(DRAFTS, next);
    },
  },
};

/** The draft after categories were renamed or deleted (the same when nothing changed) */
export function withDraftCategories<T extends object>(rows: readonly T[], r: CategoryRenames): readonly T[] {
  const next = rows.map((x) => {
    const names = (x as { categories?: unknown }).categories;
    const was = Array.isArray(names) ? names.filter((c): c is string => typeof c === "string") : [];
    const categories = renamedCategories(was, r);
    return categories === was ? x : { ...x, categories };
  });
  return next.some((x, i) => x !== rows[i]) ? next : rows;
}
/** The categories he renamed or deleted, in the draft too: the import gives its products their categories later */
export const draftHolder: CategoryHolder = {
  kind: DRAFTS,
  async rename(held, r) {
    const rows = await held.rows(DRAFTS);
    const next = withDraftCategories(rows, r);
    if (next !== rows) held.setRows(DRAFTS, [...next]);
  },
};

/** The draft (`was`) after `now` was sent and may not be kept: each post it changed may be there as it was, as it was sent or
    not at all. None of these is known, so draftParts sends it again whatever he makes of it. */
export const afterUnkept = (was: readonly DraftItem[], now: readonly DraftItem[]): DraftItem[] => {
  const unknown = (x: DraftItem): DraftItem => Object.assign({ unknown: true }, x);
  return [...was.map((x) => (same(now.find((y) => y.id === x.id), x) ? x : unknown(x))), ...now.filter((x) => !was.some((y) => y.id === x.id)).map(unknown)];
};

/** The most one request of it takes */
const PART_BYTES = 200_000;
/** What is sent for the review as it is `now`, over the draft as it is `kept`, in as many requests as it takes (none:
    nothing changed) */
export function draftParts(kept: readonly DraftItem[], now: readonly DraftItem[], most = PART_BYTES): DraftPart[] {
  const out = kept.filter((x) => !now.some((y) => y.id === x.id)).map((x) => x.id);
  const parts: { put?: DraftItem[]; out?: string[] }[] = out.length ? [{ out }] : [];
  const size = (v: unknown) => new TextEncoder().encode(JSON.stringify(v)).length;
  let room = most - (out.length ? size(parts) : 0);
  for (const x of now) {
    if (same(kept.find((y) => y.id === x.id), x)) continue;
    const bytes = size(x) + 1;
    /* room for what is written around them */
    if (!parts.length || bytes > room - 200) {
      parts.push({});
      room = most;
    }
    const part = parts[parts.length - 1];
    part.put = [...(part.put ?? []), x];
    room -= bytes;
  }
  return parts;
}
