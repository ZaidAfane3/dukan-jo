import type { CategoryRenames } from "./storefront/categories";

/* His categories window (ProductCategories.tsx applyCategoryChanges) renames and deletes categories in everything this
   browser keeps (his products, discounts, store design, the designer's draft, saved themes, the Instagram import's
   draft). A page that holds a copy of one of those in memory (the designer's draft and its Undo steps, an open product or
   discount form, the Instagram import's review), here or in another tab of this browser, would write its old names
   back with its next change or Save. So the window tells every such page what it renamed (announceCategoryRenames),
   and each one puts the same renames on its own copy (onCategoryRenames), keeping everything he typed: nothing is saved
   for it, the next Save sends it as usual.

   Each page hears each change once: the pages of this tab straight away, the other tabs by one BroadcastChannel (a
   message never comes back to the channel that sent it, and this tab's pages listen on that same channel). */

type Listener = (r: CategoryRenames) => void;
const CHANNEL = "seen-category-renames";
const here = new Set<Listener>();
/* this tab's channel, open while a page here listens (null: none open, or the browser has no BroadcastChannel) */
let channel: BroadcastChannel | null = null;

/* the renames a message carries, or null when it is not one: [old name folded, new name or null (deleted)][] */
function renamesIn(data: unknown): CategoryRenames | null {
  if (!Array.isArray(data) || !data.length) return null;
  const out: CategoryRenames = new Map();
  for (const e of data) {
    if (!Array.isArray(e) || e.length !== 2 || typeof e[0] !== "string" || (e[1] !== null && typeof e[1] !== "string")) return null;
    out.set(e[0], e[1]);
  }
  return out;
}

const tell = (r: CategoryRenames) => {
  for (const fn of [...here]) {
    try {
      fn(r);
    } catch {
      /* one page failing never keeps the others from hearing it */
    }
  }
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

/** Tells every page holding a copy (this tab's and the other tabs') that his categories window renamed or deleted
    categories (`r`: categories.ts categoryRenames), once each */
export function announceCategoryRenames(r: CategoryRenames) {
  if (!r.size) return;
  tell(r);
  const data = [...r];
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

/** Calls `fn` with each rename or delete his categories window makes from now on, in this tab or another; returns the
    way to stop */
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
