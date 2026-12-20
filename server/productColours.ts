import type { PoolClient } from "pg";
import { cleanColours } from "@/components/records";
import { isUnlimited, productColours, productSizes, withColourTotals } from "@/components/safeOrder";
import { readSetting } from "./settings";

/* Product colours (owner, 16 Dec 2026; components/safeOrder.ts "colours"). A save of the products ("seen-products") is
   checked here before it is kept: each product's colours are cleaned (an id, a name, a swatch, at most 12, their own
   pictures only when the product has a picture for each colour, a whole stock per colour or per size) and the product's
   totals are made from them, so a page that sent other totals can't sell more than its colours have. While Diwan has
   colours off (platform setting product_colours) the page hides them, and the server does not take colours from a save
   either: each product keeps the colours it has on the server (none for a new one), with its totals made from them, so
   nothing saved is deleted and an old tab can't change them or the stock they hold. */

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);
const parse = (v: string | undefined): unknown => {
  try {
    return v ? JSON.parse(v) : null;
  } catch {
    return null;
  }
};

/* one product with its colours as cleaned (left out when it has none) */
function withCleanColours(p: Obj): Obj {
  const colours = cleanColours(p);
  const { colours: _c, colourPics: _p, ...rest } = p;
  if (!colours.length) return rest;
  return withColourTotals({ ...rest, colours, ...(p.colourPics === true ? { colourPics: true } : {}) });
}

/* whether a product's stock is in its colours (what a sale takes from): it has colours and a limit, or sizes */
const heldByColours = (p: Obj): boolean => productColours(p).length > 0 && !(isUnlimited(p) && !productSizes(p).length);

/** The products to keep from a save: colours cleaned and the totals made from them, or with Diwan's switch off the
    colours the server already has put back (their stock counts again once the switch is back on). Run inside the save's
    transaction. Gives the same text when nothing changed. */
export async function keepProductColours(c: { query: PoolClient["query"] }, accountId: string, value: string): Promise<string> {
  const incoming = parse(value);
  if (!Array.isArray(incoming)) return value;
  /* through the caller's connection (r3 PR #47: a read through the pool while it holds one, server/settings.ts Reader) */
  const on = (await readSetting("product_colours", c)).on;
  if (on && !value.includes('"colour')) return value;
  let stored = new Map<unknown, Obj>();
  if (!on) {
    const { rows } = await c.query(`SELECT value FROM store_data WHERE account_id = $1 AND key = 'seen-products'`, [accountId]);
    const was = parse(rows[0]?.value as string | undefined);
    stored = new Map((Array.isArray(was) ? was : []).filter(isObj).map((p) => [p.id, p]));
  }
  let changed = false;
  const out = incoming.map((p) => {
    if (!isObj(p)) return p;
    let next: Obj = p;
    if (on) {
      if (p.colours === undefined && p.colourPics === undefined) return p;
      next = withCleanColours(p);
    } else {
      /* the colours kept, and the totals made from them again: the page can't show colours now, so a quantity it sent
         for a product in colours would let the store sell more (or less) than its colours hold (the product form locks
         that stock while colours are off) */
      const was = stored.get(p.id);
      const { colours: _c, colourPics: _p, ...rest } = p;
      next = was && Array.isArray(was.colours) ? withColourTotals({ ...rest, colours: was.colours, ...(was.colourPics === true ? { colourPics: true } : {}) }) : rest;
      /* that stock is the server's, with every online sale (and cancel) up to now already in it, so the product also
         takes the server's online-sales count: with the page's older count, mergeOnlineSales would take the sales since
         its copy again (Black 10, White 10, 3 sold: 14 left instead of 17), or give a cancel back twice. Only when the
         colours really hold the stock, on the server and in what is kept (not a product with no limit and no sizes,
         whose colours no sale takes from): otherwise the page's own count stays, as for a product without colours. */
      if (was && heldByColours(was) && heldByColours(next)) {
        const { soldOnline: _s, ...own } = next;
        next = was.soldOnline !== undefined ? { ...own, soldOnline: was.soldOnline } : own;
      }
    }
    if (JSON.stringify(next) !== JSON.stringify(p)) changed = true;
    return next;
  });
  return changed ? JSON.stringify(out) : value;
}
