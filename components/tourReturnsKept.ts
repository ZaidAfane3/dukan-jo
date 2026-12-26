import { hereValue, setHereValues } from "./pageStorage";
import type { StoreReturns } from "./returnRules";
import type { MerchantReturn } from "@/server/returns";

/* the tour's return requests (components/OrderReturns.tsx) and their settings, kept in this tab */
export type TourReturns = { settings: StoreReturns & { on: boolean }; list: MerchantReturn[] };
export const TOUR_RETURNS_KEY = "seen-tour-returns";

/** The tour's return requests and settings, as kept in its storage */
export function readTourReturns(): TourReturns {
  try {
    const v = JSON.parse(hereValue(TOUR_RETURNS_KEY) ?? "null") as TourReturns | null;
    if (v && Array.isArray(v.list) && v.settings) return v;
  } catch {
    /* none kept */
  }
  return { settings: { on: true, ask: true, days: 7, except: [], digital: false }, list: [] };
}
/** (no room: it stays as it was) */
export const saveTourReturns = (v: TourReturns): void => void setHereValues({ [TOUR_RETURNS_KEY]: JSON.stringify(v) });
