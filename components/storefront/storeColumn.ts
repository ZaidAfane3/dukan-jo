/* The store fills the whole browser (owner, 15 Dec): its page colour, header, footer and bands reach the edges, while its
   content keeps this comfortable column in the middle, the width the designer draws it at. The header and the footer
   pad themselves to it (COLUMN_PAD, the room on each side of the column); the pages sit in it (<main>); a band that
   reaches the edges spreads into that room with --sf-gut (sectionBase.tsx bleed). */
export const STORE_COLUMN = 1180;
export const COLUMN_PAD = `max(0px, calc((100% - ${STORE_COLUMN}px) / 2))`;
