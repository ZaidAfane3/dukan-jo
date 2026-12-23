/* A design is never lost to a limit (23 Dec 2026): refused for its size it stays his unsaved work or the draft; a new
   background met by a limit, a damaged file or a server that can't be asked never takes the store's own away; and a
   picture the server no longer has is said. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import "./oldEngineKeys";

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
const gone = new Set<string>();
vi.mock("./storefront/mediaStore", async (real) => ({ ...(await real<typeof import("./storefront/mediaStore")>()), getMedia: async (id: string) => files.get(id), markMedia: async () => {}, mediaHere: async (id: string) => (gone.has(id) ? "gone" : files.has(id) ? "here" : "elsewhere") }));
vi.mock("./safe", async (real) => ({ ...(await real<typeof import("./safe")>()), checkImage: async () => ({ kind: "mp4", w: 0, h: 0, animated: false }) }));

const url = (c: string) => `/media/${c.repeat(24)}`;
const bg = (media: string, kind = "image") => ({ kind, media, name: "x.jpg", size: 9, veil: 70 });
const design = (b: object, more: object = {}) => JSON.stringify({ theme: { background: "#fff" }, ...more, pageBackground: b });
let n = 0;
const photo = () => `data:image/png;base64,${Buffer.from(`${n++}`.padEnd(6_000, "x")).toString("base64")}`;
const D = "seen-storefront";
const DRAFT = "seen-design-draft";
let live: Record<string, string> = {};
let upload: () => Response;
let asked = true;
let answer: (set: Record<string, string>) => Response = () => new Response(JSON.stringify({ result: "ok" }));
/* a change sent on its own (store/memory.ts) */
let changed: () => Response;
const puts: Record<string, string>[] = [];
vi.stubGlobal("fetch", async (u: string, o?: { method?: string; body?: string }) => {
  if (u.startsWith("/api/media")) return upload();
  if (u.startsWith("/api/store/kinds")) return new Response(JSON.stringify({ result: "ok", rev: 0, values: { invoice: {} }, versions: { invoice: "" } }));
  if (u.startsWith("/api/store/change/")) return changed();
  if (u.startsWith("/api/store?")) return asked ? new Response(JSON.stringify({ data: live, versions: { [D]: "v1" } })) : new Response("{}", { status: 503 });
  const set = JSON.parse(o?.body ?? "{}").set as Record<string, string>;
  if (u === "/api/store" && o?.method === "PUT") puts.push(set);
  return answer(set ?? {});
});

const { installAccounts, signInAs } = await import("./demoSandbox");
const sync = await import("./serverSync");
const { words } = await import("./SaveNotice");
const { stillNotSaved } = await import("./notSaved");
installAccounts();
signInAs("a@x.com");
const said: string[] = [];
win.addEventListener(sync.SAVE_REFUSED, (e) => said.push((e as CustomEvent<string>).detail));
const json = (x: object, status = 200) => () => new Response(JSON.stringify(x), { status });
const day = json({ result: "day" }, 409);
/* the server refuses these keys for their size */
const tooBig = (...keys: string[]) => (set: Record<string, string>) => (keys.some((k) => k in set) ? json({ result: "too-big", key: keys[0] }, 413)() : json({ result: "ok" })());
const chosen = () => {
  const id = `bg-mabc1234${n++}`;
  files.set(id, new Blob([`file ${id}`]));
  return id;
};
const hear = (name: string, take = false) => {
  const got: Record<string, string>[] = [];
  const on = (e: Event) => {
    if (take) e.preventDefault();
    got.push((e as CustomEvent).detail);
  };
  win.addEventListener(name, on);
  return { got, end: () => win.removeEventListener(name, on) };
};
const last = (k: string) => puts.findLast((s) => k in s)?.[k];

beforeEach(() => {
  sync.dropSaves();
  for (const k of [D, DRAFT, "seen-themes", "seen-pages", "seen-example"]) localStorage.removeItem(k);
  sync.dropSaves();
  puts.length = said.length = 0;
  live = {};
  asked = true;
  upload = day;
  answer = json({ result: "ok" });
});

