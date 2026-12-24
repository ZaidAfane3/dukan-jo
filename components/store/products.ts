import { PRODUCT_LAST_ID } from "../productIds";
import { cleanProduct, PRODUCT_MAX, type OrderItem, type Product, type ProductColour } from "../records";
import { sizeSkuKey, stockLeaves } from "../reportFacts";
import { COLOUR_MAX, colourIdOf, inBin, kindHasSizes, LIMITED_STOCK_MAX, ORDER_LIMITS, productKind, renamedSizes, SIZE_MAX, sizeKey, sizeName, sizeOf, sizeTwice, stockNotBack, stockTaken, takeStock, type LineColour, type SizeStock } from "../safeOrder";
import type { StockLine } from "../stockLines";
import { groupsDiff, hasExactly, isObject, same, TEMP_ID, wholeGroups } from "./item";
import type { ItemSet, ListKind, ListRule, Row } from "./kinds";
import type { Ctx, Did, Held, Not, Op, OpRule } from "./ops";

/* HIS PRODUCTS, one change at a time: the same for the server, the tour and the guest's store. No database, no browser.

   A page never sends how many there are, only by how much he changed it: each cell of the stock (no size, a size, a
   colour, or a colour of a size) goes with what he saw in it and what he made of it, and the difference is put on what
   is there now, never below none. So what sold while he typed stays sold. A product put in sizes or colours (or out of them)
   has other cells, with no difference to put on them: it goes with what he saw in the old ones too (`stockWas`), and is
   "changed" when one of them sold or came back since. A difference done twice would count twice:
   the kept answer of its request is what stops that, and `counts` below tells the page never to ask it anew unless he saw
   what it did (memory.ts). */

/** A product as a page sends it: without what only the server sets, and with no numbers of its stock */
export type ProductView = Omit<Product, "id" | "created" | "deletedAt" | "soldOnline" | "instagram" | "restockPct" | "quantity" | "category" | "sizes" | "colours"> & {
  /** their names in order */
  sizes?: string[];
  colours?: Omit<ProductColour, "quantity" | "sizes">[];
};
/** What a page may set, the fields that travel together in one group */
export const PRODUCT_GROUPS = [
  ["price", "sale"],
  ["name", "nameAr", "nameEn"],
  ["description", "descriptionAr", "descriptionEn"],
  ["notes", "notesAr", "notesEn"],
  ["badge", "badgeAr", "badgeEn"],
  ["images", "focus"],
  ["kind", "sizes", "colours", "colourPics"],
  ["sku", "skus"],
  ["sizeChart"], ["shipping"], ["unlimited"], ["categories"], ["vatBp"], ["cost"], ["brand"], ["hidden"], ["featured"],
  ["lowAt"], ["lowBy"], ["restockMin"], ["restockBy"], ["alertsOff"],
] as const satisfies readonly (readonly (keyof ProductView)[])[];
const FIELDS: readonly string[] = PRODUCT_GROUPS.flat();
const SHAPE = ["kind", "sizes", "colours", "colourPics"];
const ALERTS = ["lowAt", "lowBy", "restockMin", "restockBy", "alertsOff"];

/** One cell of the stock as he saw it (null: it was not there, or had no limit) and as he wants it. `size`: its name after
    this change. */
export type Cell = { size?: string; colour?: string; was: number | null; set: number };
/** By how much a cell really changed. `gone`: it is no cell any more (`size`: the name it had); `by` is all it had. A new
    cell is here also with none in it. */
export type Moved = { size?: string; colour?: string; by: number; gone?: true };
/** One cell that goes, with the number he counts on there */
export type CellWas = { size?: string; colour?: string; was: number };
/** `renamed`: the sizes he renamed, the name he saw: its new one. `stockWas`: every cell there was, when `stock` puts the
    pieces in other ones. */
export type ProductChange = { was: Row; set: Row; renamed?: Record<string, string>; stock?: Cell[]; stockWas?: CellWas[] };
/** A change that had no answer at first and is done now: with its answer's `moved`, and the one before it that ended the
    same way, when there was one */
export type Lost = Omit<ProductChange, "stock"> & { stock?: Cell[]; moved?: readonly Moved[]; before?: Lost };
/** What Diwan has off (platform settings product_alerts and product_colours): what a page sends of it is left out */
export type Off = { alerts?: boolean; colours?: boolean };

const clean = (p: Product): Product => cleanProduct(p as unknown as Row) ?? p;
/** The product without its numbers, as it is compared and sent */
export function viewOf(p: Product): ProductView {
  const v = Object.fromEntries(FIELDS.flatMap((f) => ((p as unknown as Row)[f] === undefined ? [] : [[f, (p as unknown as Row)[f]]]))) as unknown as ProductView;
  if (p.sizes) v.sizes = p.sizes.map((z) => z.name);
  if (p.colours) v.colours = p.colours.map(({ quantity: _n, sizes: _s, ...c }) => c);
  return v;
}
/** Each counted cell of its stock (none: it has no limit), also while it is in the bin */
export const cellsOf = (p: Product): { size: string; colour: string; n: number }[] =>
  [...stockLeaves([{ ...p, id: 1, deletedAt: undefined }]).values()].flatMap((l) => (l.stock === null ? [] : [{ size: l.size, colour: l.colour, n: l.stock }]));

