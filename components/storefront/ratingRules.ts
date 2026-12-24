/* Customers' ratings of their delivered orders, as a store's reviews block shows them (owner, 17 Dec 2026; the server
   side: server/storeRatings.ts, the block's hook: ratings.ts). Only the ones a customer allowed to be shown, with his
   first name and his order's city (one of Jordan's cities, or none): nothing else about him. Plain types and limits,
   shared by the server and the browser. */
export type ShownRating = { stars: 1 | 2 | 3 | 4 | 5; text: string; name: string; city: string };

/** The most words a customer writes with his rating */
export const RATING_TEXT_MAX = 500;
/** The most ratings a store's page gets (the newest) */
export const RATINGS_SHOWN = 12;

/** A rating as its form holds it */
export type RatingForm = { stars: number; text: string; show: boolean };

/** The form once the server answered: what it saved (null: no rating is kept), unless he changed something while it was on
    its way (`sent`: the form as it was then; `now`: as it is). His changes stay, to be sent too. An order no longer
    `delivered` takes no new stars or words, so there the saved ones always show; whether it shows stays his choice. */
export function ratingAfter(sent: RatingForm, now: RatingForm, saved: RatingForm | null, delivered: boolean): { form: RatingForm; changed: boolean } {
  const kept = saved ?? { stars: 0, text: "", show: false };
  const showChanged = now.show !== sent.show;
  if (!delivered) return { form: { ...kept, show: saved && showChanged ? now.show : kept.show }, changed: !!saved && showChanged };
  const changed = showChanged || now.stars !== sent.stars || now.text !== sent.text;
  return { form: changed ? now : kept, changed };
}

/** Keeps only well-formed ratings (what the server sent, or an older answer without them: none) */
export function cleanRatings(v: unknown): ShownRating[] {
  if (!Array.isArray(v)) return [];
  return v.slice(0, RATINGS_SHOWN).flatMap((x) => {
    if (!x || typeof x !== "object") return [];
    const r = x as Record<string, unknown>;
    const stars = Number(r.stars);
    if (!Number.isInteger(stars) || stars < 1 || stars > 5 || typeof r.text !== "string" || !r.text.trim()) return [];
    return [{ stars: stars as ShownRating["stars"], text: r.text.slice(0, RATING_TEXT_MAX), name: typeof r.name === "string" ? r.name.slice(0, 20) : "", city: typeof r.city === "string" ? r.city.slice(0, 40) : "" }];
  });
}
