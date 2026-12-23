/* A new page background that can't be uploaded now (the day's limit, no room, the server busy): the live store keeps the
   one it has, and the new one stays his unsaved change (23 Dec 2026: the store lost its background). And the draft a store
   not live yet keeps takes the theme of his own in use with it, whichever way the designer kept it. */
import { beforeEach, describe, expect, it, vi } from "vitest";

class FakeStorage {
  [k: string]: unknown;
  getItem(k: string) {
    return Object.hasOwn(this, k) ? (this[k] as string) : null;
  }
  setItem(k: string, v: string) {
    this[k] = String(v);
  }
  removeItem(k: string) {
    delete this[k];
  }
  key(i: number) {
    return Object.keys(this)[i] ?? null;
  }
  get length() {
    return Object.keys(this).length;
  }
}
class FakeStorageEvent extends Event {
  key: string | null;
  constructor(type: string, init?: { key?: string }) {
    super(type);
    this.key = init?.key ?? null;
  }
}
const local = new FakeStorage();
const win = Object.assign(new EventTarget(), { localStorage: local, sessionStorage: new FakeStorage(), location: new URL("https://x.test/design") });
const doc = Object.assign(new EventTarget(), { visibilityState: "visible" });
Object.assign(globalThis, { Storage: FakeStorage, StorageEvent: FakeStorageEvent, localStorage: local, sessionStorage: win.sessionStorage, window: win, document: doc });
local.setItem("bastah-account", "a@x.com");

const files = new Map<string, Blob>();
vi.mock("./storefront/mediaStore", async (real) => ({ ...(await real<typeof import("./storefront/mediaStore")>()), getMedia: async (id: string) => files.get(id), markMedia: async () => {}, mediaHere: async (id: string) => (files.has(id) ? "here" : "elsewhere") }));
vi.mock("./safe", async (real) => ({ ...(await real<typeof import("./safe")>()), checkImage: async () => ({ kind: "mp4", w: 0, h: 0, animated: false }) }));

const url = (c: string) => `/media/${c.repeat(24)}`;
const bg = (media: string, kind = "image") => ({ kind, media, name: "x.jpg", size: 9, veil: 70 });
const design = (b: object, color = "#fff") => JSON.stringify({ theme: { background: color }, pageBackground: b });
/* the server: what it holds of the design, how it answers an upload */
let live: string | null = null;
let upload: () => Response;
const puts: Record<string, string>[] = [];
vi.stubGlobal("fetch", async (u: string, o?: { method?: string; body?: string }) => {
  if (u.startsWith("/api/media")) return upload();
  if (u.startsWith("/api/store?")) return new Response(JSON.stringify({ data: live === null ? {} : { "seen-storefront": live }, versions: { "seen-storefront": "v1" } }));
  if (u === "/api/store" && o?.method === "PUT") puts.push(JSON.parse(o.body ?? "{}").set);
  return new Response(JSON.stringify({ result: "ok" }));
});

const { installAccounts, signInAs } = await import("./demoSandbox");
const { BACKGROUND_WAITS, BACKGROUND_WENT, flushSaves, SAVE_REFUSED, sendNow } = await import("./serverSync");
const { picturesOutOf } = await import("./media");
const { words } = await import("./SaveNotice");
installAccounts();
signInAs("a@x.com");
const said: string[] = [];
win.addEventListener(SAVE_REFUSED, (e) => said.push((e as CustomEvent<string>).detail));

const day = () => new Response(JSON.stringify({ result: "day" }), { status: 409 });
const full = () => new Response(JSON.stringify({ result: "full" }), { status: 409 });
const busy = () => new Response("{}", { status: 503 });
let n = 0;
const chosen = () => {
  const id = `bg-mabc1234${n++}`;
  files.set(id, new Blob([`file ${id}`]));
  return id;
};
const save = async (value: string) => {
  localStorage.setItem("seen-storefront", value);
  return sendNow();
};
const sentDesign = () => JSON.parse(puts.findLast((s) => s["seen-storefront"])!["seen-storefront"]);
const draftKept = () => JSON.parse(localStorage.getItem("seen-design-draft") ?? "null")?.config ?? null;

