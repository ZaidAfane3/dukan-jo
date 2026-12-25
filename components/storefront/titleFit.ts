/* A promo banner's title is never cut in the middle of a word: its size is what the merchant chose at most, and smaller
   when its longest word would not fit the room its words have (the frosted panel, or the banner itself). The server draws
   it so too: worked out from the letters, not measured on the page. */

/* how wide a letter is, in parts of the letter size (the widest of the store's fonts in bold, Lemonada aside) */
const WIDTHS: [RegExp, number][] = [
  [/[\u0610-\u061a\u064b-\u065f\u0670\u200b-\u200f\u2060-\u2069]/, 0],
  [/[ijl.,'’!|:;،؛]/, 0.36],
  [/[اأإآ]/, 0.38],
  [/[frtI\-()ـ]/, 0.5],
  [/[رزلبتثنيئء]/, 0.52],
  [/[a-z0-9]/, 0.67],
  [/[دذوؤةعغحخجم؟]/, 0.72],
  [/[كفق]/, 0.82],
  [/[طظهى]/, 0.95],
  [/[سشصض%@MW]/, 1.2],
  [/[A-Z&]/, 0.84],
];
/* letters whose last form has a wide bowl or a long tail */
const TAIL = /[بتثنيئفقكلسشصض][\u064b-\u065f]*[.,!؟،:؛]*$/;
const letter = (c: string) => (c === "m" || c === "w" ? 1 : (WIDTHS.find(([r]) => r.test(c))?.[1] ?? 1.1));

/** The width of a title's longest word, in letter sizes (em). `font`: its CSS font family (Lemonada is wider) */
export function longestWord(title: string, font = ""): number {
  const words = title.split(/\s+/).map((w) => [...w].reduce((a, c) => a + letter(c), 0) + (TAIL.test(w) ? 0.25 : 0));
  return Math.max(0, ...words) * (font.includes("lemonada") ? 1.2 : 1);
}

/* the room a line of the title has: inside the frosted panel (its most width less its sides: max-w-[min(80%,24rem)] px-8),
   or across the banner (p-6). The banner is the size container (cqi: a hundredth of its width). */
const ROOM = { panel: "min(80cqi, 24rem) - 4rem", banner: "100cqi - 3rem" };

/** A banner title's size: `px`, the size he chose, is the most. `share` is how much of the banner's width one big letter
    may take; a long title gets a little smaller still, so its lines stay inside the banner's height too (60 letters at the
    full size rose over the banner's top). `room`: where its longest word has to fit; never under 14px for that (such a
    word goes on to a second line). */
export function fitTitle(px: number, share: number, title = "", room?: keyof typeof ROOM, font = ""): string {
  const long = longestWord(title, font);
  const word = room && long > 0 ? `, max(14px, (${ROOM[room]}) / ${+long.toFixed(2)})` : "";
  return `min(${px}px, ${+(share * Math.min(1, Math.sqrt(24 / Math.max(1, title.length)))).toFixed(2)}cqi${word})`;
}
