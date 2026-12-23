/* The store's lists that two devices (or a device and the public store) can both change: kept item by item, never as
   one piece. Each device remembers, per list, a short mark (hash) of every item as the server had it when its copy was
   taken (its "base"), and a mark of each of the item's fields (its name, its price, ...). When its save finds the
   server's list changed since (serverSync.ts, app/api/store "stale"), the three are merged by item id:

   - an item only one side changed takes that side's version;
   - an item both sides changed is merged field by field: a field only one side changed takes that side's value, so a
     new name typed on one device and a new price saved on another are both kept (and so is the stock a store order took
     on the server while the merchant renamed the product); a field both changed: the one saved now wins, for that field
     only. A base kept by an older version of the app has no field marks: such an item is taken whole from the side
     saved now, as before;
   - an item only one side added is kept (both added one with the same id but not the same: both are kept, this one gets
     a new id; unless both were made at the same moment: that is this side's own addition saved before, kept once);
   - an item one side deleted and the other did not touch is deleted;
   - one side deleted it and the other changed it: in a list with a bin (products), the delete wins but the item goes
     to the bin with the change in it, so one click brings it back (put in the bin is a change of its "deletedAt"
     field, so the field by field merge carries the other side's edits into the bin the same way); in a list without
     one, the changed item is kept (losing an edit is worse than keeping an item).

   O(n) by id: one pass over each list, Maps, one hash of each item (and of the fields of the items both changed). No
   React and no browser APIs. */

/** The lists merged item by item; any other key is saved whole, the last save winning */
export const LIST_KEYS = new Set([
  "seen-products",
  "seen-orders",
  "seen-coupons",
  "seen-pages",
  "seen-reminders",
  "seen-repurchase",
  "seen-categories",
  "seen-orders-deleted",
  "seen-subscribers",
  /* the reports he made (reportFiles.ts): one made on each device, both stay */
  "seen-reports",
]);

/** Keys that are not lists but carry a version too: a change of one left waiting in the browser's outbox names the version
    it was made from when it is sent later (the design: every save of it does, serverSync.ts request), and the server
    does not keep it when another device saved the key since (app/api/store "stale"; the browser then takes the server's
    copy). Every key an account saves is a list, one of these, or one of the few that need neither: the two last numbers
    given, which only go up (orderNumbers.ts, productIds.ts), the goal's old colour, always kept empty (goalColor.ts), and
    whether the theme store's filters are folded (ThemeStore.tsx), a view of the page where the last one simply wins. */
export const VERSION_KEYS = new Set([
  "seen-setup",
  "seen-storefront",
  "seen-maintenance",
  "seen-themes",
  "seen-freedelivery",
  "seen-invoice",
  "seen-goal",
  "seen-store-qr",
  "seen-design-draft",
  "seen-ig-draft",
]);

/** The most characters one saved key may hold once its pictures are files (app/api/store) */
export const VALUE_MAX = 3_000_000;

/* lists whose deleted items go to a bin first (a "deletedAt" date), from which they can be put back */
const BIN_KEYS = new Set(["seen-products"]);

/* The stock of an item and its count of what the public store took from it, merged as one: the server takes again from
   a save what its count says that copy has not seen (safeOrder.ts mergeSoldOnline, records.ts mergeUsedOnline), so a
   stock kept from one side needs that same side's count. Mixed (his new stock with the server's newer count), the server
   would see nothing missing and never take the sale again: a product sold once and restocked by an older page would end
   one too high, a coupon's limit one use short. */
const COUNTED_FIELDS: Record<string, readonly string[]> = {
  "seen-products": ["quantity", "sizes", "colours", "soldOnline"],
  "seen-coupons": ["used", "usedOnline"],
};
/* An order's place: its status with the archive's marks and the reason it was deleted, merged as one. Mixed, an order
   deleted on one device and moved on another would be a live order marked «Deleted». The side that changed one of
   `lead` (his own move, delete or put back) gives them all; a change of the marks alone (into the archive) never beats
   it; both or neither changed one: this side's. */
