/* Jordan for the landing page's story (StoryJordan.tsx): its border from Natural Earth (public domain, 1:10m), simplified,
   and its cities at their real places (longitude and latitude turned into the same picture). Never mirrored. */

export const MAP_BOX = { w: 553, h: 620 };

export const JORDAN = "M91.3 109.0L94.3 109.4L107.1 100.6L110.7 99.5L113.0 101.4L126.1 104.5L129.4 107.3L132.1 107.7L131.3 110.1L133.5 112.5L139.4 112.8L139.7 119.6L147.1 132.6L158.1 132.9L160.7 131.2L186.5 152.4L195.9 153.8L197.9 155.0L219.1 157.6L223.6 160.9L225.7 159.7L228.4 159.8L237.9 161.9L391.4 64.1L479.5 10.0L514.1 135.6L504.5 138.7L510.7 159.7L512.8 162.5L536.1 156.2L538.6 157.6L543.0 171.7L539.8 176.3L525.1 188.8L525.1 189.9L521.5 192.0L506.9 205.8L502.6 207.6L256.7 279.8L320.6 349.3L382.1 422.2L341.1 446.3L322.0 492.2L319.4 494.6L231.8 513.1L228.4 514.8L225.4 518.0L197.5 566.3L147.5 608.6L144.3 609.9L141.0 610.0L10.0 586.8L11.6 585.6L12.4 572.6L15.9 562.9L15.8 560.7L10.8 557.1L11.3 553.1L15.0 543.7L16.5 532.1L22.2 516.4L22.9 504.8L26.8 488.9L34.0 476.1L31.6 458.7L36.1 441.9L33.4 435.5L33.4 432.0L41.4 405.2L48.6 390.5L50.5 381.8L55.1 375.7L55.8 366.1L63.5 355.6L64.3 346.9L70.0 335.4L70.6 331.3L69.7 327.4L66.6 320.9L64.8 313.3L68.0 306.8L68.2 303.7L67.3 302.7L71.8 292.8L73.2 268.7L75.1 258.3L81.0 244.8L84.9 240.5L82.3 232.7L83.6 229.9L80.6 218.4L83.2 214.8L80.6 205.1L80.4 198.5L81.0 196.0L83.1 194.4L81.9 190.9L84.0 187.4L83.3 185.7L84.9 184.6L84.3 181.8L86.5 172.7L84.9 172.7L86.5 170.7L85.0 166.3L85.6 161.9L84.0 154.0L84.0 153.0L85.6 154.0L83.1 148.0L84.8 147.4L84.0 144.2L86.5 141.3L85.1 138.4L87.4 136.3L85.1 132.3L84.0 132.4L84.0 131.4L85.6 131.4L84.9 127.5L85.6 128.5L87.4 126.4L85.6 119.6L86.5 117.7L85.0 114.9Z";

/** Bastah's stores start in Amman; the other cities light up in this order as the page is scrolled.
    `side`: where the name sits beside the dot (as on a map, so it is the same in both languages); `dy`: how far below it (Mafraq is close to
    Jerash); `minor`: no name on a phone. */
export type CityId = "amman" | "zarqa" | "irbid" | "salt" | "madaba" | "aqaba" | "jerash" | "ajloun" | "mafraq" | "karak" | "tafilah" | "maan";
export const HOME_CITY = { x: 130.3, y: 214 };
export const CITIES: { id: Exclude<CityId, "amman">; en: string; ar: string; x: number; y: number; side: "l" | "r"; dy?: number; minor?: boolean }[] = [
  { id: "zarqa", en: "Zarqa", ar: "الزرقاء", x: 150, y: 196.8, side: "r" },
  { id: "irbid", en: "Irbid", ar: "إربد", x: 120.5, y: 127.2, side: "l" },
  { id: "salt", en: "Salt", ar: "السلط", x: 105.4, y: 201.2, side: "l" },
  { id: "karak", en: "Karak", ar: "الكرك", x: 102.6, y: 323.7, side: "r" },
  { id: "mafraq", en: "Mafraq", ar: "المفرق", x: 164.5, y: 157.6, side: "r" },
  { id: "madaba", en: "Madaba", ar: "مادبا", x: 113.7, y: 247.6, side: "l", minor: true },
  { id: "aqaba", en: "Aqaba", ar: "العقبة", x: 16.9, y: 560.9, side: "r" },
  { id: "ajloun", en: "Ajloun", ar: "عجلون", x: 108.5, y: 159, side: "l", minor: true },
  { id: "maan", en: "Ma'an", ar: "معان", x: 106.3, y: 465.7, side: "r" },
  { id: "jerash", en: "Jerash", ar: "جرش", x: 126.5, y: 166.6, side: "r", dy: 17, minor: true },
  { id: "tafilah", en: "Tafilah", ar: "الطفيلة", x: 90.3, y: 373.5, side: "r", minor: true },
];
