/* Words in both languages for the website's pages (components/site): plain data, readable on the server (page titles,
   metadata) and in the browser (the pages' parts) alike */
export type Bi = { en: string; ar: string };
export const bi = (en: string, ar: string): Bi => ({ en, ar });