const STATE_FIELDS: Record<string, { all: readonly string[]; lead: readonly string[] }> = {
  "seen-orders": { all: ["status", "archived", "deletedWhy", "doneAt", "boardAt"], lead: ["status", "deletedWhy"] },
};
const isMap = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
/* the counted fields that split an item's stock (its sizes, its colours): see byField */
const SPLIT_FIELDS = new Set(["sizes", "colours"]);

/** id of a list item -> mark of the item, as the server had the list */
export type ItemMarks = Record<string, number>;

/** The marks of the items' fields, kept small (a list of products can hold hundreds, orders thousands, in the browser's
    storage): the names of the fields once for the whole list (`n`), and per item id one text of 4 letters per field, in
    that order (`h`; "0000" for a field the item does not have, and those at the end left out) */
export type FieldMarks = { n: string[]; h: Record<string, string>; k?: Record<string, Record<string, string>> };
/* `k`: per item id, the marks of the keys of its keyed fields (KEYED_FIELDS: "skus.<key>" -> 4 letters), kept with the
   item and not in `n`, since such keys (a colour's random id) differ from item to item and would grow every item's text */

/** What a list's merge goes on from: the marks of its items as the server had them, and of their fields (none in a
    base kept by an older version of the app). `s`: the marks of what this browser sent and has no answer for yet, by item
    id (serverSync.ts noteSent) */
export type ListMarks = { m: ItemMarks; f?: FieldMarks; s?: Record<string, number[]> };

/* An item's id: its id (or an email or a code for lists keyed by those), or the item itself for a list of names */
function itemId(x: unknown): string | null {
  if (typeof x === "string" || typeof x === "number") return `v:${x}`;
  if (!x || typeof x !== "object" || Array.isArray(x)) return null;
  const o = x as Record<string, unknown>;
  const id = o.id ?? o.email ?? o.code;
  return typeof id === "string" || typeof id === "number" ? `i:${id}` : null;
}

/* FNV-1a over the item's text: enough to tell whether an item changed */
function mark(x: unknown): number {
  const s = JSON.stringify(x) ?? "";
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/* The mark of one field's value in 4 letters (24 bits of its hash, 6 per letter): about 1 in 16 million that a changed
   value gets the same mark, and only a field of an item both sides changed is compared. Never "0000" (NO_FIELD). */
const LETTERS = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-_";
const NO_FIELD = "0000";
function fieldMark(v: unknown): string {
  const h = mark(v) & 0xffffff || 1;
  return LETTERS[h >>> 18] + LETTERS[(h >>> 12) & 63] + LETTERS[(h >>> 6) & 63] + LETTERS[h & 63];
}

const isRecord = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);

/* id -> item, or null when an item has no id or two share one (such a list is saved whole) */
function byId(list: unknown[]): Map<string, unknown> | null {
  const m = new Map<string, unknown>();
  for (const x of list) {
    const id = itemId(x);
    if (id === null || m.has(id)) return null;
    m.set(id, x);
  }
  return m;
}