describe("a new background", () => {
  it("beside a new logo that met the limit first: the store keeps its own", async () => {
    live[D] = design(bg(url("a")));
    const mine = design(bg(chosen()), { header: { logo: photo() } });
    localStorage.setItem(D, mine);
    expect(await sync.sendNow()).toBe("ok");
    expect(JSON.parse(last(D)!).pageBackground.media).toBe(url("a"));
    expect(JSON.parse(localStorage.getItem(DRAFT)!).config).toEqual(JSON.parse(mine));
    expect(said).toEqual(["background-day"]);
  });
  it("the server can't be asked for the store's own: the design and its themes wait, nothing names the file", async () => {
    asked = false;
    const mine = design(bg(chosen()));
    localStorage.setItem(D, mine);
    localStorage.setItem("seen-themes", `{"active":"x"}`);
    localStorage.setItem("seen-example", "{}");
    expect(await sync.sendNow()).toBe("waiting");
    expect(puts.map((s) => Object.keys(s))).toEqual([["seen-example"]]);
    expect(localStorage.getItem(D)).toBe(mine);
    expect([...sync.waitingKeys()].sort()).toEqual([D, "seen-themes"]);
    asked = true;
    live[D] = design(bg(url("a")));
    await sync.sendNow();
    expect(JSON.parse(last(D)!).pageBackground.media).toBe(url("a"));
    expect(last("seen-themes")).toBe(`{"active":"x"}`);
  });
  for (const [what, set] of [["refused as damaged", () => (upload = json({ result: "invalid" }, 400))], ["too big a file", () => (upload = json({}, 413))]] as const)
    it(`${what}: the store's own stays, also in the open designer, and he is told`, async () => {
      set();
      live[D] = design(bg(url("a")));
      const heard = hear(sync.VIDEO_HELD);
      const mine = design(bg(chosen(), "video"));
      localStorage.setItem(D, mine);
      await sync.sendNow();
      heard.end();
      expect(JSON.parse(last(D)!).pageBackground).toEqual(bg(url("a")));
      expect(heard.got).toEqual([{ sent: mine, kept: last(D) }]);
      expect(said).toEqual(["background-gone"]);
      expect(localStorage.getItem(DRAFT)).toBeNull();
    });
  it("a file that is gone, on a store with none: saved without one; one hidden under a colour goes quietly", async () => {
    gone.add("bg-gone1");
    localStorage.setItem(D, design(bg("bg-gone1")));
    await sync.sendNow();
    expect(JSON.parse(last(D)!).pageBackground.kind).toBe("none");
    expect(said).toEqual(["background-gone"]);
    said.length = 0;
    localStorage.setItem(D, design({ ...bg("bg-gone1", "none"), was: "image" }));
    await sync.sendNow();
    expect(JSON.parse(last(D)!).pageBackground.media).toBe("");
    expect(said).toEqual([]);
  });
});

