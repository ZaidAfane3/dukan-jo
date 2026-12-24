/* The setup's product step (Onboarding.tsx): the product it makes is one of his list, sent in one request with the
   setup's own copy of it. */

import { cleanProduct, money, productProblems, type Product } from "./records";
import { kindHasSizes, kindShips, sizeOf, type ProductKind, type SizeStock } from "./safeOrder";
import type { Outcome } from "./store/backend";
import { addItem, kindNow, setItem } from "./store/memory";
import { tempId, type Op } from "./store/ops";

/** The setup step's product, as the step fills its fields. `colours`: the product in the list has colours (added on the
    Products page): its stock is kept colour by colour, so the step shows its kind and stock and never changes them.
    `from` on a size: the name it had when the step opened */
export type SetupProduct = { kind: ProductKind; name: string; price: string; quantity?: number; image?: string | null; description?: string; sizes?: (SizeStock & { from?: string })[]; shipping?: boolean; colours?: boolean };

const inList = (id: number | undefined) => (id === undefined ? undefined : kindNow("products")?.find((it) => it.id === id && !it.deletedAt));

/** The product the setup made, as it is now in the product list (it may have sold, or been changed on the Products page
    since), in the step's own shape; null when it is no longer there (deleted, or in the bin): the step then makes a new
    one. His products have to be known (store/memory.ts). */
export function setupProductNow(id: number): (SetupProduct & { id: number }) | null {
  const x = inList(id);
  if (!x) return null;
  const kind = x.kind ?? "standard";
  return {
    id: x.id,
    kind,
    name: x.name,
    price: x.price === null ? "" : String(x.price),
    ...(kindHasSizes(kind) ? { sizes: x.sizes ?? [] } : x.unlimited ? {} : { quantity: x.quantity }),
    ...(kindShips(kind) && !x.shipping ? { shipping: false } : {}),
    image: x.images?.[0] ?? null,
    description: x.description,
    ...(x.colours?.length ? { colours: true } : {}),
  };
}

/* The number he typed, on the one the product has: the step goes on showing what it opened with, also when some sold and it
   was kept meanwhile, so what counts is by how much he changed it */
const typedOn = (typed: number, showed: number | undefined, has: number | undefined) => (showed === undefined || has === undefined ? typed : Math.max(0, has + typed - showed));
/* the same size by the name it had when the step opened */
const idOf = (z: { name: string; from?: string }) => z.from ?? z.name;
function typedSizes(p: SetupProduct, old: Product | undefined, was: SetupProduct | undefined): SizeStock[] {
  return (p.sizes ?? []).map((z) => {
    const showed = was?.sizes?.find((x) => idOf(x) === idOf(z));
    return { ...z, quantity: typedOn(z.quantity, showed?.quantity, showed && sizeOf(old?.sizes ?? [], showed.name)?.quantity) };
  });
}

/** The product as the step wants it, through the same checks as one saved on the Products page: over the one it made
    before (`old`, as it was when the step opened or was last kept), or a new one. `opened`: that product as the step
    showed it. Over an old one, only what he changed in the step is his: a field he left as it was keeps the product's own
    value. `held`: the product has colours by now.
    A product with colours keeps its stock colour by colour (safeOrder withColourTotals makes its totals from them): the
    step never changes its kind, sizes, quantity or "no limit" (the step shows them locked; this holds even if it was given
    colours on the Products page after the step opened). Its name, price, picture, description and delivery still change.
    Null: not a product the Products page would keep. */
function setupProductOver(p: SetupProduct, old: Product | undefined, opened: SetupProduct | undefined, held: boolean): Product | null {
  const was = old ? opened : undefined;
  /* the kind the product will have: a product in colours keeps its own */
  const kind = held && old ? old.kind ?? "standard" : p.kind;
  const plain = (z: SetupProduct["sizes"]) => JSON.stringify((z ?? []).map(({ name, quantity }) => [name, quantity]));
  const kindChanged = !held && (!was || was.kind !== p.kind);
  const stockChanged = !held && (kindChanged || plain(p.sizes) !== plain(was?.sizes) || p.quantity !== was?.quantity);
  const shipChanged = kindChanged || (p.shipping !== false) !== (was?.shipping !== false);
  const stock = stockChanged || !old
    ? {
        /* the kind picked in setup, as on the Products page: clothing and shoes keep their sizes (their stock is the sizes',
           cleanProduct adds them up). No quantity in setup means the stock has no limit (said with `unlimited`, never
           with a made-up count) */
        sizes: kindHasSizes(p.kind) ? typedSizes(p, old, was) : [],
        quantity: p.quantity === undefined ? old?.quantity ?? 0 : typedOn(p.quantity, was?.quantity, old?.unlimited ? undefined : old?.quantity),
        unlimited: !kindHasSizes(p.kind) && p.quantity === undefined,
      }
    : {};
  const next = cleanProduct({
    ...(old ?? { created: Date.now(), shipping: true, id: 1 }),
    /* a size chart added on the Products page stays; a kind that is not shipped is never shipped */
    kind: kindChanged || !old ? kind : old.kind,
    ...stock,
    ...(shipChanged || !old ? { shipping: kindShips(kind) && p.shipping !== false } : {}),
    ...(!was || p.name !== was.name ? { name: p.name } : {}),
    ...(!was || money(p.price) !== money(was.price) ? { price: money(p.price) } : {}),
    /* the description written in setup; none given keeps the one the product has */
    ...(!was || p.description !== was.description ? { description: p.description ?? old?.description ?? "" } : {}),
    ...(!was || (p.image ?? null) !== (was.image ?? null) ? { images: p.image ? [p.image, ...(old?.images ?? []).slice(1)] : (old?.images ?? []).slice(1) } : {}),
  });
  /* the same rules as the Products page: no product is made without a photo, a name or a price */
  return !next || productProblems(next).length ? null : next;
}

/** The step's Save: the product, and `also` (the setup's copy of it) in the same request; the server gives a new one's id
    to the copy. It remembers the product it last kept, so another Save changes that same one, against what was kept then,
    and never adds a second. What goes is what he changed since he saw it (setItem), so stock sold since, or a change made
    on the Products page, is never put back. */
export function setupProductSaver(opened: (SetupProduct & { id?: number }) | null) {
  let last = opened;
  let saw = inList(opened?.id);
  const id = tempId();
  return async (p: SetupProduct, also: Op[]): Promise<Outcome> => {
    const now = inList(last?.id);
    const old = now && (saw ?? now);
    const next = setupProductOver(p, old, last ?? undefined, !!now?.colours?.length);
    if (!next) return { result: "refused" };
    const renamed = Object.fromEntries((p.sizes ?? []).flatMap((z) => (z.from ? [[z.from, z.name]] : [])));
    const r = await (old ? setItem("products", old, next, { more: renamed, also }) : addItem("products", id, next, { last: true, also }));
    const kept = r.result === "ok" ? r.items?.products?.[0]?.value : undefined;
    if (r.result === "ok") {
      last = { ...p, id: kept?.id ?? last?.id };
      saw = kept ?? inList(last.id);
    } else if (r.result === "changed" && r.items?.products) saw = r.items.products[0]?.value ?? undefined;
    return r;
  };
}