/* a size that is not there: no size can be named so (safe.ts cleanLine) */
const NONE = "<";
const at = (size: string, colour: string) => `${colour}|${size}`;
const countsOf = (p: Product) => new Map(cellsOf(p).map((c) => [at(c.size, c.colour), c.n]));
/* what its pieces are counted by: two products not counted alike have no cell in common */
const countedBy = (p: Product) => `${!!p.sizes?.length} ${!!p.colours?.length}`;
const cellsWas = (cells: { size: string; colour: string; n: number }[]): CellWas[] => cells.map((c) => ({ ...named(c.size, c.colour), was: c.n }));
const named = (size: string, colour: string) => ({ ...(size ? { size } : {}), ...(colour ? { colour } : {}) });
const pieces = (n: number) => Math.max(0, Math.min(1_000_000, n));

/* the size of `sizes` each name was: the one he renamed to it, else the same size; a name he gave to another size, or
   typed new, was none */
function wasSize(sizes: SizeStock[], renamed: Record<string, string> = {}): (name: string) => SizeStock | undefined {
  const from = new Map(Object.entries(renamed).map(([old, name]) => [name, old]));
  const taken = new Set(Object.keys(renamed).map(sizeKey));
  return (name) => {
    const old = from.get(name);
    if (old !== undefined) return sizeOf(sizes, old);
    return taken.has(sizeKey(name)) ? undefined : (sizes.find((z) => z.name === name) ?? sizes.find((z) => sizeKey(z.name) === sizeKey(name)));
  };
}

/* the product in other sizes and colours: what was there keeps its number, a renamed size also its code and its old name;
   what is new has none */
function reshaped(p: Product, raw: Row, was: (name: string) => SizeStock | undefined): Row {
  const sizes = Array.isArray(raw.sizes) && kindHasSizes(productKind(raw.kind)) ? raw.sizes.map(String) : [];
  return {
    ...raw,
    sizes: renamedSizes(sizes.map((name) => ({ name, quantity: was(name)?.quantity ?? 0, from: was(name)?.name, was: was(name)?.was }))),
    colours: Array.isArray(raw.colours)
      ? raw.colours.filter(isObject).map((c) => {
          const had = p.colours?.find((x) => x.id === c.id);
          return sizes.length ? { ...c, sizes: Object.fromEntries(sizes.map((name) => [name, had?.sizes?.[was(name)?.name ?? ""] ?? 0])) } : { ...c, quantity: had?.quantity ?? 0 };
        })
      : undefined,
  };
}

/* the numbers put in their cells */
function withCounts(p: Product, n: ReadonlyMap<string, number>): Product {
  if (!n.size) return p;
  const sizes = p.sizes?.map((z) => ({ ...z, quantity: n.get(at(z.name, "")) ?? z.quantity }));
  const colours = p.colours?.map((c) => (c.sizes ? { ...c, sizes: Object.fromEntries(Object.entries(c.sizes).map(([z, had]) => [z, n.get(at(z, c.id)) ?? had])) } : { ...c, quantity: n.get(at("", c.id)) ?? c.quantity }));
  return clean({ ...p, quantity: n.get(at("", "")) ?? p.quantity, ...(sizes ? { sizes } : {}), ...(colours ? { colours } : {}) });
}

/* more pieces than a set number can be: it has no limit (safeOrder.ts LIMITED_STOCK_MAX). One
   that had as many before keeps its number. */
const tooMany = (p: Product) => !kindHasSizes(productKind(p.kind)) && !p.colours?.length && !p.unlimited && p.quantity > LIMITED_STOCK_MAX;
const limited = (next: Product, before: Product): Product => (tooMany(next) && !tooMany(before) ? { ...next, unlimited: true, quantity: 0 } : next);

/* the change without what Diwan has off. A product in colours then keeps its kind, sizes and stock too: they are its
   colours'. */
function allowed(p: Product, c: ProductChange, off: Off): ProductChange {
  const held = !!off.colours && !!p.colours?.length;
  const left = [...(off.alerts ? ALERTS : []), ...(held ? [...SHAPE, "unlimited"] : [])];
  const keep = (v: Row) => Object.fromEntries(Object.entries(v).filter(([f]) => !left.includes(f)));
  const none = off.colours && !held && Object.hasOwn(c.set, "colours") ? { colours: null, colourPics: null } : {};
  return {
    was: { ...keep(c.was), ...none },
    set: { ...keep(c.set), ...none },
    ...(held ? {} : { renamed: c.renamed, stock: off.colours ? c.stock?.filter((x) => !x.colour) : c.stock, stockWas: c.stockWas }),
  };
}

type Refused = "changed" | "invalid" | "size-twice";