describe("refused for its size", () => {
  const big = design(bg("", "none"), { big: 1 });
  const old = design(bg("", "none"));
  it("the design, with the designer closed: this browser shows the store's own, his is the draft, and the note goes once saved", async () => {
    live[D] = old;
    answer = tooBig(D);
    localStorage.setItem(D, big);
    expect(await sync.sendNow()).toBe("refused");
    expect(localStorage.getItem(D)).toBe(old);
    expect(JSON.parse(localStorage.getItem(DRAFT)!).config).toEqual(JSON.parse(big));
    expect(said).toEqual(["design-too-big"]);
    for (const l of ["ar", "en"] as const) expect(words[l]["design-too-big"]).toBeTruthy();
    answer = json({ result: "ok" });
    localStorage.setItem(D, design(bg("", "none"), { big: 2 }));
    expect(await sync.sendNow()).toBe("ok");
    expect(stillNotSaved()).toEqual([]);
  });
  it("the design, with the designer open: the designer keeps it, no draft beside it", async () => {
    live[D] = old;
    answer = tooBig(D);
    const heard = hear(sync.DESIGN_TOO_BIG, true);
    localStorage.setItem(D, big);
    await sync.sendNow();
    heard.end();
    expect(heard.got).toEqual([{ key: D, kept: old }]);
    expect(localStorage.getItem(D)).toBe(old);
    expect(localStorage.getItem(DRAFT)).toBeNull();
    expect(sync.waitingKeys().size).toBe(0);
  });
  it("a first design: the store is not live in this browser either", async () => {
    answer = tooBig(D);
    localStorage.setItem(D, big);
    await sync.sendNow();
    expect(localStorage.getItem(D)).toBeNull();
    expect(JSON.parse(localStorage.getItem(DRAFT)!).config).toEqual(JSON.parse(big));
  });
  it("the server can't be asked: it stays here, still waiting", async () => {
    asked = false;
    answer = tooBig(D);
    localStorage.setItem(D, big);
    await sync.sendNow();
    expect(localStorage.getItem(D)).toBe(big);
    expect(sync.waitingKeys().has(D)).toBe(true);
  });
  const T = "seen-themes";
  const mine = { owned: [{ id: "new", at: 2, paid: 9 }], custom: [{ id: "mine-a", look: {} }], active: "new" };
  const tried = () => {
    live[D] = old;
    live[T] = JSON.stringify({ owned: [], custom: [], active: "was" });
    localStorage.setItem(D, big);
    localStorage.setItem(T, JSON.stringify(mine));
  };
  const back = { ...mine, active: "was", names: {} };
  it("a theme put on with it: the one in use stays, here and on the server; the theme just bought is kept, and the draft names it", async () => {
    tried();
    answer = tooBig(D);
    await sync.sendNow();
    expect(puts.filter((s) => T in s && !(D in s)).map((s) => JSON.parse(s[T]))).toEqual([back]);
    expect(JSON.parse(localStorage.getItem(T)!)).toEqual(back);
    expect(JSON.parse(localStorage.getItem(DRAFT)!).theme).toBe("new");
    expect([...sync.waitingKeys()]).toEqual([DRAFT]);
  });
  it("the server can't be asked: the themes stay with the design, and go with its next save", async () => {
    tried();
    asked = false;
    answer = tooBig(D);
    await sync.sendNow();
    expect(puts.some((s) => T in s && !(D in s))).toBe(false);
    expect([...sync.waitingKeys()].sort()).toEqual([D, T]);
    answer = json({ result: "ok" });
    localStorage.setItem(D, design(bg("", "none"), { big: 3 }));
    expect(await sync.sendNow()).toBe("ok");
    expect(JSON.parse(last(T)!).active).toBe("new");
    expect(sync.waitingKeys().size).toBe(0);
  });
  it("the design alone not answered: the themes wait with it", async () => {
    tried();
    answer = (set) => (D in set && T in set ? json({ result: "too-big", key: D }, 413)() : D in set ? json({}, 503)() : json({ result: "ok" })());
    await sync.sendNow();
    expect(puts.some((s) => T in s && !(D in s))).toBe(false);
    expect([...sync.waitingKeys()].sort()).toEqual([D, T]);
  });
  it("a design changed elsewhere: a theme just bought is not lost with it", async () => {
    tried();
    answer = (set) => (D in set ? json({ result: "ok", stale: { [D]: { value: old, v: "2" }, [T]: { value: live[T], v: "2" } } })() : json({ result: "ok" })());
    await sync.sendNow();
    await sync.sendNow();
    expect(JSON.parse(last(T)!)).toEqual(back);
    expect(JSON.parse(localStorage.getItem(T)!)).toEqual(back);
  });
  for (const k of [DRAFT, "seen-themes", "seen-pages"])
    it(`${k}: stays here and is not taken over by the server's; a log out asks, sending it once; saved once it fits`, async () => {
      live[k] = "[]";
      answer = tooBig(k);
      const mine = k === "seen-pages" ? `[{"id":1,"title":"Mine"}]` : `{"config":{"a":1}}`;
      localStorage.setItem(k, mine);
      expect(await sync.sendNow()).toBe("refused");
      expect(localStorage.getItem(k)).toBe(mine);
      expect([...sync.waitingKeys()]).toEqual([k]);
      puts.length = 0;
      expect(await sync.sendAllWaiting()).toBe(false);
      expect(puts.length).toBe(1);
      answer = json({ result: "ok" });
      expect(await sync.sendAllWaiting()).toBe(true);
      expect(last(k)).toBe(mine);
    });
  it("the invoice, which goes as one change: this browser keeps none of it and shows the server's; nothing waits; saved once it fits", async () => {
    const { change, kindNow, ready } = await import("./store/memory");
    await ready("invoice");
    const was = kindNow("invoice")!;
    const mine = { ...was, thanksText: "Mine" };
    changed = json({ result: "too-big" }, 413);
    expect(await change("invoice", was, mine)).toEqual({ result: "refused", code: "too-big" });
    expect(kindNow("invoice")).toEqual(was);
    expect(Object.keys(local).filter((k) => k.endsWith("seen-invoice"))).toEqual([]);
    /* the form says it (refusedAgain.test.ts), not a note of the saves; a log out has nothing to send */
    expect(said).toEqual([]);
    expect(sync.waitingKeys().size).toBe(0);
    expect(await sync.sendAllWaiting()).toBe(true);
    expect(puts).toEqual([]);
    changed = json({ result: "ok", rev: 1, values: { invoice: mine }, versions: { invoice: { from: "", to: "v1" } } });
    expect(await change("invoice", was, mine)).toEqual({ result: "ok", data: {} });
    expect(kindNow("invoice")).toEqual(mine);
  });
});

it("a picture the server no longer has is said, beside a save that was kept, until it is changed", async () => {
  const dead = "z".repeat(24);
  answer = (set) => json({ result: "ok", ...(set[D]?.includes(dead) ? { gone: { [D]: [dead] } } : {}) })();
  localStorage.setItem(D, design(bg(url("z"))));
  expect(await sync.sendNow()).toBe("ok");
  expect(said).toEqual(["picture-gone-design"]);
  for (const w of ["picture-gone-design", "picture-gone-product", "picture-gone"] as const) for (const l of ["ar", "en"] as const) expect(words[l][w]).toBeTruthy();
  localStorage.setItem(D, design(bg(url("a"))));
  await sync.sendNow();
  expect(stillNotSaved()).toEqual([]);
});
