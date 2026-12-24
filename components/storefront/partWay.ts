/* A link to a part of the home page, pressed on the store's "page not found": the home page's parts are not drawn there,
   so it opens the home page first, then goes to the part. Not for a part the page itself shows (the footer). A search
   over it goes first: the not-found page would come back once the search is closed.
   (A page, a product or a category open: StorefrontTheme.tsx showSection closes it itself.) */
export const lostGoesHome = (v: { lost: boolean; open: boolean; searching: boolean; here: boolean }): boolean => v.lost && !v.open && (v.searching || !v.here);