/* the product with the fields of a change, each cell that stays with the number it had. `wasOne`: the size each name was. */
function withFields(p: Product, { was, set, renamed = {} }: ProductChange): { next: Product; wasOne: (name: string) => SizeStock | undefined } | Refused {
  const now = viewOf(p) as unknown as Row;
  const shape = Object.hasOwn(set, "sizes");
  const wasOne = shape ? wasSize(p.sizes ?? [], renamed) : (name: string) => sizeOf(p.sizes ?? [], name);
  if (shape && Array.isArray(set.sizes) && !same(set.sizes, now.sizes) && sizeTwice(set.sizes.map((name) => ({ name })))) return "size-twice";
  for (const [old, name] of Object.entries(renamed)) {
    if (!shape || !Array.isArray(set.sizes) || !set.sizes.includes(name)) return "invalid";
    if (!p.sizes?.some((z) => z.name === old)) return "changed";
  }

  /* the fields. A null empties its field; the category shown is worked out from the categories. */
  const emptied = Object.keys(set).filter((f) => set[f] == null);
  const codes = Object.fromEntries(Object.entries(renamed).flatMap(([old, name]) => (p.skus?.[sizeSkuKey(old)] ? [[sizeSkuKey(name), p.skus[sizeSkuKey(old)]]] : [])));
  let raw: Row = { ...p, skus: Object.keys(renamed).length ? { ...p.skus, ...Object.fromEntries(Object.keys(renamed).map((old) => [sizeSkuKey(old), ""])), ...codes } : p.skus, ...set };
  for (const f of emptied) raw[f] = undefined;
  if (Object.hasOwn(set, "categories")) raw.category = undefined;
  raw.unlimited ??= false;
  if (shape) raw = reshaped(p, raw, wasOne);
  const next = cleanProduct(raw);
  if (!next) return "invalid";
  const kept = viewOf(next) as unknown as Row;
  for (const f of Object.keys(set)) {
    const empty = kept[f] === undefined && (set[f] === "" || set[f] === false || (Array.isArray(set[f]) && !set[f].length));
    /* one that went with the sizes or colours another device took away is no wrong value */
    if (!emptied.includes(f) && !empty && !same(kept[f], set[f])) return !shape && ["sizeChart", "unlimited", "skus"].includes(f) ? "changed" : "invalid";
    if (!same(now[f], kept[f]) && !same(now[f], was[f])) return "changed";
  }
  return { next, wasOne };
}

/** The change done on the product: the product then (the same one when there was nothing to do) and by how much each cell
    really changed. "changed": a field or a cell is neither as he saw it nor as he wants it. */
export function applyProduct(p: Product, change: ProductChange, off: Off = {}): { item: Product; moved: Moved[] } | Refused {
  const mine = allowed(p, change, off);
  const r = withFields(p, mine);
  if (typeof r === "string") return r;
  const { next, wasOne } = r;
  const { stock = [], stockWas = [] } = mine;

  /* the cells: each number that was there under its size's name now, then his differences on them */
  const had = countsOf(p);
  /* other cells take the place of these: a piece that sold since would be back in stock */
  if (countedBy(p) !== countedBy(next) && stockWas.some((c) => had.get(at(c.size ? (sizeOf(p.sizes ?? [], c.size)?.name ?? NONE) : "", c.colour ?? "")) !== c.was)) return "changed";
  const before = (size: string, colour: string) => at(size ? (wasOne(size)?.name ?? NONE) : "", colour);
  const cells = countsOf(next);
  const counts = new Map<string, number>();
  for (const c of stock) {
    const size = c.size ? sizeOf(next.sizes ?? [], c.size)?.name : "";
    const cell = at(size ?? NONE, c.colour ?? "");
    const old = counts.get(cell) ?? had.get(before(size ?? NONE, c.colour ?? ""));
    if (!cells.has(cell) || (c.was === null ? old !== undefined && old !== c.set : old === undefined)) return "changed";
    counts.set(cell, c.was === null ? pieces(c.set) : pieces((old as number) + c.set - c.was));
  }
  const item = limited(withCounts(next, counts), p);

  const asked = new Map(stock.map((c) => [at(c.size ? (sizeOf(next.sizes ?? [], c.size)?.name ?? "") : "", c.colour ?? ""), c.size ?? ""]));
  const moved: Moved[] = [];
  for (const c of cellsOf(item)) {
    const old = before(c.size, c.colour);
    const n = had.get(old);
    had.delete(old);
    /* named as he named it, also when another device renamed it since */
    if (n !== c.n) moved.push({ ...named(asked.get(at(c.size, c.colour)) ?? c.size, c.colour), by: c.n - (n ?? 0) });
  }
  for (const c of cellsOf(p)) if (had.has(at(c.size, c.colour))) moved.push({ ...named(c.size, c.colour), by: -c.n, gone: true });
  return !moved.length && same(item, p) ? { item: p, moved } : { item, moved };
}

/* what is compared field by field: the views, with the list's groups */
const views = { groups: PRODUCT_GROUPS } as unknown as ListRule<{ id: number }>;
const fieldsDiff = (saw: Product, now: Product): ProductChange => (groupsDiff(views, { ...viewOf(saw), id: 0 }, { ...viewOf(now), id: 0 }) as ProductChange | null) ?? { was: {}, set: {} };
const pick = (p: Product, fields: readonly string[]): Row => Object.fromEntries(fields.map((f) => [f, (viewOf(p) as unknown as Row)[f] ?? null]));
const sent = (c: ProductChange): (ItemSet & ProductChange) | null =>
  Object.keys(c.set).length || c.stock?.length ? { was: c.was, set: c.set, ...(Object.keys(c.renamed ?? {}).length ? { renamed: c.renamed } : {}), ...(c.stock?.length ? { stock: c.stock, ...(c.stockWas?.length ? { stockWas: c.stockWas } : {}) } : {}) } : null;

/** What the form sends: the groups he changed since `saw`, the sizes he renamed (`more`: the name he saw: its new one) and
    the cells whose number he changed; or null */
