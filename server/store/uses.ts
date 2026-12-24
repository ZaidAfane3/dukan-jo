import { usesCounted, type UseMove } from "@/components/discounts";
import { discountList } from "@/components/store/discounts";
import { parsed } from "../rowValues";
import type { Client } from "./rules/context";
import { changeValue, savedValue } from "./values";

/** Counts uses of his discounts, in the caller's transaction under the store-order lock (71002). Says whether anything
    changed: the caller then gives the change its number, last of all (values.ts bumpRev). */
export async function countUses(c: Client, accountId: string, moves: readonly UseMove[]): Promise<boolean> {
  if (!moves.length) return false;
  const text = await savedValue(c, accountId, discountList.key, "hold");
  const list = parsed(text);
  if (!Array.isArray(list)) return false;
  const next = JSON.stringify(usesCounted(list, moves));
  if (next === text) return false;
  await changeValue(c, accountId, discountList.key, next);
  return true;
}
