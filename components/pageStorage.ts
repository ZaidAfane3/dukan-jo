/* What a page notes in the browser beside the store: the bell's list, folded sections, a visitor's basket, words not sent
   yet. In this browser (pageLocal) or in this tab (pageTab), and in the tour the tour's own copy of either, so the made-up
   store never shows or changes what is really his. The tour's copy is put there by demoSandbox.ts for now, which is why
   these only pass on. A key read here is written here too, never by the browser's storage itself.
   Asked for at each call, which may fail (storage blocked or full): the caller catches it. */
export type PageStorage = Pick<Storage, "getItem" | "setItem" | "removeItem"> & { keys: () => string[] };

const over = (area: () => Storage): PageStorage => ({
  getItem: (k) => area().getItem(k),
  setItem: (k, v) => area().setItem(k, v),
  removeItem: (k) => area().removeItem(k),
  /* asked for one by one: in the tour `length` still counts the real ones */
  keys: () => {
    const [s, all] = [area(), [] as string[]];
    for (let k = s.key(0); k !== null; k = s.key(all.length)) all.push(k);
    return all;
  },
});

export const pageLocal = over(() => localStorage);
export const pageTab = over(() => sessionStorage);