const asList = (text: string | null | undefined): unknown[] | null => {
  if (typeof text !== "string") return null;
  try {
    const v = JSON.parse(text) as unknown;
    return Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
};

/* A field whose keys are merged one by one (a product's codes, one per size and colour: byField), each key's mark kept
   for the item ("skus.<key>": FieldMarks.k), beside the field's own mark */
const KEYED_FIELDS = new Set(["skus"]);
function keyedOf(x: Record<string, unknown>): Record<string, string> | null {
  let out: Record<string, string> | null = null;
  for (const k of KEYED_FIELDS) {
    const v = x[k];
    if (isMap(v)) for (const key of Object.keys(v)) (out ??= {})[`${k}.${key}`] = fieldMark(v[key]);
  }
  return out;
}

/* An item's field marks, in the order of `names` (`at`: name -> place), adding the names it has that are not there yet */
function fieldsOf(x: Record<string, unknown>, names: string[], at: Map<string, number>): string {
  const out: string[] = [];
  for (const k of Object.keys(x)) {
    let i = at.get(k);
    if (i === undefined) {
      i = names.length;
      names.push(k);
      at.set(k, i);
    }
    while (out.length < i) out.push(NO_FIELD);
    out[i] = fieldMark(x[k]);
  }
  return out.join("");
}

/** The marks of a saved list's items (null: not a list that can be merged) */
export function listMarks(text: string | null | undefined): ItemMarks | null {
  const list = asList(text);
  const m = list && byId(list);
  if (!m) return null;
  const out: ItemMarks = {};
  m.forEach((x, id) => (out[id] = mark(x)));
  return out;
}

/** The marks of a saved list's items and of their fields (null: not a list that can be merged) */
export function marksOf(text: string | null | undefined): Required<Omit<ListMarks, "s">> | null {
  const list = asList(text);
  const m = list && byId(list);
  if (!m) return null;
  const out: ItemMarks = {};
  const f: FieldMarks = { n: [], h: {} };
  const at = new Map<string, number>();
  m.forEach((x, id) => {
    out[id] = mark(x);
    if (isRecord(x)) {
      f.h[id] = fieldsOf(x, f.n, at);
      const keyed = keyedOf(x);
      if (keyed) (f.k ??= {})[id] = keyed;
    }
  });
  return { m: out, f };
}

/** The mark of a saved text (a key that is not a list) */
export const textMark = (text: string): number => mark(text);

/** A list the server refused for its size, made to fit in `max`: his changes that made it grow most are taken back first
    (an item he added goes, one he changed is as the server has it), and the rest of them stay. The server's own list when
    that is not enough. */
export function fitList(mineText: string, serverText: string | null, max: number): string {
  const server = serverText ?? "[]";
  const mineList = asList(mineText);
  const mine = mineList && byId(mineList);
  const theirs = byId(asList(server) ?? []);
  if (!mine || !theirs) return server;
  const size = (x: unknown) => (x === undefined ? 0 : JSON.stringify(x).length + 1);
  let total = [...mine.values()].reduce((n: number, x) => n + size(x), 1);
  const grew = [...mine].map(([id, x]) => ({ id, by: size(x) - size(theirs.get(id)) })).filter((x) => x.by > 0).sort((a, b) => b.by - a.by);
  for (const g of grew) {
    if (total <= max) break;
    const was = theirs.get(g.id);
    if (was === undefined) mine.delete(g.id);
    else mine.set(g.id, was);
    total -= g.by;
  }
  return total <= max ? JSON.stringify([...mine.values()]) : server;
}

/** `base` with the items of `ids` taken as they are in the list `text` (a copy of them this browser sent itself, which
    is what its newer copy goes on from): their marks, and their field marks */
export function withItemsOf(base: ListMarks, text: string | null, ids: Set<string>): ListMarks {
  if (!ids.size) return base;
  const list = asList(text);
  const items = list && byId(list);
  if (!items) return base;
  const m = { ...base.m };
  /* the field names stay in their places, new ones go at the end: the other items' field marks still read right */
  const f: FieldMarks | undefined = base.f && isFieldMarks(base.f) ? { n: [...base.f.n], h: { ...base.f.h }, ...(isRecord(base.f.k) ? { k: { ...base.f.k } } : {}) } : undefined;
  const at = f && new Map(f.n.map((k, i) => [k, i]));
  for (const id of ids) {
    const x = items.get(id);
    if (x === undefined) continue;
    m[id] = mark(x);
    if (f && at) {
      if (isRecord(x)) f.h[id] = fieldsOf(x, f.n, at);
      else delete f.h[id];
      const keyed = isRecord(x) ? keyedOf(x) : null;
      if (keyed) (f.k ??= {})[id] = keyed;
      else if (f.k) delete f.k[id];
    }
  }
  return { m, ...(f ? { f } : {}), ...(base.s ? { s: base.s } : {}) };
}

/* field marks as kept in the browser's storage, checked (they may be from another version of the app) */
function isFieldMarks(f: unknown): f is FieldMarks {
  const x = f as FieldMarks | null;
  return !!x && Array.isArray(x.n) && isRecord(x.h);
}

const withDeleted = (x: unknown, at: number): unknown => {
  const o = x as Record<string, unknown>;
  return o && typeof o === "object" && !o.deletedAt ? { ...o, deletedAt: at } : x;
};

/* both sides changed it, and the base has no marks of its fields (kept by an older version of the app): the change saved
   now wins, but a delete (into the bin) wins over an edit, carrying the edit */
function bothChanged(mine: unknown, theirs: unknown, bin: boolean): unknown {
  if (!bin) return mine;
  const m = mine as Record<string, unknown>;
  const t = theirs as Record<string, unknown>;
  if (m?.deletedAt && !t?.deletedAt) return { ...t, deletedAt: m.deletedAt };
  if (t?.deletedAt && !m?.deletedAt) return { ...m, deletedAt: t.deletedAt };
  return mine;
}

/* Both sides changed the item and the base has its fields' marks (`base`: the item's field marks, `at`: field name ->
   place): field by field, a field only one side changed takes that side's value, one both changed takes this side's.
   The fields come in this side's order, then the ones only the other side has. Putting it in the bin (or taking it
   out) is a change of "deletedAt" like any other, so a delete still carries the other side's edits.
   `counted`: the stock and its online count (COUNTED_FIELDS), taken all from one side: this side's when it changed any
   of them (the server then takes again the sales its count is behind), the other side's otherwise.
   `state`: an order's place (STATE_FIELDS), all from one side too. */
function byField(mine: Record<string, unknown>, theirs: Record<string, unknown>, base: string, at: Map<string, number>, counted: readonly string[] = [], keyedBase: Record<string, unknown> = {}, state?: { all: readonly string[]; lead: readonly string[] }): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const baseOf = (k: string) => {
    const i = at.get(k);
    return (i !== undefined && base.slice(4 * i, 4 * i + 4)) || NO_FIELD;
  };
  const has = (o: Record<string, unknown>, k: string) => Object.prototype.hasOwnProperty.call(o, k);
  const markIn = (o: Record<string, unknown>, k: string) => (has(o, k) ? fieldMark(o[k]) : NO_FIELD);
  /* changed on this side, even to the value the other side has too: one more sale of his own (a preview order) and one
     on the store leave the same stock, but only his count says the store's sale must still be taken */
  /* ...unless the other side changed how the stock is split (sizes or colours added, removed, renamed) and this side
     didn't: a stale page's plain quantity can't stand for a product another device split since, so the whole group is
     theirs (else their colours or sizes would be dropped and the product saved without them) */
  const splitOnlyTheirs =
    counted.some((k) => SPLIT_FIELDS.has(k) && markIn(theirs, k) !== baseOf(k)) &&
    !counted.some((k) => SPLIT_FIELDS.has(k) && markIn(mine, k) !== baseOf(k));
  const mineCounts = !splitOnlyTheirs && counted.some((k) => markIn(mine, k) !== baseOf(k));
  const moved = (o: Record<string, unknown>, keys: readonly string[]) => keys.some((k) => markIn(o, k) !== baseOf(k));
  const mineState = !!state && (moved(mine, state.lead) || (!moved(theirs, state.lead) && moved(mine, state.all)));
  const take = (k: string) => {
    const inMine = has(mine, k);
    const inTheirs = has(theirs, k);
    const mh = markIn(mine, k);
    const th = markIn(theirs, k);
    /* only theirs changed it: their value (or none, when they removed the field) */
    if (counted.includes(k) ? !mineCounts : state?.all.includes(k) ? !mineState : mh !== th && mh === baseOf(k)) {
      if (inTheirs) out[k] = theirs[k];
    } else if (KEYED_FIELDS.has(k) && mh !== baseOf(k) && th !== baseOf(k) && isMap(mine[k]) && isMap(theirs[k])) {
      /* a product's codes, one per size (s:<size>) and colour (c:<id>), changed on both sides: code by code against the
         base, as fields are: a code only the other side changed (typed, edited, cleared, or moved with a size it renamed:
         sizeMoves.ts) takes theirs, one this side changed takes this side's, so a cleared code stays cleared. A code of a
         size or colour the product no longer has is dropped when it is cleaned (reportFacts.ts cleanSkus). */
      const a = mine[k] as Record<string, unknown>;
      const b = theirs[k] as Record<string, unknown>;
      const merged: Record<string, unknown> = {};
      for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
        const b0 = keyedBase[`${k}.${key}`];
        const mineChanged = (has(a, key) ? fieldMark(a[key]) : NO_FIELD) !== (typeof b0 === "string" ? b0 : NO_FIELD);
        const from = mineChanged ? a : b;
        if (has(from, key)) merged[key] = from[key];
      }
      out[k] = merged;
    } else if (inMine) out[k] = mine[k];
  };
  for (const k of Object.keys(mine)) take(k);
  for (const k of Object.keys(theirs)) if (!Object.prototype.hasOwnProperty.call(mine, k)) take(k);
  return out;
}

