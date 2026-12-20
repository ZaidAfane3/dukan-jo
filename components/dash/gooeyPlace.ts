/* Where the gooey menu's panel goes (components/dash/Select.tsx), worked out without the page so it can be tested. */

export type Rect = { left: number; top: number; width: number; height: number };

/** The window the panel is placed in: its size and whether the page reads right to left */
export type View = { rtl: boolean; width: number; height: number };

export const GAP = 12;

/** Where the panel goes: under the pill (or over it when there is no room below), lined up with the pill's start edge
    (its right edge in Arabic), kept 8px inside the window (gooey.js:107-112). Never taller than the room on that side:
    the rest scrolls inside it (.dk-gx-box overflow-y: auto). A taller panel ran off the bottom of a short window, and
    the page scrolling closes it, so its last rows could not be reached (owner, 19 Dec 2026: the store menu «متجر عطور») */
export function placeIn(r: Pick<DOMRect, "left" | "right" | "top" | "bottom">, w: number, h: number, align: "start" | "end", view: View): Rect {
  const atRight = (view.rtl && align === "start") || (!view.rtl && align === "end");
  let left = atRight ? r.right - w : r.left;
  left = Math.max(8, Math.min(left, view.width - 8 - w));
  const below = view.height - r.bottom;
  const up = below < h + GAP + 8 && r.top > below;
  const room = Math.max(120, (up ? r.top : below) - GAP - 8);
  const fit = Math.min(h, room);
  return { left, top: up ? r.top - GAP - fit : r.bottom + GAP, width: w, height: fit };
}

/** The panel's new place once its content measures `next` (placed by placeIn), or null when it already sits there
    (within 2px). Compared with the capped place, never with the content's full height: a panel trimmed to the room
    left has a content taller than itself, and comparing with that set a new place on every pass without end (r1 PR #47) */
export const refit = (cur: Rect, next: Rect): Rect | null => (Math.abs(cur.height - next.height) < 2 && Math.abs(cur.top - next.top) < 2 ? null : next);