export function productDiff(saw: Product, now: Product, more?: unknown): (ItemSet & ProductChange) | null {
  const [a, b] = [clean(saw), clean(now)];
  const renamed: Record<string, string> = {};
  for (const [from, name] of Object.entries((more ?? {}) as Record<string, string>)) {
    const old = sizeOf(a.sizes ?? [], from)?.name;
    if (old && old !== name && b.sizes?.some((z) => z.name === name)) renamed[old] = name;
  }
  const c = fieldsDiff(a, b);
  /* two names swapped read the same in order: the sizes go all the same */
  if (Object.keys(renamed).length) Object.assign(c, { was: { ...c.was, ...pick(a, SHAPE) }, set: { ...c.set, ...pick(b, SHAPE) }, renamed });
  const [had, was] = [countsOf(a), wasSize(a.sizes ?? [], renamed)];
  c.stock = cellsOf(b).flatMap((x) => {
    const n = had.get(at(x.size ? (was(x.size)?.name ?? NONE) : "", x.colour));
    return n === x.n ? [] : [{ ...named(x.size, x.colour), was: n ?? null, set: x.n }];
  });
  if (countedBy(a) !== countedBy(b)) c.stockWas = cellsWas(cellsOf(a));
  return sent(c);
}

/* a size this change added: not one it renamed to that name, nor one that was there */
function added(d: Lost, name: string): boolean {
  const [had, has] = [d.was.sizes, d.set.sizes].map((v) => (Array.isArray(v) ? (v as string[]) : []));
  return has.includes(name) && !Object.values(d.renamed ?? {}).includes(name) && (!had.includes(name) || Object.hasOwn(d.renamed ?? {}, name));
}

/* what became of one cell of the form in the changes that were done since (the oldest first): its size's name now, by how
   much they changed it, and whether one of them did. `there`: he saw it when the form opened. */
function followed(done: readonly Lost[], size: string, colour: string, there: boolean): { size: string; by: number; ours: boolean } {
  let [name, by, ours] = [size, 0, false];
  for (const d of done) {
    if (!there && !added(d, name)) continue;
    const next = there ? (d.renamed?.[name] ?? name) : name;
    for (const m of d.moved ?? []) {
      if ((m.colour ?? "") !== colour) continue;
      if (m.gone ? !there || (m.size ?? "") !== name : (m.size ?? "") !== next) continue;
      by += m.by;
      ours = true;
    }
    there = true;
    name = next;
  }
  return { size: name, by, ours };
}

/* the cells he counts on after the changes `done`: what he saw, and what the answers say they made of it */
function countedOn(done: readonly Lost[], saw: Product): CellWas[] {
  let all = cellsOf(saw);
  for (const { renamed = {}, moved = [] } of done) {
    const of = (gone: boolean, x: { size: string; colour: string }) => moved.find((m) => !!m.gone === gone && (m.size ?? "") === x.size && (m.colour ?? "") === x.colour);
    all = all.filter((x) => !of(true, x)).map((x) => ({ ...x, size: renamed[x.size] ?? x.size }));
    const added = moved.filter((m) => !m.gone && !all.some((x) => x.size === (m.size ?? "") && x.colour === (m.colour ?? "")));
    all = [...all.map((x) => ({ ...x, n: x.n + (of(false, x)?.by ?? 0) })), ...added.map((m) => ({ size: m.size ?? "", colour: m.colour ?? "", n: m.by }))];
  }
  return cellsWas(all);
}

/* The form's `now` (opened on `saw`) on the product as it is, `had`, once the changes `done` were done to it. `told`: he
   was shown what another device made of it, so his number wins. */
function rebased(done: readonly Lost[], had: Product, saw: Product, now: Product, more: unknown, told: boolean): ProductChange {
  const [h, a, b] = [clean(had), clean(saw), limited(clean(now), clean(saw))];
  const his = productDiff(a, b, more);
  const fields = new Set([...done.flatMap((d) => Object.keys(d.set)), ...Object.keys(his?.set ?? {})]);
  /* no limit since a change of ours was more than a set number can be */
  if (h.unlimited && !b.unlimited && done.some((d) => d.moved?.some((m) => m.gone))) fields.add("unlimited");
  const shape = fields.has("sizes");
  const wasSaw = wasSize(a.sizes ?? [], his?.renamed);
  const inHad = (size: string, colour: string) => {
    const seen = wasSaw(size);
    const f = followed(done, seen?.name ?? size, colour, !size || !!seen);
    return { ...f, name: size && (seen || f.ours) ? sizeOf(h.sizes ?? [], f.size)?.name : undefined };
  };
  const renamed: Record<string, string> = {};
  if (shape)
    for (const z of b.sizes ?? []) {
      const old = [...new Set(["", ...(b.colours ?? []).map((c) => c.id), ...(a.colours ?? []).map((c) => c.id)])].map((c) => inHad(z.name, c).name).find((x) => x !== undefined);
      if (old !== undefined && old !== z.name) renamed[old] = z.name;
    }
  const back = Object.keys(renamed).length > 0;
  const kept = PRODUCT_GROUPS.filter((g) => fields.has(g[0]) && ((back && g[0] === "kind") || !same(pick(h, g), pick(b, g)))).flat();
  const c: ProductChange = { was: pick(h, kept), set: pick(b, kept), renamed };

  const [saws, hads] = [countsOf(a), countsOf(h)];
  const there = withFields(h, c);
  const cells = typeof there === "string" ? new Map<string, number>() : countsOf(there.next);
  c.stock = cellsOf(b).flatMap((x): Cell[] => {
    const s = saws.get(at(x.size ? (wasSaw(x.size)?.name ?? NONE) : "", x.colour));
    const f = inHad(x.size, x.colour);
    const n = x.size && f.name === undefined ? undefined : hads.get(at(f.name ?? "", x.colour));
    const cell = named(x.size, x.colour);
    if (!cells.has(at(shape ? x.size : (f.name ?? x.size), x.colour))) return told || s === x.n ? [] : [{ ...cell, was: s ?? null, set: x.n }];
    if (n === undefined) return [{ ...cell, was: null, set: pieces(f.ours ? x.n - (s ?? 0) - f.by : x.n) }];
    /* another device's own new cell */
    if (s === undefined && !f.ours) return n === x.n ? [] : [{ ...cell, was: told ? n : null, set: x.n }];
    /* the whole difference, also when there are fewer than that: some may have come back since */
    const by = x.n - (s ?? 0) - f.by;
    const was = Math.max(n, -by);
    return by ? [{ ...cell, was, set: Math.min(1_000_000, was + by) }] : [];
  });
  if (shape && !told && countedBy(h) !== countedBy(b)) c.stockWas = countedOn(done, a);
  return c;
}

