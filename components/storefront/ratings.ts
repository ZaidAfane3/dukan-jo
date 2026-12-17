"use client";

import { useEffect, useState } from "react";
import { merchantCall, onServer } from "../merchantApi";
import { cleanRatings, type ShownRating } from "./ratingRules";
import { useVisitorStore } from "./visitorStore";

/* The ratings a store's reviews block shows (the rules and the server's side: ratingRules.ts, server/storeRatings.ts) */

/* the merchant's own preview (the designer, his view of the store): his store's shown ratings, asked once per page */
let own: Promise<ShownRating[]> | null = null;
function ownRatings(): Promise<ShownRating[]> {
  own ??= merchantCall("/api/store-ratings", "GET").then((r) => (r && r.status === 200 ? cleanRatings(r.data.ratings) : (own = null, [])));
  return own;
}

/** The ratings the reviews block shows: on the public store, the ones the server sent with it; in the merchant's own
    preview, his store's (signed out or in the tour: none) */
export function useShownRatings(): ShownRating[] {
  const visitor = useVisitorStore();
  const [mine, setMine] = useState<ShownRating[]>([]);
  useEffect(() => {
    if (visitor || !onServer()) return;
    let alive = true;
    void ownRatings().then((l) => alive && setMine(l));
    return () => {
      alive = false;
    };
  }, [visitor]);
  return visitor ? cleanRatings(visitor.ratings) : mine;
}
