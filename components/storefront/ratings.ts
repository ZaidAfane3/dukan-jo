"use client";

import { useEffect, useMemo, useState } from "react";
import { onAccountChange } from "../accountChange";
import { merchantCall, onServer } from "../merchantApi";
import { cleanRatings, type ShownRating } from "./ratingRules";
import { staffStorePage } from "../staffStore";
import { useVisitorStore } from "./visitorStore";

/* The ratings a store's reviews block shows (the rules and the server's side: ratingRules.ts, server/storeRatings.ts) */

/* the merchant's own preview (the designer, his view of the store): his store's shown ratings, asked once per page */
let own: Promise<ShownRating[]> | null = null;
onAccountChange(() => (own = null));
/** Exported for its test */
export function ownRatings(): Promise<ShownRating[]> {
  if (own) return own;
  const asked: Promise<ShownRating[]> = merchantCall("/api/store-ratings", "GET").then((r) => {
    if (r && r.status === 200) return cleanRatings(r.data.ratings);
    /* only its own ask is forgotten: another account may have asked since */
    if (own === asked) own = null;
    return [];
  });
  return (own = asked);
}

/** The ratings the reviews block shows: on the public store, the ones the server sent with it; in the merchant's own
    preview, his store's (signed out, in the tour or on Bastah's own designs: none; undefined while they are asked, so a block of real ratings
    counts as empty only once the store is known to have none: sections.tsx emptyForCustomers). Read ONCE per store
    drawing (StorefrontTheme, into the sections' data) and by the designer's panels (usePartData), so the block, the
    store's first block and the designer's checks all count the same ratings. */
export function useShownRatings(): ShownRating[] | undefined {
  const visitor = useVisitorStore();
  const [mine, setMine] = useState<ShownRating[] | undefined>(undefined);
  useEffect(() => {
    if (visitor) return;
    let alive = true;
    void (onServer() && !staffStorePage() ? ownRatings() : Promise.resolve([])).then((l) => alive && setMine(l));
    return () => {
      alive = false;
    };
  }, [visitor]);
  /* the same list while the store's do not change (the sections' data keeps its object then: StorefrontTheme goods) */
  const sent = visitor?.ratings;
  const theirs = useMemo(() => (visitor ? cleanRatings(sent) : undefined), [visitor, sent]);
  return visitor ? theirs : mine;
}