/* Two items with the same id made at the same moment (their "created" time, to the millisecond): one item, saved twice.
   Ids count up, so two devices can each add a different item under the same id, but not at the same millisecond.
   A coupon made before coupons had a "created" time: its id is already the moment it was made and its code, so the
   same id with the same code is that same coupon too (kept twice, checkout would take the older copy's discount). */
function sameMaking(a: unknown, b: unknown): boolean {
  const x = a as Record<string, unknown> | null;
  const y = b as Record<string, unknown> | null;
  if (typeof x?.created === "number") return x.created === y?.created;
  return typeof x?.id === "string" && x.id === y?.id && typeof x.code === "string" && x.code === y?.code;
}

/* One of his orders under two numbers: the server gave the one he just added another number (a store order took its own
   first: server/storeOrders.ts renumberHandOrders) and its answer was lost, so this side still has the first. Made at the
   same millisecond, from the same place, for the same customer and total: one order. (Changed here since: known by
   what this browser sent, ListMarks `s`.) */
function sameOrder(a: unknown, b: unknown): boolean {
  if (!isRecord(a) || !isRecord(b)) return false;
  return typeof a.created === "number" && a.created > 0 && (["created", "channel", "customer", "phone", "total"] as const).every((k) => a[k] === b[k]);
}

