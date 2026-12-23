import { shipCityOf, type BastahShip } from "@/components/diwan/platformSettings";

/* Two staff with one card open: a save sends `was`, the value its card loaded, and is refused (409 "changed") when the
   saved one is another by then, so nobody undoes a save he never saw (Diwan's settings, ready answers, unsubscribe page). */

/* the same text whatever the order of the fields */
const textOf = (v: unknown): string =>
  JSON.stringify(v, (_k, x: unknown) =>
    x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) : x,
  ) ?? "";

/** Whether two saved values are the same */
export const sameValue = (a: unknown, b: unknown): boolean => textOf(a) === textOf(b);

/** Whether what is saved (`now`) is another than the one a form was filled from (`was`). A request without `was` (a page
    opened before forms sent it) is never refused. */
export const changedMeanwhile = (was: unknown, now: unknown): boolean => was !== undefined && !sameValue(was, now);

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/** Whether `a` and `b` agree on the fields named (null: on all of it). `ship`: Bastah Ship's saved value, when it is that
    setting: a speed's city renamed since is still that city, and one taken off the list is in neither. */
export function sameFields(a: unknown, b: unknown, fields: string[] | null, ship: BastahShip | null = null): boolean {
  const cities = (s: unknown) =>
    isObj(s) && Array.isArray(s.cities) ? { ...s, cities: s.cities.flatMap((x) => (typeof x === "string" ? (shipCityOf(ship!, x)?.en ?? []) : [])) } : s;
  const cut = (v: unknown) => {
    if (!isObj(v)) return v;
    const x: Record<string, unknown> = fields ? Object.fromEntries(fields.map((f) => [f, v[f] ?? null])) : { ...v };
    if (ship && isObj(x.levels)) x.levels = { ...x.levels, express: cities(x.levels.express), sameDay: cities(x.levels.sameDay) };
    return x;
  };
  return sameValue(cut(a), cut(b));
}
