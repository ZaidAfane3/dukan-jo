/* Test-only: a store in this browser (no account) for the tests of the themes: its values put in directly, its design saved
   the way the designer saves it, and the changes of My themes made as the pages make them, each answered as true or "ok"
   once it is kept. Imported before anything that reads the browser. */
import { guestStore } from "./guestFixture";

const kept = new Map<string, string>();
const storage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, String(v)), removeItem: (k: string) => void kept.delete(k), clear: () => kept.clear(), key: (i: number) => [...kept.keys()][i] ?? null, get length() { return kept.size; } } as Storage;
const events: Event[] = [];
Object.assign(globalThis, {
  localStorage: storage,
  sessionStorage: storage,
  document: Object.assign(new EventTarget(), { visibilityState: "visible" }),
  window: Object.assign(new EventTarget(), { localStorage: storage, sessionStorage: storage, location: new URL("https://bastah.test/themes/mine"), setTimeout: () => 0, dispatchEvent: (e: Event) => !!events.push(e) }),
});

const themes = await import("./themes");
const { kindNow, reload, send, versionNow } = await import("./store/memory");
const { designMine } = await import("./store/design");
const storefront = await import("./storefront/storage");
type Config = ReturnType<typeof storefront.loadConfig>;
type Theme = Parameters<typeof themes.applyTheme>[0];
type Lang = Parameters<typeof themes.applyTheme>[1];
type Op = Parameters<typeof designMine>[0];
type Answer = Awaited<ReturnType<typeof themes.applyTheme>>;

const KINDS = ["themes", "design", "draft", "pages", "setup"] as const;
/* what the page holds is shared by all that read it: a change made in it fails here */
const freeze = (v: unknown): void => { if (v && typeof v === "object" && !Object.isFrozen(v)) { Object.freeze(v); Object.values(v).forEach(freeze); } };
const read = async () => { await reload(KINDS); KINDS.forEach((k) => freeze(kindNow(k))); };
const did = <T,>(r: T): T => (KINDS.forEach((k) => freeze(kindNow(k))), r);
const word = (r: Answer) => (r.result === "refused" ? (r.code ?? r.result) : r.result);
const ok = (r: Answer) => r.result === "ok";

/** The store's values by their old names ("seen-themes" ...), each read again by the page once it is put */
export const store = {
  get: (k: string) => guestStore().get(k),
  set: async (k: string, text: string) => (guestStore().set(k, text), read()),
  /** Several at once */
  put: async (values: Record<string, unknown>) => {
    for (const [k, v] of Object.entries(values)) guestStore().set(k, JSON.stringify(v));
    await read();
  },
  clear: async (values: Record<string, unknown> = {}) => (kept.clear(), store.put(values)),
};
/** The names of what the pages told each other since the last time */
export const told = () => events.splice(0);

/** His design now, his own to change */
export const loadConfig = (): Config => JSON.parse(JSON.stringify(storefront.loadConfig()));
/** The designer's Save on a live store */
export async function saveConfig(c: Config, tried: { theme?: string; kept?: ReturnType<typeof themes.keptBefore>["kept"] } = {}): Promise<boolean> {
  const op = { op: "publish", kind: "design", id: "main", v: versionNow("design"), config: storefront.designFrom(c), ...tried } as Op;
  return ok(did(await send([op], { mine: designMine(op) })));
}
/** The Save of a theme opened to try (/design?theme=): the design it takes the place of is kept with it */
export async function saveTried(t: Theme, lang: Lang, c: Config): Promise<boolean> {
  if (!(await saveConfig(c, { theme: t.id, ...themes.keptBefore(t, lang) }))) return false;
  await themes.joinTried(t.id);
  return true;
}
export const applyTheme = async (t: Theme, lang: Lang) => ok(did(await themes.applyTheme(t, lang)));
export const customizeTheme = async (t: Theme, lang: Lang) => word(did(await themes.customizeTheme(t, lang)));
export const resetCopy = async (id: string, lang: Lang) => word(did(await themes.resetCopy(id, lang)));
export const saveDesignAsTheme = async (name: string, c?: Config) => word(did(await themes.saveDesignAsTheme(themes.newThemeId(), name, c)));
export const copyTheme = async (t: Theme, name: string, sourceName: string, lang: Lang) => word(did(await themes.copyTheme(themes.newThemeId(), t, name, sourceName, lang)));