/** What his Save sends after one that had no answer (`lost`) was done and gave `had`: he was told nothing was kept, so
    what he changed on or put back since `saw` goes from what that one made of it */
export const productOnTop = (lost: ItemSet, had: Product, saw: Product, now: Product, more?: unknown): (ItemSet & ProductChange) | null => sent(rebased(inOrder(lost as unknown as Lost), had, saw, now, more, false));

/** His form (`mine`, opened on `saw`) after his Save met a newer product (`now`): what he changed on it, the rest as it is
    now. `renamed`: his names for the sizes there now. His next Save goes from `now`. */
export function productOnForm(saw: Product, mine: Product, now: Product, more?: unknown): { item: Product; renamed: Record<string, string> } {
  const c = rebased([], now, saw, mine, more, true);
  const r = applyProduct(clean(now), c);
  return typeof r === "string" ? { item: clean(mine), renamed: {} } : { item: r.item, renamed: c.renamed ?? {} };
}

/* `d` with the ones before it, the first one first */
function inOrder(d: Lost): Lost[] {
  const all: Lost[] = [];
  for (let x: Lost | undefined = d; x; x = x.before) all.unshift(x);
  return all;
}
/** By how much each cell changed in all, from what his Save's answer says: the change, and the ones before it that had no
    answer and turned out to be done (memory.ts). A cell is named as in the last of them, one that is gone as he saw it. */
export function movedInAll(data: object): Moved[] {
  const done = inOrder(data as Lost);
  let all: Moved[] = [];
  done.forEach((d, i) => {
    const left = new Set(d.moved ?? []);
    const find = (gone: boolean, size?: string, colour?: string) => [...left].find((m) => !!m.gone === gone && (m.size ?? "") === (size ?? "") && (m.colour ?? "") === (colour ?? ""));
    /* the name a size had before all of them */
    const first = (size: string) => done.slice(0, i).reduceRight((name, b) => Object.keys(b.renamed ?? {}).find((x) => b.renamed?.[x] === name) ?? name, size);
    const went = (m: Moved): Moved => (m.gone && m.size ? { ...m, size: first(m.size) } : m);
    all = all.map((x) => {
      const gone = x.gone ? undefined : find(true, x.size, x.colour);
      const size = x.gone || gone || !x.size ? x.size : (d.renamed?.[x.size] ?? x.size);
      const m = gone ?? find(false, size, x.colour);
      if (!m) return { ...x, ...(size ? { size } : {}) };
      left.delete(m);
      return { ...went(m), by: x.by + m.by };
    });
    all.push(...[...left].map(went));
  });
  return all;
}

/** The change that takes a kept one back (null: nothing of it is there). `item` and `moved`: movedInAll of its answer. */
export function undoOf(c: ProductChange, item: Product, moved: readonly Moved[]): (ItemSet & ProductChange) | null {
  const renamed = Object.fromEntries(Object.entries(c.renamed ?? {}).map(([old, name]) => [name, old]));
  const now = viewOf(item) as unknown as Row;
  const kept = PRODUCT_GROUPS.filter((g) => Object.hasOwn(c.set, g[0]) && ((g[0] === "kind" && c.renamed) || !g.every((f) => same(now[f], c.was[f])))).flat();
  const back: ProductChange = { was: pick(item, kept), set: Object.fromEntries(kept.map((f) => [f, c.was[f] ?? null])), renamed };
  /* no limit by itself, for more pieces than a set number can be */
  if (item.unlimited && !Object.hasOwn(c.set, "unlimited") && moved.some((m) => m.gone && !m.size && !m.colour)) Object.assign(back, { was: { ...back.was, unlimited: true }, set: { ...back.set, unlimited: false } });
  const before = withFields(item, back);
  if (typeof before === "string") return null;
  const [cells, counts] = [countsOf(before.next), countsOf(item)];
  back.stock = moved.flatMap((m): Cell[] => {
    const size = m.size ? (m.gone ? m.size : (renamed[m.size] ?? m.size)) : "";
    const is = size ? (sizeOf(before.next.sizes ?? [], size)?.name ?? NONE) : "";
    if (!cells.has(at(is, m.colour ?? ""))) return [];
    /* one that is back says its number also when it had none: without it, it would keep what its colours have */
    if (m.gone) return [{ ...named(size, m.colour ?? ""), was: null, set: Math.abs(m.by) }];
    if (!m.by) return [];
    const n = counts.get(at(m.size ? (sizeOf(item.sizes ?? [], m.size)?.name ?? "") : "", m.colour ?? "")) ?? 0;
    return [{ ...named(size, m.colour ?? ""), was: n, set: n - m.by }];
  });
  if (countedBy(item) !== countedBy(before.next)) back.stockWas = cellsWas(cellsOf(item));
  return sent(back);
}

