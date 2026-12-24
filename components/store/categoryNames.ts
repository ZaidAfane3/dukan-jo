import { renamedCats } from "../discounts";
import type { CategoryRenames } from "../storefront/categories";
import { designHolders } from "./design";
import { hasExactly } from "./item";
import type { Kind, Row } from "./kinds";
import type { Held, Op, OpRule } from "./ops";

/** The kinds that keep a category by its name, each with how its names are changed when he renames or deletes one */
export const HOLDERS: readonly { kind: Kind; rename: (held: Held, renames: CategoryRenames) => Promise<void> }[] = [
  {
    kind: "discounts",
    /* the removed ones too: one brought back names no category that is gone */
    async rename(held, renames) {
      const rows = await held.rows("discounts");
      const next = rows.map((r) => renamedCats(r, renames) as Row);
      if (next.some((r, i) => r !== rows[i])) held.setRows("discounts", next);
    },
  },
  ...designHolders,
];

/** The id of the command: it names no discount */
export const CATEGORIES = "categories";
const isRename = (v: unknown): v is [string, string | null] => Array.isArray(v) && v.length === 2 && typeof v[0] === "string" && !!v[0] && (v[1] === null || (typeof v[1] === "string" && !!v[1]));

/** He renamed or deleted categories (storefront/categories.ts categoryRenames), in every place of HOLDERS. Two names
    swapped would be swapped back by a second time: it is `once`. */
export const renameCategories: OpRule = {
  once: true,
  read: (v) => (v.id === CATEGORIES && hasExactly(v, ["op", "kind", "id", "renames"]) && Array.isArray(v.renames) && v.renames.length > 0 && v.renames.every(isRename) ? (v as Op) : null),
  async run(held, op: { renames: [string, string | null][] }) {
    const renames: CategoryRenames = new Map(op.renames);
    for (const h of HOLDERS) await h.rename(held, renames);
  },
};
