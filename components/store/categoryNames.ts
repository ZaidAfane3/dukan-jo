import { renamedCats } from "../discounts";
import type { CategoryRenames } from "../storefront/categories";
import { designHolders } from "./design";
import type { Kind, Row } from "./kinds";
import type { Held } from "./ops";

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
