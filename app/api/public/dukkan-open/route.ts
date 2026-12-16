/* The old address of the open-counting picture in Bastah's campaign emails (/api/public/dukkan-open?t=...), from before
   the Bastah name (16 Dec 2026). Emails already sent load it from here, so it stays: the same picture and the same count
   as /api/public/bastah-open (new emails use that one). */
export { GET } from "../bastah-open/route";

export const dynamic = "force-dynamic";
