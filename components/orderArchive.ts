/* The order archive's rules (the Orders board, the Archive page, the server: server/storeOrders.ts). Plain TypeScript
   with no browser APIs, so the server and the pages share one rule.

   A delivered order leaves the merchant's board for the archive: when he drags it onto «الأرشيف» (or archives it from
   the selection bar), or by itself once the time he chose on the Archive page has passed since it was delivered (or
   since he put it back on the board). Archiving only hides it from the board: it stays a delivered order for the home
   page and Reports, and it can always be put back.

   A cancelled or refunded order goes to the archive by itself the moment it gets that status (owner, 14 Dec 2026:
   there is nothing left to do with it). Put back on the board, it follows the delivered orders' rule from then on (his
   time counts from when he put it back). Nothing is deleted: it stays a cancelled or refunded order everywhere.

   Diwan decides whether there is an archive at all and the time a store starts with (platform setting
   'order_archive', components/diwan/platformSettings.ts). Undecided (owner, 13 Dec 2026): two days is a sample default
   staff change in Diwan. Switched off, nothing is hidden (every order shows on the board), the Archive page and the drop
   box go away, and the server refuses to archive or put back. */

/** The times a merchant can choose, in hours, in the mock-up's order; 0: only when he moves them himself */
export const ARCHIVE_HOURS = [48, 72, 168, 336, 720, 0] as const;

/** The most orders one request moves to or from the archive (server/storeOrders.ts archiveStoreOrders) */
export const ARCHIVE_BATCH = 500;

/** Moves `ids` to the archive in requests of ARCHIVE_BATCH, one after another. `send` gives whether its part was moved;
    a part that was not (refused, or offline) leaves the others as they are. Gives the ids that did not move. */
export async function archiveInBatches(ids: string[], send: (part: string[]) => Promise<boolean>): Promise<string[]> {
  const left: string[] = [];
  for (let i = 0; i < ids.length; i += ARCHIVE_BATCH) {
    const part = ids.slice(i, i + ARCHIVE_BATCH);
    if (!(await send(part).catch(() => false))) left.push(...part);
  }
  return left;
}

/** Diwan's setting: whether merchants have an archive, and the time a store starts with until its merchant chooses */
export type ArchiveSetting = { on: boolean; hours: number };
/** Sample values (owner, 13 Dec 2026: not decided yet) */
export const ARCHIVE_DEFAULT: ArchiveSetting = { on: true, hours: 48 };

/** One of the times above (sent as a number or a numeric string), or null */
export function archiveHoursOf(v: unknown): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" && /^\d{1,4}$/.test(v.trim()) ? Number(v.trim()) : NaN;
  return (ARCHIVE_HOURS as readonly number[]).includes(n) ? n : null;
}

/** The statuses that go to the archive at once, the moment an order gets one of them */
export const ARCHIVED_AT_ONCE = ["cancelled", "refunded"] as const;
/** Whether an order with this status is archived at once (cancelled or refunded) */
export const archivedAtOnce = (status: string) => (ARCHIVED_AT_ONCE as readonly string[]).includes(status);
/** Whether an order with this status can be in the archive at all (delivered, cancelled or refunded) */
export const archivable = (status: string) => status === "delivered" || archivedAtOnce(status);

/** An order as the archive rule reads it. `archived`: when he archived it by hand; `boardAt`: when he put it back on the
    board; `doneAt`: when it was delivered (an order he added himself keeps its own; a store order's comes from the
    server, which works the rule out for it and sends `archived` already decided). */
export type ArchiveFacts = { status: string; archived?: number; boardAt?: number; doneAt?: number };

/** A search of the archive: the matches among the orders loaded and the server's own, each order once, newest first */
export function archiveHits<T extends { serverId?: string; created: number }>(loaded: T[], server: T[]): T[] {
  const have = new Set(loaded.map((x) => x.serverId).filter(Boolean));
  return [...loaded, ...server.filter((x) => !have.has(x.serverId))].sort((a, z) => z.created - a.created);
}

/** Whether an order is in the archive now, with the store's setting (`on`: Diwan's switch; `hours`: his chosen time) */
export function inArchive(o: ArchiveFacts, s: ArchiveSetting, now = Date.now()): boolean {
  if (!s.on || !archivable(o.status)) return false;
  if (o.archived) return true;
  /* cancelled or refunded and not put back since: in the archive from the moment it got that status */
  if (archivedAtOnce(o.status) && !o.boardAt) return true;
  if (!(s.hours > 0)) return false;
  /* an order he added before this rule has no delivery time: it stays on the board until he moves it */
  const from = o.boardAt ?? o.doneAt;
  return typeof from === "number" && from > 0 && now - from >= s.hours * 3_600_000;
}
