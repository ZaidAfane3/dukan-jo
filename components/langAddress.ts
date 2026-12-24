/* A language named by an address (?lang=ar, ?lang=en) against the one chosen in this tab.

   A choice takes ?lang= off the address on screen (Prefs.tsx), but the pages he opened before it keep theirs in the
   tab's history: Back, or a reload there, opened the old language again. So the tab remembers his choice, and an address
   reached by Back, Forward or a reload that names the other language loses its ?lang=. A link opened after the choice
   still opens in the language it names, and reloads in it. */
import type { Lang } from "./content";

/** The language chosen in this tab (sessionStorage) */
export const LANG_TAB = "bastah-lang-tab";

/** Runs before the page's first paint (app/layout.tsx), so nothing reads the old ?lang= after it */
export const langAddressScript = `try{var a=sessionStorage.getItem("${LANG_TAB}"),b=/[?&]lang=(ar|en)/.exec(location.search);if(a&&b&&a!==b[1]){var n=performance.getEntriesByType("navigation")[0],u=new URL(location.href);if(n&&(n.type==="reload"||n.type==="back_forward")){u.searchParams.delete("lang");history.replaceState(history.state,"",u.pathname+u.search+u.hash)}else sessionStorage.removeItem("${LANG_TAB}")}}catch(e){}`;

export function keepTabLang(l: Lang) {
  try {
    window.sessionStorage.setItem(LANG_TAB, l);
  } catch {
    /* storage unavailable: an older address opens in its own language */
  }
}

export function tabLang(): Lang | null {
  try {
    const l = window.sessionStorage.getItem(LANG_TAB);
    return l === "ar" || l === "en" ? l : null;
  } catch {
    return null;
  }
}

/** Takes ?lang= off the address on screen (its other parameters, its hash and Next's history state stay) */
export function dropLangParam() {
  try {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("lang")) return;
    url.searchParams.delete("lang");
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
  } catch {
    /* the address stays as it is */
  }
}