/* the biggest number id in the lists (worked out once, only when two new items share an id) */
function topId(lists: Map<string, unknown>[]): number {
  let top = 0;
  for (const m of lists)
    m.forEach((v) => {
      const n = (v as Record<string, unknown>)?.id;
      if (typeof n === "number" && n > top) top = n;
    });
  return top;
}

/** The orders the other side's list had deleted (a reason on them) that are live in the merged one: this device moved
    them on since, so the record of their deletion goes too (orderDeletions.ts unlogDeletion) */
export function deletionsUndone(theirsText: string | null, mergedText: string): number[] {
  if (!theirsText?.includes('"deletedWhy"')) return [];
  const merged = byId(asList(mergedText) ?? []);
  return (asList(theirsText) ?? []).flatMap((t) => {
    if (!isRecord(t) || !t.deletedWhy || typeof t.id !== "number") return [];
    const m = merged?.get(`i:${t.id}`);
    return isRecord(m) && !m.deletedWhy ? [t.id] : [];
  });
}

/** This device's list (`mine`) merged with the server's (`theirs`), both changed since `base`. The text to save, or null
    when the lists can't be merged item by item (then this device's list is saved whole, as before). */
export function mergeList(key: string, marks: ListMarks, mineText: string, theirsText: string | null, now = Date.now()): string | null {
  const mineList = asList(mineText);
  const theirsList = theirsText === null ? [] : asList(theirsText);
  const mine = mineList && byId(mineList);
  const theirs = theirsList && byId(theirsList);
  if (!mineList || !mine || !theirs) return null;
  const bin = BIN_KEYS.has(key);
  const base = marks.m;
  const fields = marks.f && isFieldMarks(marks.f) ? marks.f : null;
  /* field name -> place in the base's field marks, made once, when the first item both sides changed needs it */
  let at: Map<string, number> | null = null;
  const changedBoth = (id: string, m: unknown, t: unknown): unknown => {
    const fb = fields?.h[id];
    if (!fields || typeof fb !== "string" || !isRecord(m) || !isRecord(t)) return bothChanged(m, t, bin);
    at ??= new Map(fields.n.map((k, i) => [k, i]));
    const kb = isRecord(fields.k) ? fields.k[id] : undefined;
    return byField(m, t, fb, at, COUNTED_FIELDS[key], isRecord(kb) ? kb : {}, STATE_FIELDS[key]);
  };
  /* whether the other side's copy of an item differs from the base only in its counted fields (COUNTED_FIELDS): known
     only with the base's field marks of it, otherwise taken as an edit */
  const onlyCountsChanged = (id: string, t: unknown): boolean => {
    const counted = COUNTED_FIELDS[key];
    const fb = fields?.h[id];
    if (!counted || !fields || typeof fb !== "string" || !isRecord(t)) return false;
    at ??= new Map(fields.n.map((k, i) => [k, i]));
    const pos = at;
    const baseOf = (k: string) => {
      const i = pos.get(k);
      return (i !== undefined && fb.slice(4 * i, 4 * i + 4)) || NO_FIELD;
    };
    const markIn = (k: string) => (Object.prototype.hasOwnProperty.call(t, k) ? fieldMark(t[k]) : NO_FIELD);
    for (const k of new Set([...fields.n, ...Object.keys(t)])) if (!counted.includes(k) && markIn(k) !== baseOf(k)) return false;
    return true;
  };
  const out: unknown[] = [];
  let top: number | null = null;
  /* both sides added an item with the same id, not the same item: both are kept, this side's under a new id */
  const renamed = (x: unknown): unknown => {
    const o = x as Record<string, unknown>;
    if (!o || typeof o !== "object") return null;
    if (typeof o.id === "number") {
      top = (top ?? topId([mine, theirs])) + 1;
      return { ...o, id: top };
    }
    if (typeof o.id === "string") return { ...o, id: `${o.id}-${Math.random().toString(36).slice(2, 7)}` };
    return null;
  };
  /* their copy of an order this side just added, kept there under a number this side does not have (sameOrder) */
  const joined = new Set<string>();
  const renumbered = (m: unknown): unknown => {
    if (key !== "seen-orders") return null;
    for (const [id, t] of theirs) {
      if (mine.has(id) || joined.has(id) || !(sameOrder(m, t) || (isRecord(m) && isRecord(t) && marks.s?.[`i:${m.id}`]?.includes(mark({ ...t, id: m.id }))))) continue;
      joined.add(id);
      return { ...(bothChanged(m, t, bin) as Record<string, unknown>), id: (t as Record<string, unknown>).id };
    }
    return null;
  };
  for (const [id, m] of mine) {
    const b = base[id];
    if (theirs.has(id)) {
      const t = theirs.get(id);
      const mh = mark(m);
      const th = mark(t);
      if (b === undefined) {
        /* this side's own earlier addition, which reached the server though its reply was lost (and maybe was edited
           since, or had its pictures made files there): the same item, not a second one. Merged as one both sides
           changed: this side's newer copy, but a delete into the bin carries the other side's edit */
        if (mh === th || sameMaking(m, t)) out.push(bothChanged(m, t, bin));
        else {
          out.push(t);
          const again = renumbered(m) ?? renamed(m);
          if (again) out.push(again);
        }
      } else if (mh === b) out.push(t);
      else if (th === b) out.push(m);
      else out.push(changedBoth(id, m, t));
    } else if (b === undefined) out.push(renumbered(m) ?? m);
    /* they deleted it: gone, unless this side changed it */
    else if (mark(m) !== b) out.push(bin ? withDeleted(m, now) : m);
  }
  for (const [id, t] of theirs) {
    if (mine.has(id) || joined.has(id)) continue;
    const b = base[id];
    if (b === undefined) out.push(t);
    /* this side deleted it: gone, unless they changed it. A store sale changing only its counts (a coupon used on the
       store: used and usedOnline) is no edit of it: a coupon deleted here stays deleted, and never comes back to keep
       giving its discount */
    else if (mark(t) !== b && (bin || !onlyCountsChanged(id, t))) out.push(bin ? withDeleted(t, now) : t);
  }
  return JSON.stringify(out);
}