/* ---------------- a new one ---------------- */

/** What the form of a new product sends: every field, and every cell of its stock */
export function addOf(p: Product): { value: Row; stock: Cell[] } {
  const c = clean(p);
  return { value: pick(c, FIELDS), stock: cellsOf(c).map((x) => ({ ...named(x.size, x.colour), was: null, set: x.n })) };
}

/** The alerts of a new product while Diwan has them off */
const ALERT_START = { lowAt: 3, lowBy: "whatsapp", restockMin: 15, restockBy: "email" };

/* the cells without their colours: each size (or the product) with all its colours have */
function inOne(stock: readonly Cell[]): Cell[] {
  const all = new Map<string, number>();
  for (const c of stock) all.set(c.size ?? "", pieces((all.get(c.size ?? "") ?? 0) + c.set));
  return [...all].map(([size, set]) => ({ ...named(size, ""), was: null, set }));
}
/** A new product as it is kept. With colours off in Diwan it has none, and all the pieces he typed in them. */
export function newProduct({ value, stock }: { value: Row; stock: Cell[] }, id: number, now: number, off: Off = {}): ReturnType<typeof applyProduct> {
  const none = cleanProduct({ id, created: now, unlimited: true, ...ALERT_START });
  return none ? applyProduct(none, { was: pick(none, FIELDS), set: value, stock: off.colours ? inOne(stock) : stock }, off) : "invalid";
}

/** `n` new ids: above the last one given (`last`), every product's (a deleted one's too) and every one his own orders name,
    so an old sale never counts with a new product's name and cost */
export function nextProductIds(last: string | null, rows: readonly Row[], orders: string | null, n = 1): number[] {
  const named: unknown[] = rows.map((p) => p.id);
  try {
    const list: unknown = JSON.parse(orders ?? "[]");
    for (const o of Array.isArray(list) ? list : []) if (isObject(o) && Array.isArray(o.items)) named.push(...o.items.map((i: unknown) => (isObject(i) ? i.id : 0)));
  } catch {
    /* the orders can't be read: the last id given is above theirs */
  }
  const top = named.reduce<number>((m, id) => (typeof id === "number" && Number.isSafeInteger(id) ? Math.max(m, id) : m), Number(last) || 0);
  return Array.from({ length: n }, (_, i) => top + 1 + i);
}

/* ---------------- an own order's stock ---------------- */

/** One product line of an order. `at`: its place in the order. */
export type OrderLine = { at: number; id: number; name: string; qty: number; took: number; size?: string; colour?: LineColour; tookColours?: Record<string, number> };

/** The lines of an order that have a product, each with what it took */
export const orderLines = (items: readonly OrderItem[]): OrderLine[] =>
  items.flatMap((it, at) =>
    it.id === undefined ? [] : [{ at, id: it.id, name: it.name, qty: it.qty, took: it.took ?? it.qty, ...(it.size ? { size: it.size } : {}), ...(it.colour ? { colour: it.colour } : {}), ...(!it.colour && it.tookColours ? { tookColours: it.tookColours } : {}) }],
  );

const isRemoved = (p: unknown) => isObject(p) && typeof p.removed === "number";

/** An own order's pieces taken out of the saved products (`take`), or exactly what each line took given back. Taking is all
    or nothing: `short` names the lines with too little left. `lines`: with what each took now. `notBack`: the ones whose
    size or colour is there no more. `coloursOff`: a product in colours is left alone (it takes 0). */
export function orderStock<P>(products: readonly P[], lines: readonly OrderLine[], take: boolean, coloursOff = false): { ok: true; products: readonly P[]; lines: OrderLine[]; notBack: StockLine[] } | { ok: false; short: StockLine[] } {
  const told = (it: OrderLine & { gone?: true }, qty: number): StockLine => ({ name: it.name, qty, ...(it.gone ? { gone: true } : {}), ...(it.size ? { size: it.size } : {}), ...(it.colour ? { colour: { ar: it.colour.ar, en: it.colour.en } } : {}) });
  /* one deleted for good has nothing to take, and gets its pieces back in case he brings it back */
  const live = products.filter((p) => !isRemoved(p));
  if (!take) {
    const notBack = stockNotBack(live, [...lines]).map((it) => told(it, it.took));
    return { ok: true, products: takeStock([...products], lines.map((it) => ({ ...it, qty: -it.took }))) as P[], lines: [...lines], notBack };
  }
  const inColours = (id: number) => live.some((p) => isObject(p) && p.id === id && Array.isArray(p.colours) && p.colours.length > 0);
  const t = stockTaken(live, lines.map(({ tookColours: _was, ...it }) => (coloursOff && inColours(it.id) ? { ...it, qty: 0 } : it)));
  if (t.short.length) return { ok: false, short: t.short.map((it) => told(it, it.qty)) };
  const after = takeStock(live, t.lines.map((it) => ({ ...it, qty: it.took }))) as P[];
  let k = 0;
  return { ok: true, products: products.map((p) => (isRemoved(p) ? p : after[k++])), lines: t.lines.map((it, i) => ({ ...it, qty: lines[i].qty })), notBack: [] };
}

