/* The one way every search compares words (the store's, the dashboard's and Diwan's): what is typed and what is searched
   are folded the same way, so case, accents, Arabic hamza forms, taa marbuta, alef maqsura, tashkeel, tatweel and Arabic
   digits never stop a match. A search inside the database folds its columns the same way (server/foldSql.ts). Plain
   TypeScript with nothing imported: the server, the store and the dashboard all use it. */

/** A text folded for comparing: lower case, no accents or tashkeel, one form of each Arabic letter, Western digits, single spaces */
export function foldText(s: string): string {
  return s
    .normalize("NFKD")
    /* Latin accents, and the hamza and madda marks NFKD splits off أ إ آ ؤ ئ */
    .replace(/[̀-ͯ]/g, "")
    /* tashkeel, Quranic marks, the dagger alef, tatweel, and invisible direction marks */
    .replace(/[ؐ-ًؚ-ٰٟۖ-ۭـ؜​-‏⁦-⁩]/g, "")
    .replace(/[آأإٱ-ٳ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0))
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** The words of a search, folded. "العطر" also finds "عطر" (the article is dropped from a word of 4 letters or more). */
export function searchWords(query: string): string[] {
  return foldText(query)
    .split(" ")
    .filter(Boolean)
    .map((w) => (w.length >= 4 && w.startsWith("ال") ? w.slice(2) : w));
}

/** Whether every word typed is in the texts (an empty search matches all) */
export function searchMatches(texts: readonly (string | null | undefined)[], query: string): boolean {
  const words = searchWords(query);
  if (!words.length) return true;
  const hay = foldText(texts.filter(Boolean).join(" "));
  return words.every((w) => hay.includes(w));
}
