import type { PoolClient } from "pg";
import { db } from "./db";

/* Orders and changes of one store are done one at a time, under its lock (server/storeOrders.ts shopLock), and each waits
   for that lock with a connection of the pool in its hand. In a rush on one store its waiting requests held nearly all
   ten connections, and every other store's pages waited for one. So a store's requests leave the last two connections to
   the others: enough for their small reads. The ones that find no place wait here, in the order they came, and are
   given the connection of one that is done: going back to the pool's own line for each would make a busy store's
   orders wait behind everyone, one after the other. */

/** How many of one store's requests hold a connection at once */
export const STORE_AT_ONCE = 8;
/* how long one waits here before it gives up, as it would in the pool (the page is told "error" and can send it again:
   nothing was done) */
const WAIT_MS = 30_000;

/* `waiting`: each is given the connection of the one before it, or null: its own from the pool */
type Line = { inside: number; waiting: ((c: PoolClient | null) => void)[] };
/* on globalThis, as the pool is (server/db.ts): one line for all the routes, which are bundled apart */
const lines = ((globalThis as { __bastahStoreLines?: Map<string, Line> }).__bastahStoreLines ??= new Map());

async function enter(store: string): Promise<PoolClient | null> {
  let line = lines.get(store);
  if (!line) lines.set(store, (line = { inside: 0, waiting: [] }));
  if (line.inside < STORE_AT_ONCE) {
    line.inside++;
    return null;
  }
  const { waiting } = line;
  return new Promise((resolve, reject) => {
    const go = (c: PoolClient | null) => {
      clearTimeout(timer);
      resolve(c);
    };
    const timer = setTimeout(() => {
      waiting.splice(waiting.indexOf(go), 1);
      reject(new Error("waited too long for this store's other requests"));
    }, WAIT_MS);
    waiting.push(go);
  });
}

/* its place, and its connection when that is sound, go to the next one; else back to the pool */
function leave(store: string, c: PoolClient | null, broken = false): void {
  const line = lines.get(store) as Line;
  const next = line.waiting.shift();
  if (!next && --line.inside === 0) lines.delete(store);
  if (c && (broken || !next)) c.release(broken);
  next?.(broken ? null : c);
}

/** A connection for work that takes the lock of this account's store. `free` gives it back, its transaction ended;
    `broken` when that could not be done: nobody uses it again. */
export async function connectInLine(account: string | number): Promise<{ c: PoolClient; free: (broken?: boolean) => void }> {
  const store = String(account);
  const given = await enter(store);
  try {
    const c = given ?? (await (await db()).connect());
    return { c, free: (broken) => leave(store, c, broken) };
  } catch (e) {
    leave(store, null);
    throw e;
  }
}
