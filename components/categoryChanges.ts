import { demoActive, signedInAs } from "./demoSandbox";
import { renamedCategories, type CategoryRenames } from "./storefront/categories";
import { dropAllUndos } from "./undo";

/* His categories window (ProductCategories.tsx applyCategoryChanges) renames and deletes categories in everything this
   browser keeps (his products, discounts, store design, the designer's draft, saved themes, the Instagram import's
   draft). A page that holds a copy of one of those in memory (the designer's draft and its Undo steps, an open product or
   discount form, the Instagram import's review), here or in another tab of this browser, would write its old names
   back with its next change or Save. So the window tells every such page what it renamed (announceCategoryRenames),
   and each one puts the same renames on its own copy (onCategoryRenames), keeping everything he typed: nothing is saved
   for it, the next Save sends it as usual.

   Three rules, kept here for every page that listens:
   1. A change reaches only the tabs that keep the same data. Each message carries the storage it was made in (scopeNow):
      the signed-in account's, or the plain one with nobody signed in; a tab going by another drops it. The tour keeps
      its made-up store in its own tab only (demoSandbox.ts), so a change made in the tour never leaves its tab, and a
      tab in the tour hears no other tab: the tour's sample categories may carry a real store's names.
   2. A page that hears a change only changes its copy in memory, never this browser's storage: the window already wrote
      every kept copy, and a tab writing now could only put its older copy over a newer one another tab kept meanwhile.
      So storage refuses writes while the pages hear it (quietStorage).
   3. Every open form that keeps its own copy (the designer, a product, a discount, an Instagram post) renames that copy
      and the copy it compares it with for unsaved changes, so the renames alone are never an unsaved change.

   Each page hears each change once: the pages of this tab straight away, the other tabs by one BroadcastChannel (a
   message never comes back to the channel that sent it, and this tab's pages listen on that same channel). */

type Listener = (r: CategoryRenames) => void;
const CHANNEL = "seen-category-renames";
const here = new Set<Listener>();
/* this tab's channel, open while a page here listens (null: none open, or the browser has no BroadcastChannel) */
let channel: BroadcastChannel | null = null;

/** The storage this tab keeps its store in, as a message names it: the signed-in account's ("acct:<email>"), or the plain
    one ("guest"); null in the tour, whose store is this tab's own (no other tab shares it) */
export function scopeNow(): string | null {
  if (demoActive()) return null;
  const who = signedInAs();
  return who ? `acct:${who}` : "guest";
}

/* the renames a message carries, or null when it is not one, or comes from a tab keeping another store:
   { scope, renames: [old name folded, new name or null (deleted)][] } */
function renamesIn(data: unknown): CategoryRenames | null {
  if (!data || typeof data !== "object") return null;
  const { scope, renames } = data as { scope?: unknown; renames?: unknown };
  const mine = scopeNow();
  if (mine === null || typeof scope !== "string" || scope !== mine) return null;
  if (!Array.isArray(renames) || !renames.length) return null;
  const out: CategoryRenames = new Map();
  for (const e of renames) {
    if (!Array.isArray(e) || e.length !== 2 || typeof e[0] !== "string" || (e[1] !== null && typeof e[1] !== "string")) return null;
    out.set(e[0], e[1]);
  }
  return out;
}

/* Runs `fn` with this browser's storage refusing every write and removal (rule 2): what a page tries to keep is dropped,
   never thrown, so the page carries on as if it was kept. Reading still works. */
function quietStorage(fn: () => void) {
  const proto = typeof Storage !== "undefined" ? Storage.prototype : null;
  if (!proto) return fn();
  const { setItem, removeItem, clear } = proto;
  proto.setItem = () => {};
  proto.removeItem = () => {};
  proto.clear = () => {};
  try {
    fn();
  } finally {
    proto.setItem = setItem;
    proto.removeItem = removeItem;
    proto.clear = clear;
  }
}

/* Each tab hearing a change (this one and the others keeping the same store) first ends every undo it still keeps: an
   undo made before the change would put its old names back (undo.ts dropAllUndos). Out of quietStorage, so an undo that
   settles (a partner proof sent) keeps what it writes. */
const tell = (r: CategoryRenames) => {
  dropAllUndos();
  quietStorage(() => {
    for (const fn of [...here]) {
      try {
        fn(r);
      } catch {
        /* one page failing never keeps the others from hearing it */
      }
    }
  });
};

function open(): BroadcastChannel | null {
  if (channel || typeof BroadcastChannel !== "function") return channel;
  try {
    channel = new BroadcastChannel(CHANNEL);
    channel.onmessage = (e: MessageEvent) => {
      const r = renamesIn(e.data);
      if (r) tell(r);
    };
  } catch {
    channel = null;
  }
  return channel;
}

/** Tells every page holding a copy (this tab's, and the other tabs' keeping the same store) that his categories window
    renamed or deleted categories (`r`: categories.ts categoryRenames), once each */
export function announceCategoryRenames(r: CategoryRenames) {
  if (!r.size) return;
  tell(r);
  const scope = scopeNow();
  /* the tour: no other tab keeps this store */
  if (scope === null) return;
  const data = { scope, renames: [...r] };
  try {
    if (channel) channel.postMessage(data);
    else if (typeof BroadcastChannel === "function") {
      /* no page of this tab listens: a channel just to send it */
      const once = new BroadcastChannel(CHANNEL);
      once.postMessage(data);
      once.close();
    }
  } catch {
    /* no channel: the other tabs read the renamed copies from storage when they open again */
  }
}

/** One record of a form's copy (a product, a discount, an Instagram post) with its list of category names (`key`)
    renamed (rule 3): the same record when nothing in it changed. A form puts it on its copy AND on the copy it compares
    with for unsaved changes, so the renames alone are never an unsaved change. */
export function withRenamedCategories<T extends Partial<Record<K, string[]>>, K extends string>(x: T, key: K, r: CategoryRenames): T {
  const names = x[key];
  if (!Array.isArray(names)) return x;
  const now = renamedCategories(names, r);
  return now === names ? x : { ...x, [key]: now };
}

/** Calls `fn` with each rename or delete his categories window makes from now on, in this tab or another keeping the same
    store; returns the way to stop. `fn` changes only its page's copies in memory (storage refuses writes meanwhile). */
export function onCategoryRenames(fn: Listener): () => void {
  here.add(fn);
  open();
  return () => {
    here.delete(fn);
    if (!here.size && channel) {
      channel.close();
      channel = null;
    }
  };
}