describe("a new background that can't be uploaded now", () => {
  beforeEach(() => {
    puts.length = said.length = 0;
    live = null;
    localStorage.removeItem("seen-design-draft");
  });
  for (const [why, answer] of [["day", day], ["full", full], ["later", busy]] as const)
    it(`${why}: the store keeps its own, the rest is saved, the new one is his draft, and he is told once`, async () => {
      upload = answer;
      live = design(bg(url("a")));
      const id = chosen();
      expect(await save(design(bg(id), "#eee"))).toBe("ok");
      expect(sentDesign()).toEqual(JSON.parse(design(bg(url("a")), "#eee")));
      expect(JSON.parse(localStorage.getItem("seen-storefront")!).pageBackground.media).toBe(url("a"));
      expect(draftKept().pageBackground.media).toBe(id);
      expect(said).toEqual([`background-${why}`]);
      for (const l of ["ar", "en"] as const) expect(words[l][`background-${why}`]).toBeTruthy();
      /* the draft goes to the server too, and says nothing more */
      await sendNow();
      expect(said).toEqual([`background-${why}`]);
    });
  it("the open designer keeps the change itself: no draft beside it", async () => {
    upload = day;
    live = design(bg(url("a")));
    const got: { sent: string; kept: string }[] = [];
    const on = (e: Event) => (e.preventDefault(), got.push((e as CustomEvent).detail));
    win.addEventListener(BACKGROUND_WAITS, on);
    const id = chosen();
    await save(design(bg(id)));
    win.removeEventListener(BACKGROUND_WAITS, on);
    expect(got.map((g) => [JSON.parse(g.sent).pageBackground.media, JSON.parse(g.kept).pageBackground.media])).toEqual([[id, url("a")]]);
    expect(draftKept()).toBeNull();
  });
  it("once a later save goes whole, the note is taken down", async () => {
    let went = 0;
    const on = () => went++;
    win.addEventListener(BACKGROUND_WENT, on);
    upload = day;
    live = design(bg(url("a")));
    const id = chosen();
    await save(design(bg(id)));
    expect(went).toBe(0);
    upload = () => new Response(JSON.stringify({ result: "ok", url: url("b") }));
    await save(design(bg(id)));
    win.removeEventListener(BACKGROUND_WENT, on);
    expect(went).toBe(1);
    expect(sentDesign().pageBackground.media).toBe(url("b"));
  });
  it("a store that shows none has nothing to lose: the design goes as it is, and the limit is said", async () => {
    upload = day;
    live = design(bg("", "none"));
    const id = chosen();
    await save(design(bg(id)));
    expect(sentDesign().pageBackground.media).toBe(id);
    expect(said).toEqual(["media-day"]);
  });
  it("closing before it is uploaded: the design waits, never sent naming a file nobody has", async () => {
    upload = () => new Response(JSON.stringify({ result: "ok", url: url("c") }));
    live = design(bg(url("a")));
    /* the browser knows the version the server holds */
    vi.stubGlobal("fetch", ((was) => async (u: string, o?: { method?: string; body?: string }) => {
      const r = await was(u, o as RequestInit);
      return u === "/api/store" ? new Response(JSON.stringify({ result: "ok", versions: { "seen-storefront": "v2" } })) : r;
    })(fetch as unknown as (u: string, o?: RequestInit) => Promise<Response>));
    await save(live);
    puts.length = 0;
    localStorage.setItem("seen-storefront", design(bg(chosen())));
    await flushSaves({ quick: true });
    expect(puts.filter((s) => s["seen-storefront"])).toEqual([]);
    await sendNow();
    expect(sentDesign().pageBackground.media).toBe(url("c"));
  });
});

it("a background cut again under the same name is sent again, the same bytes only once", async () => {
  const id = chosen();
  let at = 0;
  upload = () => new Response(JSON.stringify({ result: "ok", url: url("defg"[at++]) }));
  const out = async () => JSON.parse(await picturesOutOf("seen-storefront", design(bg(id)))).pageBackground.media;
  expect(await out()).toBe(url("d"));
  expect(await out()).toBe(url("d"));
  files.set(id, new Blob(["the final cut"]));
  expect(await out()).toBe(url("e"));
});

describe("a draft kept in the designer and the theme of his own in use", () => {
  const theme = () => JSON.parse(localStorage.getItem("seen-themes")!).custom[0].look.theme.background;
  const keep = async (live: boolean, trying: boolean) => {
    const { keepWorkAndTheme } = await import("./designer/Designer");
    const { defaultConfig } = await import("./storefront/config");
    if (live) localStorage.setItem("seen-storefront", JSON.stringify(defaultConfig));
    else localStorage.removeItem("seen-storefront");
    localStorage.setItem("seen-themes", JSON.stringify({ owned: [], active: "mine-abc", custom: [{ id: "mine-abc", name: "Mine", at: 1, look: { ...defaultConfig, theme: { ...defaultConfig.theme, background: "#ffffff" } } }] }));
    const config = { ...defaultConfig, theme: { ...defaultConfig.theme, background: "#f6bfca" } };
    expect(keepWorkAndTheme({ config, identity: { name: "Olive", description: "", descriptionEn: "", color: "#ae72ff", phone: "" } }, trying)).toBe(true);
    return theme();
  };
  it("not live yet: the theme follows the draft", async () => expect(await keep(false, false)).toBe("#f6bfca"), 60_000);
  it("a theme being tried, or a live store's unsaved draft: it stays", async () => {
    expect(await keep(false, true)).toBe("#ffffff");
    expect(await keep(true, false)).toBe("#ffffff");
  });
});
