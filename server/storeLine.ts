import type { PoolClient } from "pg";
import { db } from "./db";

/* Orders and changes of one store are done one at a time, under its lock (server/storeOrders.ts shopLock), and each waits
   for that lock with a connection of the pool in its hand. In a rush on one store its waiting requests held nearly all
   ten connections, and every other store's pages waited for one. So only a few of a store's requests are let in at
   once: the one at work and the one ready to follow it. The others wait here first, in the order they came. */

/** How many of one store's requests hold a connection at once */
export const STORE_AT_ONCE = 2;
/* how long one waits here before it gives up, as it would in the pool (the page is told "error" and can send it again:
   nothing was done) */
const WAIT_MS = 30_000;

type Line = { inside: number; waiting: (() => void)[] };
/* on globalThis, as the pool is (server/db.ts): one line for all the routes, which are bundled apart */
const lines = ((globalThis as { __bastahStoreLines?: Map<string, Line> }).__bastahStoreLines ??= new Map());

async function enter(store: string): Promise<void> {
  let line = lines.get(store);
  if (!line) lines.set(store, (line = { inside: 0, waiting: [] }));
  if (line.inside < STORE_AT_ONCE) {
    line.inside++;
    return;
  }
  const { waiting } = line;
  await new Promise<void>((resolve, reject) => {
    const go = () => {
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(() => {
      waiting.splice(waiting.indexOf(go), 1);
      reject(new Error("waited too long for this store's other requests"));
    }, WAIT_MS);
    waiting.push(go);
  });
}

function leave(store: string): void {
  const line = lines.get(store);
  if (!line) return;
  /* its place goes to the next one */
  const next = line.waiting.shift();
  if (next) next();
  else if (--line.inside === 0) lines.delete(store);
}

/** A connection for work that takes the lock of `store`: its account, or "link:" and its link name for the orders shoppers
    place (a line of their own, so his changes don't wait behind them here). `free` gives both back. */
export async function connectInLine(store: string): Promise<{ c: PoolClient; free: () => void }> {
  await enter(store);
  try {
    const c = await (await db()).connect();
    return {
      c,
      free: () => {
        c.release();
        leave(store);
      },
    };
  } catch (e) {
    leave(store);
    throw e;
  }
}
