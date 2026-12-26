/* What each theme in the theme store costs, in JOD (themes.ts uses these for its list). Kept apart from themes.ts,
   which needs the browser, so the server (app/api/themes/purchase) reads the price from here and never from the page.
   A theme that is not here is not for sale. */
export const THEME_PRICES: Record<string, number> = {
  atelier: 19.99,
  lamma: 39,
  riwaq: 0,
  wahj: 0,
  nabd: 0,
  bareeq: 0,
  mawja: 0,
  raqmi: 0,
  safra: 0,
  ghosn: 0,
  jawhar: 0,
  nada: 0,
  lamsa: 0,
  atyab: 0,
  bayti: 0,
  hadiya: 0,
  souq: 0,
  anaqa: 0,
  haqiba: 0,
  raneen: 0,
  wishah: 0,
  zayy: 0,
  farha: 0,
  layan: 0,
  hattaf: 0,
  khatwa: 0,
  majlis: 0,
  masar: 0,
};

/** The price of a theme for sale, or null when there is no such theme in the store */
export const themePrice = (id: unknown): number | null => (typeof id === "string" && Object.prototype.hasOwnProperty.call(THEME_PRICES, id) ? THEME_PRICES[id] : null);
