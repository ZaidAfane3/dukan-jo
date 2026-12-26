/* The Orders page's list of store orders (Orders.tsx): how the server's pages join the orders already here, and which
   orders a page read a moment ago can no longer speak for. No React and no browser APIs. */

type Listed = { serverId?: string; archived?: number };

/** Which store orders changed here since a request for a list began. Such a list may have been read before the server
    saved the change, so its row for that order is not taken: the next check brings the server's truth. */
export function changeLog() {
  let turn = 0;
  const log = new Map<string, { going: number; done: number }>();
  const newer = (x: { going: number; done: number } | undefined, began: number) => !!x && (x.going > 0 || x.done > began);
  return {
    /** the moment a request for a list begins */
    now: () => ++turn,
    /** a change of these orders goes to the server / was answered (kept, refused or not reached) */
    start: (ids: readonly string[]) => ids.forEach((id) => log.set(id, { done: 0, ...log.get(id), going: (log.get(id)?.going ?? 0) + 1 })),
    end: (ids: readonly string[]) => {
      turn += 1;
      ids.forEach((id) => log.set(id, { going: Math.max(0, (log.get(id)?.going ?? 0) - 1), done: turn }));
    },
    /** whether the order changed here after that moment (or its change is still on its way) */
    since: (began: number) => (id: string | undefined) => id !== undefined && newer(log.get(id), began),
    /** whether any order did */
    anySince: (began: number) => [...log.values()].some((x) => newer(x, began)),
  };
}
type Newer = (id: string | undefined) => boolean;
const never: Newer = () => false;

/** The server's rows added to those already loaded: a row loaded again replaces its older copy, and none is dropped here
    (the newest page moves on as new orders come in, and the older pages loaded stay). `gone` takes out the ones that left
    the board since. `newer` (changeLog since): the orders whose row here is newer than the answer's. */
export function upsert<T extends Listed>(list: T[], got: T[], newer: Newer = never): T[] {
  const rows = got.filter((r) => !newer(r.serverId));
  const fresh = new Map(rows.map((r) => [r.serverId, r]));
  const have = new Set(list.map((x) => x.serverId));
  return [...list.map((x) => fresh.get(x.serverId) ?? x), ...rows.filter((r) => !have.has(r.serverId))];
}

/** The list started again from the server's rows, the orders with a newer row here keeping it */
export function restart<T extends Listed>(list: T[], got: T[], newer: Newer = never): T[] {
  return [...got.filter((r) => !newer(r.serverId)), ...list.filter((x) => newer(x.serverId))];
}

/** The board's check read every board order from the newest down to its last page (`more`: older pages are still there):
    a store order loaded before, in that stretch, still on the board here and missing from the answer has left the board
    (archived when his time passed, or from another tab or device), so it goes, and its card with it. Orders older than
    the stretch, ones already in the archive here (a cancelled one the status picked shows), and ones changed here since
    the check began are kept. */
export function gone<T extends Listed>(list: T[], fetched: T[], more: boolean, newer: Newer = never): T[] {
  const seen = new Set(fetched.flatMap((x) => (x.serverId ? [x.serverId] : [])));
  const floor = more && seen.size ? [...seen].map((id) => BigInt(id)).reduce((a, b) => (b < a ? b : a)) : null;
  const kept = list.filter((x) => !x.serverId || !!x.archived || newer(x.serverId) || seen.has(x.serverId) || (floor !== null && BigInt(x.serverId) < floor));
  return kept.length === list.length ? list : kept;
}

/** An archive list's page (`got`) against the orders already here: the server's row replaces an older copy of the same
    order (none is added), and one that was in that list by its copy here (`inList`), in the stretch the page covers, and
    is not in the answer has left it (moved from another tab or device), so its old copy goes. `more`: older pages are
    still there; `before`: the page holds only orders older than that one. Orders with a newer row here are kept. */
export function settle<T extends Listed>(list: T[], got: T[], inList: (x: T) => boolean, more: boolean, newer: Newer, before?: string): T[] {
  const fresh = new Map(got.flatMap((x) => (x.serverId ? [[x.serverId, x] as const] : [])));
  const floor = more && fresh.size ? [...fresh.keys()].map((id) => BigInt(id)).reduce((a, b) => (b < a ? b : a)) : null;
  const covered = (id: string) => (floor === null || BigInt(id) >= floor) && (!before || BigInt(id) < BigInt(before));
  return list.flatMap((x) => {
    const id = x.serverId;
    if (!id || newer(id)) return [x];
    const now = fresh.get(id);
    return now ? [now] : inList(x) && covered(id) ? [] : [x];
  });
}

/** The list with an order just moved: in its place, or added when the list did not have it (opened from the archive's
    chips) and it is on the board now */
export function placeMoved<T extends Listed>(list: T[], moved: T): T[] {
  if (list.some((x) => x.serverId === moved.serverId)) return list.map((x) => (x.serverId === moved.serverId ? moved : x));
  return moved.archived ? list : [...list, moved];
}

/** The board's counts after an order went from one status and place to another (`onBoard`: counted in its status) */
export function countMove<K extends string>(c: Record<K, number>, from: { status: K; onBoard: boolean }, to: { status: K; onBoard: boolean }): Record<K, number> {
  if (from.status === to.status && from.onBoard === to.onBoard) return c;
  const out = { ...c };
  if (from.onBoard) out[from.status] = Math.max(0, out[from.status] - 1);
  if (to.onBoard) out[to.status] += 1;
  return out;
}

/** How long a second press on an order's move does nothing (a double click: the button already names the next stage) */
export const MOVE_HOLD_MS = 700;

/** One move of an order at a time: held for MOVE_HOLD_MS, and a store order also until the server answered */
export function moveHolds(now: () => number = Date.now) {
  const held = new Map<string, { until: number; waits: boolean }>();
  return {
    busy: (key: string) => {
      const h = held.get(key);
      return !!h && (h.waits || now() < h.until);
    },
    take: (key: string, waits: boolean) => void held.set(key, { until: now() + MOVE_HOLD_MS, waits }),
    /** answered: a move that was made keeps the rest of its short hold; one refused or not reached is free at once */
    answered: (key: string, made: boolean) => {
      const h = held.get(key);
      if (h && made) h.waits = false;
      else held.delete(key);
    },
  };
}
