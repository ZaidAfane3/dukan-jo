/* The names of the words and pictures he moved or edited in the designer (SectionConfig `moves` and `pics`).
   A piece inside an item of a list (a tile, a banner, a slide, a perk, a review, a product card: marked data-item) is named by
   that item, "img@kabc:0" its first picture, so it stays with the item when the list changes order, one is removed, or one
   is left out for customers. Any other piece is named by its place in the section, "h:0" its first title. Designs saved
   before 23 Dec 2026 name every piece by its place: they show as they are, and take the new names the next time the block
   is edited in the designer (byItem). */
import type { SectionConfig } from "./config";

/* What can be moved, by kind: a picture made of several pieces that moves as one (marked data-move, like the hero's
   cards), one card of such a group (data-move-item, once he has gone into the group), titles, lines of text, pictures
   and buttons. The group and its cards are places of the layout, whatever they show, so those keep the name of their place. */
const MOVE_KINDS: [string, string][] = [["box", "[data-move]"], ["card", "[data-move-item]"], ["h", "h1,h2,h3,h4"], ["p", "p"], ["img", "img"], ["btn", "a,button"]];
export const MOVE_ALL = MOVE_KINDS.map(([, q]) => q).join(",");
/** A name as saved: "kind:place" or "kind@item:place in the item" */
export const MOVE_KEY = /^(?:(?:box|card|h|p|img|btn):\d{1,3}|(?:h|p|img|btn)@[kip][\w-]{1,80}:\d{1,3})$/;

/** Whether a name is of words (a title or a line of text), on its own or inside an item */
export const isWordsKey = (key: string) => /^(h|p)[:@]/.test(key);

/** An item's name (data-item): its own key, or its place in the saved list, counted before any is left out */
export const itemName = (x: { key?: string } | undefined, i: number) => (x?.key ? `k${x.key}` : `i${i}`);
/** The names of a list's items, for a list drawn with some left out */
export const itemNames = <T extends object>(list: readonly T[] | undefined): ((x: T) => string | undefined) => {
  const names = new Map((list ?? []).map((x, i) => [x, itemName(x as { key?: string }, i)] as const));
  return (x) => names.get(x);
};

/* the pieces of a kind in an item, the item itself first. On the store an item's picture, its name or the whole item is
   often a link, which the designer draws without one: such a link is not a button, so the buttons count the same in both. */
const piecesOf = (item: HTMLElement, kind: string, q: string): HTMLElement[] => {
  const all = [...(item.matches(q) ? [item] : []), ...Array.from(item.querySelectorAll<HTMLElement>(q))];
  return kind === "btn" ? all.filter((x) => x !== item && !x.querySelector("img") && !x.closest("h1,h2,h3,h4")) : all;
};

/** A piece's name in the section */
export function pieceKey(root: HTMLElement, el: HTMLElement): string | null {
  const kind = MOVE_KINDS.find(([, q]) => el.matches(q));
  if (!kind) return null;
  const [k, q] = kind;
  const item = k === "box" || k === "card" ? null : el.closest<HTMLElement>("[data-item]");
  if (item && root.contains(item)) {
    const n = piecesOf(item, k, q).indexOf(el);
    return n < 0 ? null : `${k}@${item.dataset.item}:${n}`;
  }
  const i = Array.from(root.querySelectorAll<HTMLElement>(q)).indexOf(el);
  return i < 0 ? null : `${k}:${i}`;
}

/** The piece a saved name means now (none: its item is not drawn, or has no such piece) */
export function pieceAt(root: HTMLElement, key: string): HTMLElement | null {
  const m = /^([a-z]+)(?:@([\w-]+))?:(\d+)$/.exec(key);
  const q = m && MOVE_KINDS.find(([k]) => k === m[1])?.[1];
  if (!m || !q) return null;
  const box = m[2] ? root.querySelector<HTMLElement>(`[data-item="${m[2]}"]`) : root;
  if (!box) return null;
  return (m[2] ? piecesOf(box, m[1], q) : Array.from(root.querySelectorAll<HTMLElement>(q)))[Number(m[3])] ?? null;
}

/** The saved entries, each under the name its piece has now (one whose piece is not drawn keeps its name) */
export function byItem<T>(root: HTMLElement | null, saved: Record<string, T> | undefined): Record<string, T> {
  if (!root || !saved) return saved ?? {};
  return Object.fromEntries(Object.entries(saved).map(([k, v]) => {
    const el = k.includes("@") ? null : pieceAt(root, k);
    return [(el && pieceKey(root, el)) || k, v];
  }));
}

/** The block as the designer's preview draws it (null: another page is open there) */
export const drawnBlock = (id: string): HTMLElement | null =>
  typeof document === "undefined" ? null : Array.from(document.querySelectorAll<HTMLElement>(".sf-movers[data-sf]")).find((x) => x.dataset.sf === id) ?? null;

const listOf = (s: SectionConfig): readonly { key?: string }[] | null =>
  s.type === "slides" ? s.settings.slides ?? [] : s.type === "tiles" || s.type === "banners" || s.type === "perks" || s.type === "reviews" ? (s.settings.items as { key?: string }[] | undefined) ?? [] : null;

/** The entries after the block's list changed from `was` to `now`: they go with their items, and a removed item's go away */
export function followItems<T>(saved: Record<string, T>, was: readonly { key?: string }[], now: readonly { key?: string }[]): Record<string, T> {
  const out: Record<string, T> = {};
  for (const [k, v] of Object.entries(saved)) {
    const m = /^([a-z]+)@([ki])([\w-]+):(\d+)$/.exec(k);
    if (!m) { out[k] = v; continue; }
    if (m[2] === "k") {
      if (now.some((x) => x.key === m[3]) || !was.some((x) => x.key === m[3])) out[k] = v;
      continue;
    }
    const i = Number(m[3]);
    const to = was[i] ? now.indexOf(was[i]) : -1;
    /* not found: he edited it in its place (the list is as long), or removed it */
    const at = to >= 0 ? to : now.length >= was.length && now[i] ? i : -1;
    if (at >= 0) out[`${m[1]}@${itemName(now[at], at)}:${m[4]}`] = v;
  }
  return out;
}

/** An edit of a block in the designer's panel (`was` to `next`), with what he moved in it carried along. `root`: the block as
    drawn before the edit (drawnBlock), to give old entries their items' names. */
export function carryMoves(was: SectionConfig, next: SectionConfig, root: HTMLElement | null): SectionConfig {
  if (!next.moves && !next.pics) return next;
  const a = listOf(was), b = listOf(next);
  const carry = <T>(saved: Record<string, T> | undefined) => {
    if (!saved) return undefined;
    const named = byItem(root, saved);
    const kept = a && b ? followItems(named, a, b) : named;
    return Object.keys(kept).length ? kept : undefined;
  };
  return { ...next, moves: carry(next.moves), pics: carry(next.pics) };
}