/* ---------------- the list and what can be done to it ---------------- */

/** For LISTS in kinds.ts */
export const productList: ListRule<Product> = { key: "seen-products", clean: cleanProduct, groups: PRODUCT_GROUPS, added: (p) => addOf({ ...p, id: 1 } as Product), diff: productDiff, onTop: productOnTop };

/** What the ops need of the server, for `Facts` in ops.ts: Diwan's settings, and the products a customer's order names,
    of the ones whose Undo of a new product is asked */
export type ProductFacts = { alertsOff?: boolean; coloursOff?: boolean; ordered?: readonly string[] };
const offOf = ({ facts }: Ctx): Off => {
  const f = facts as ProductFacts;
  return { alerts: f.alertsOff, colours: f.coloursOff };
};

/** The address of what is done to several products at once */
export const MANY = "many";
/** The most of them in one request */
export const MANY_MAX = 5000;
type Part<P> = P & { op: string; kind: ListKind; id: string };
type Many = Part<{ ids?: number[] }>;

const isCount = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 1_000_000;
const areCells = (v: unknown, numbers: readonly string[], ok: (c: Row) => boolean) =>
  Array.isArray(v) && v.length <= (SIZE_MAX.count + 1) * (COLOUR_MAX.count + 1) &&
  v.every((c) => isObject(c) && hasExactly(c, numbers, ["size", "colour"]) && ok(c) && [c.size, c.colour].every((x) => x === undefined || typeof x === "string"));
const isCells = (v: unknown): v is Cell[] => areCells(v, ["was", "set"], (c) => (c.was === null || isCount(c.was)) && isCount(c.set));
const isCellsWas = (v: unknown): v is CellWas[] => areCells(v, ["was"], (c) => isCount(c.was));
const isRenamed = (v: unknown): v is Record<string, string> => {
  const names = isObject(v) ? Object.values(v) : [];
  return names.length > 0 && names.length <= SIZE_MAX.count && names.every((n) => typeof n === "string" && n) && new Set(names).size === names.length;
};
/* a line of an order, its words as an order keeps them: the answer says them again, so none may be longer */
const isOrderLine = (l: unknown): l is OrderLine =>
  isObject(l) && hasExactly(l, ["at", "id", "name", "qty", "took"], ["size", "colour", "tookColours"]) && isCount(l.at) && Number.isSafeInteger(l.id) && typeof l.name === "string" && l.name.length <= PRODUCT_MAX.name && isCount(l.qty) && isCount(l.took) &&
  (l.size === undefined || l.size === sizeName(l.size)) &&
  (l.colour === undefined || (isObject(l.colour) && hasExactly(l.colour, ["id", "ar", "en"], ["hex"]) && Object.values(l.colour).every((x) => typeof x === "string" && x.length <= COLOUR_MAX.name))) &&
  (l.tookColours === undefined || (isObject(l.tookColours) && Object.keys(l.tookColours).length <= COLOUR_MAX.count && Object.entries(l.tookColours).every(([c, n]) => !!c && colourIdOf(c) === c && isCount(n))));
/* one product by its address, or several with their ids */
const readMany = (v: Row, more: readonly string[] = [], maybe: readonly string[] = []): Op | null => {
  if (v.id !== MANY) return hasExactly(v, ["op", "kind", "id", ...more], maybe) && !more.length ? (v as Op) : null;
  const ids = v.ids;
  return hasExactly(v, ["op", "kind", "id", "ids", ...more]) && Array.isArray(ids) && ids.length > 0 && ids.length <= MANY_MAX && ids.every((x) => Number.isSafeInteger(x)) && new Set(ids).size === ids.length ? (v as Op) : null;
};

/* Each named row as `f` makes it, or the word for why not (`missing`: for one that is not there). Several: a word for
   each that was not simply done; one: said as any other change ("already" is done). */
async function each(held: Held, op: Many, f: (row: Row) => Row | string, missing = "gone"): Promise<Did | Not | undefined> {
  const rows = await held.rows(op.kind);
  const said = new Map((op.ids ?? [op.id]).map((id) => [String(id), missing]));
  let changed = false;
  const next = rows.map((row) => {
    const id = String(row.id);
    if (!said.has(id)) return row;
    const r = f(row);
    if (typeof r === "string") {
      said.set(id, r);
      return row;
    }
    said.delete(id);
    changed = true;
    return r;
  });
  const no = op.ids ? undefined : said.get(op.id);
  if (no && no !== "already") return { no: no === "gone" ? "changed" : no };
  if (changed) held.setRows(op.kind, next);
  return said.size ? { outcomes: Object.fromEntries(said) } : undefined;
}
const without = (row: Row, field: string): Row => Object.fromEntries(Object.entries(row).filter(([f]) => f !== field));

/** What the Undo of a new product names of it: all of it, so one that sold or changed since stays */
export const undoAddOf = (p: Product): Row => ({ ...pick(p, FIELDS), stock: cellsOf(p) });

/** For OPS in ops.ts. The plan's room, the form's own checks (a price, a name, ...) and the stock history are the
    server's, on the outcome (server/store/rules/products.ts); the answer's `moved` says what each cell really changed by. */
export const productOps: Readonly<Record<string, OpRule>> = {
  add: {
    once: true,
    read: (v) => {
      const value = v.value;
      return hasExactly(v, ["op", "kind", "id", "value", "stock"], ["last"]) && TEMP_ID.test(String(v.id)) && (!Object.hasOwn(v, "last") || v.last === true) && isObject(value) && hasExactly(value, FIELDS) && isCells(v.stock) ? (v as Op) : null;
    },
    /* `last`: the setup's own product goes after the others */
    async run(held, op: Part<{ value: Row; stock: Cell[]; last?: true }>, ctx: Ctx) {
      const rows = await held.rows(op.kind);
      const [id] = nextProductIds(await held.text(PRODUCT_LAST_ID), rows, await held.text("seen-orders"));
      const r = newProduct(op, id, ctx.now, offOf(ctx));
      if (typeof r === "string") return { no: r };
      held.put(PRODUCT_LAST_ID, String(id));
      const row = r.item as unknown as Row;
      held.setRows(op.kind, op.last ? [...rows, row] : [row, ...rows]);
      return { data: { moved: r.moved } };
    },
  },
  set: {
    counts: (op) => Array.isArray(op.stock) && op.stock.length > 0,
    read(v) {
      /* several: only shown or hidden */
      if (v.id === MANY) return isObject(v.set) && hasExactly(v.set, ["hidden"]) && typeof v.set.hidden === "boolean" ? readMany(v, ["set"]) : null;
      if (!hasExactly(v, ["op", "kind", "id", "was", "set"], ["renamed", "stock", "stockWas"]) || !isObject(v.was) || !isObject(v.set)) return null;
      const fields = Object.keys(v.set).length || Object.keys(v.was).length;
      return (fields ? wholeGroups(views, v.was, v.set) : v.stock !== undefined) && (v.stock === undefined || (isCells(v.stock) && v.stock.length)) && (v.stockWas === undefined || isCellsWas(v.stockWas)) && (v.renamed === undefined || isRenamed(v.renamed)) ? (v as Op) : null;
    },
    async run(held, op: Part<ProductChange & { ids?: number[] }>, ctx: Ctx) {
      if (op.ids) {
        const { hidden } = op.set;
        return each(held, op, (row) => {
          const p = isRemoved(row) ? null : cleanProduct(row);
          if (!p) return "gone";
          if (p.hidden === hidden) return "already";
          /* one on show needs a price */
          return !hidden && p.price === null ? "price" : { ...row, hidden };
        });
      }
      const rows = await held.rows(op.kind);
      const at = rows.findIndex((x) => String(x.id) === op.id);
      const p = at < 0 || isRemoved(rows[at]) ? null : cleanProduct(rows[at]);
      if (!p) return { no: "changed" };
      const r = applyProduct(p, op, offOf(ctx));
      if (typeof r === "string") return { no: r };
      if (r.item !== p) held.setRows(op.kind, rows.map((x, i) => (i === at ? (r.item as unknown as Row) : x)));
      return { data: { moved: r.moved } };
    },
  },
  bin: {
    read: (v) => readMany(v),
    run: (held, op: Many, { now }) => each(held, op, (row) => (isRemoved(row) ? "gone" : inBin(row) ? "already" : { ...row, deletedAt: now })),
  },
  unbin: {
    read: (v) => readMany(v),
    run: (held, op: Many) => each(held, op, (row) => (isRemoved(row) ? "gone" : inBin(row) ? without(row, "deletedAt") : "already")),
  },
  /* for good, only out of the bin; `was`: the Undo of a new one, which then goes completely */
  remove: {
    read: (v) => (Object.hasOwn(v, "was") && !(isObject(v.was) && hasExactly(v.was, [...FIELDS, "stock"])) ? null : readMany(v, [], ["was"])),
    async run(held, op: Part<{ ids?: number[]; was?: Row }>, { now, facts }) {
      const { was } = op;
      if (!was) return each(held, op, (row) => (isRemoved(row) ? "already" : inBin(row) ? { ...row, removed: now } : "changed"), "already");
      const rows = await held.rows(op.kind);
      const row = rows.find((x) => String(x.id) === op.id);
      const p = row && !isRemoved(row) ? cleanProduct(row) : null;
      if (!p) return;
      const is = undoAddOf(p);
      /* one with no limit takes no pieces of an order: only the order itself says it sold */
      if (p.soldOnline || facts.ordered?.includes(op.id) || Object.keys(was).some((f) => !same(is[f], was[f]))) return { no: "changed" };
      held.setRows(op.kind, rows.filter((x) => x !== row));
    },
  },
  restore: {
    read: (v) => readMany(v),
    run: (held, op: Many) => each(held, op, (row) => (isRemoved(row) ? without(row, "removed") : "already")),
  },
  /* the stock of an own order, at /products/order-<number> */
  "order-stock": {
    once: true,
    read: (v) =>
      hasExactly(v, ["op", "kind", "id", "take", "lines"]) && /^order-\d{1,9}$/.test(String(v.id)) && typeof v.take === "boolean" && Array.isArray(v.lines) && v.lines.length > 0 && v.lines.length <= ORDER_LIMITS.lines && v.lines.every(isOrderLine)
        ? (v as Op)
        : null,
    async run(held, op: Part<{ take: boolean; lines: OrderLine[] }>, ctx: Ctx) {
      const r = orderStock(await held.rows(op.kind), op.lines, op.take, offOf(ctx).colours);
      if (!r.ok) return { no: "short", more: { short: r.short } };
      held.setRows(op.kind, r.products);
      return { data: { lines: r.lines, notBack: r.notBack } };
    },
  },
};
