/* The welcome guide (welcomeGuideState.ts): its nine steps and their words, moving through it, what is kept of it, and
   when it may open by itself (WelcomeGuideStart.tsx). */
import { existsSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

class FakeStorage {
  kept = new Map<string, string>();
  get length() {
    return this.kept.size;
  }
  key(i: number) {
    return [...this.kept.keys()][i] ?? null;
  }
  getItem(k: string) {
    return this.kept.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.kept.set(k, String(v));
  }
  removeItem(k: string) {
    this.kept.delete(k);
  }
}
const local = new FakeStorage();
const tab = new FakeStorage();
const win = Object.assign(new EventTarget(), { localStorage: local, sessionStorage: tab, location: new URL("https://x.test/dashboard") });
Object.assign(globalThis, { Storage: FakeStorage, localStorage: local, sessionStorage: tab, window: win });

/* what the other pop-ups of a page say, set by each test */
const page = vi.hoisted(() => ({ slot: { open: false, doc: false }, waiting: new Set<() => void>(), heard: false, busy: false, card: Promise.resolve() as Promise<unknown> }));
const on = (f: () => void) => {
  page.waiting.add(f);
  return () => void page.waiting.delete(f);
};
const changed = () => [...page.waiting].forEach((f) => f());
vi.mock("./HeardAbout", () => ({ heardAboutPending: () => page.heard, onHeardAboutChange: on }));
/* the card's code, as the browser gets it */
vi.mock("./WelcomeGuide", () => ({ loadGuideCard: () => page.card }));
vi.mock("./MerchantPopup", () => ({ popupSlot: page.slot, onPopupSlot: on, popupSlotChanged: changed, watchStarted: () => ({ busy: () => page.busy, stop: () => {} }) }));

/* the server: its answer to the ask, and what it was sent. Down: no answer. */
let server: { ask?: boolean; step?: number | null; status: number };
const sent: unknown[] = [];
const fetched = async (_url: string, o?: { method?: string; body?: string }) => {
  if (o?.method === "POST") sent.push(JSON.parse(o.body ?? "null"));
  if (!server.status) throw new Error("no connection");
  return new Response(JSON.stringify({ result: "ok", ...server }), { status: server.status });
};
vi.stubGlobal("fetch", fetched);
const settle = () => new Promise((r) => setTimeout(r, 5));

/* (only now: demoSandbox.ts takes the storage above as it loads) */
const { installAccounts, signInAs } = await import("./demoSandbox");
const { TWO_STEP_ASK, TWO_STEP_BACK } = await import("./accounts");
const { forgetAccount, forgetOtherAccounts } = await import("./forgetAccount");
const { menuEntries } = await import("./dashMenu");
const { GUIDE_PAGES, stepAt } = await import("./welcomeGuidePages");
const { guideWords } = await import("./welcomeGuideWords");
const guide = await import("./welcomeGuideState");
const { waitToStart } = await import("./WelcomeGuideStart");
const { accountHere, demoActive, guideStoreOn, signedInAs } = await import("./demoSandbox");
const { onServer } = await import("./merchantApi");
const { pageTab } = await import("./pageStorage");
const { kindNow, reload: readAgain } = await import("./store/memory");
const { startDemo } = await import("./tourStart");
installAccounts();

let n = 0;
let me = "";
const ENDED = () => local.getItem(`bastah-guide-done:${me}`);
const RUNNING = () => tab.getItem(`bastah-guide-step:${me}`);
const push = vi.fn((href: string) => guide.guideArrives(href, ""));
/* the same page loaded again: only what is stored is left */
const reload = (path: string) => {
  const kept = RUNNING();
  guide.closeGuide();
  if (kept) tab.setItem(`bastah-guide-step:${me}`, kept);
  guide.guideArrives(path, "");
};

beforeEach(async () => {
  guide.closeGuide();
  await settle();
  signInAs((me = `m${++n}@x.com`));
  Object.assign(page, { heard: false, busy: false, card: Promise.resolve() });
  Object.assign(page.slot, { open: false, doc: false });
  page.waiting.clear();
  tab.kept.clear();
  server = { ask: true, step: null, status: 200 };
  sent.length = 0;
  push.mockClear();
});

describe("the nine steps", () => {
  it("are every section of the side menu in its order, then Settings", () => {
    expect(GUIDE_PAGES.map((p) => p.key)).toEqual([...menuEntries("ar").map((e) => e.key), "settings"]);
    expect(GUIDE_PAGES).toHaveLength(9);
    for (const p of GUIDE_PAGES) expect(existsSync(`app/(merchant)${p.href}/page.tsx`), p.href).toBe(true);
  });

  it.each(["ar", "en"] as const)("say each page in %s: short, no long dash, the right number of steps", (lang) => {
    const w = guideWords[lang];
    for (const { key } of GUIDE_PAGES) {
      expect(w.steps[key].title).toBeTruthy();
      expect(w.steps[key].text.length, key).toBeLessThanOrEqual(220);
      expect(/[؀-ۿ]/.test(w.steps[key].text)).toBe(lang === "ar");
    }
    expect(w.steps.home.text).toContain(` ${GUIDE_PAGES.length} `);
    const small = [w.count(3, 9), w.countLong(3, 9), w.againText(4, 9, "x")];
    expect(JSON.stringify([w, small])).not.toMatch(/[\u2013\u2014]/);
  });

  it("the address says the step", () => {
    expect(GUIDE_PAGES.map((p) => stepAt(p.href))).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect([stepAt("/design"), stepAt("/orders/returns"), stepAt("/orders", "?open=5"), stepAt("/")]).toEqual([0, 0, 0, 0]);
  });
});

describe("going through it", () => {
  it("next to the end: each step is told to the server, then it ended", async () => {
    guide.openGuide({ step: 1, first: false });
    for (let i = 2; i <= 9; i++) {
      guide.guideTo(i, push);
      /* its page opens */
      const [path, search = ""] = GUIDE_PAGES[i - 1].href.split("?");
      guide.guideArrives(path, search && `?${search}`);
    }
    expect(sent).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9].map((step) => ({ step })));
    expect(push.mock.calls.map(([href]) => href)).toEqual(GUIDE_PAGES.slice(1).map((p) => p.href));
    expect(guide.guideNow()).toEqual({ step: 9, ask: false });
    guide.endGuide("done");
    expect([guide.guideNow(), RUNNING(), guide.guideWaiting()]).toEqual([null, null, false]);
    await settle();
    expect(sent.at(-1)).toEqual({ step: 9, end: "done" });
    expect(ENDED()).toBe("1");
  });

  it("back, by its button or the browser's, shows the step of the page", () => {
    guide.openGuide({ step: 1, first: false });
    guide.guideTo(2, push);
    guide.guideTo(3, push);
    guide.guideTo(2, push);
    expect(guide.guideNow()?.step).toBe(2);
    guide.guideArrives("/dashboard", "");
    expect(guide.guideNow()?.step).toBe(1);
  });

  it("a reload goes on; any other page closes it for now, and it is not an end", async () => {
    guide.openGuide({ step: 1, first: false });
    guide.guideTo(4, push);
    reload("/wallet");
    expect(guide.guideNow()).toEqual({ step: 4, ask: false });
    guide.guideArrives("/support", "");
    expect([guide.guideNow(), guide.guideWaiting()]).toEqual([null, true]);
    reload("/wallet");
    expect(guide.guideNow()).toBeNull();
    server.step = 4;
    const at = await guide.askGuide();
    expect(at).toEqual({ step: 4, first: false });
    if (at) guide.openGuide(at);
    expect(guide.guideNow()).toEqual({ step: 4, ask: true });
    guide.guideTo(4, push);
    expect(guide.guideNow()).toEqual({ step: 4, ask: false });
  });

  it.each([0, 503, 429])("a skip the server did not take (%s) stays skipped here, and is sent again until it does", async (status) => {
    guide.openGuide({ step: 1, first: false });
    server.status = status;
    guide.endGuide("skip");
    await settle();
    expect([guide.guideNow(), guide.guideWaiting()]).toEqual([null, false]);
    /* signed out by another device: what was not sent outlives it */
    forgetAccount(me, { keepUnsent: true });
    sent.length = 0;
    server.status = 200;
    guide.sendGuideEnd();
    await settle();
    expect(sent).toEqual([{ step: 1, end: "skip" }]);
    expect(ENDED()).toBe("1");
    guide.sendGuideEnd();
    expect(sent).toHaveLength(1);
  });

  it("taken again from the account menu, it changes nothing that is kept", async () => {
    guide.openGuide({ step: 1, first: false });
    guide.endGuide("skip");
    await settle();
    sent.length = 0;
    guide.guideTo(1, push);
    guide.guideTo(2, push);
    guide.endGuide("done");
    await settle();
    expect(sent).toEqual([]);
    expect(ENDED()).toBe("1");
  });

  it("nothing of it stays after a log out, or for another account", async () => {
    guide.openGuide({ step: 1, first: false });
    forgetAccount(me, { keepUnsent: false });
    expect(RUNNING()).toBeNull();
    guide.endGuide("skip");
    await settle();
    expect(ENDED()).toBe("1");
    forgetOtherAccounts("other@x.com");
    expect(ENDED()).toBeNull();
  });
});

describe.each([
  ["a merchant just signed up or in", true],
  ["someone not signed in", false],
])("the made-up store behind it, the first time: %s", (_who, signedIn) => {
  let email = "";
  const products = async () => {
    await readAgain(["products"]);
    return kindNow("products")?.length ?? 0;
  };
  const start = async () => {
    const stop = waitToStart();
    await settle();
    return stop;
  };
  beforeEach(() => {
    email = signedIn ? me : "";
    if (!signedIn) signInAs(null);
    if (!signedIn) me = "";
    local.kept.clear();
    if (!email) vi.stubGlobal("document", { cookie: "bastah-guest=1" });
    tab.setItem("seen-tickets", "his own");
  });
  afterEach(() => {
    guide.closeGuide();
    vi.unstubAllGlobals();
    vi.stubGlobal("fetch", fetched);
    signInAs(null);
  });

  /* (an end is kept for the whole page, and everyone not signed in is one name: theirs is the last) */
  it.each<[string, () => void]>([
    ["left for another page", () => guide.guideArrives("/support", "")],
    ...(signedIn ? [["finished", () => guide.endGuide("done")] as [string, () => void]] : []),
    ["skipped", () => guide.endGuide("skip")],
  ])("its products show until the guide is %s, then his own store is back and he is still signed in", async (_how, close) => {
    await start();
    expect([demoActive(), guideStoreOn(), guide.guideNow()?.step, signedInAs()]).toEqual([true, true, 1, email || null]);
    expect(await products()).toBeGreaterThan(3);
    guide.guideTo(3, push);
    expect(await products()).toBeGreaterThan(3);
    expect(guide.guideJustClosed()).toBe(false);
    close();
    expect([guide.guideNow(), demoActive(), tab.getItem("bastah-demo"), tab.getItem("bastah-demo-data")]).toEqual([null, false, null, null]);
    expect([pageTab.getItem("seen-tickets"), signedInAs(), onServer(), guide.guideJustClosed()]).toEqual(["his own", email || null, !!email, true]);
    guide.guideArrives("/orders", "");
    expect(guide.guideJustClosed()).toBe(false);
    await settle();
    if (email) expect(sent.slice(0, 2)).toEqual([{ step: 1 }, { step: 3 }]);
    else expect(await products()).toBe(0);
  });

  it(`taken again from the account menu: ${signedIn ? "his own store" : "the made-up one again"}`, async () => {
    await start();
    guide.endGuide("skip");
    guide.guideTo(1, push);
    expect([guide.guideNow()?.step, demoActive()]).toEqual([1, !signedIn]);
    guide.endGuide("skip");
    expect(demoActive()).toBe(false);
  });
});

describe("the made-up store is not behind it", () => {
  it("when it is continued on a later visit", async () => {
    server.step = 4;
    waitToStart();
    await settle();
    expect([guide.guideNow(), demoActive()]).toEqual([{ step: 4, ask: true }, false]);
    guide.guideTo(4, push);
    expect([guide.guideNow()?.step, demoActive()]).toEqual([4, false]);
  });

  it("when it was left on its first step", async () => {
    server.step = 1;
    waitToStart();
    await settle();
    expect([guide.guideNow()?.step, demoActive()]).toEqual([1, false]);
  });

  it("and the tour at /demo is not touched by it", () => {
    startDemo("ar");
    guide.guideArrives("/orders", "");
    expect([demoActive(), guideStoreOn(), guide.guideNow(), accountHere()]).toEqual([true, false, null, false]);
  });
});

describe("opening by itself on Home", () => {
  const start = async () => {
    const stop = waitToStart();
    await settle();
    return stop;
  };

  it("a new account: from the first step, and the other pop-ups wait", async () => {
    await start();
    expect(guide.guideNow()).toEqual({ step: 1, ask: false });
    expect(page.slot.open).toBe(true);
  });

  it("left in the middle: it asks to continue from there", async () => {
    server.step = 4;
    await start();
    expect(guide.guideNow()).toEqual({ step: 4, ask: true });
  });

  it("not signed in, and an account that had it: never", async () => {
    server.ask = false;
    await start();
    expect([guide.guideNow(), page.slot.open, ENDED()]).toEqual([null, false, "1"]);
    server.ask = true;
    await start();
    expect(guide.guideNow()).toBeNull();
    signInAs(null);
    await start();
    expect(guide.guideNow()).toBeNull();
  });

  it.each([0, 500])("the server can't say (%s): not now, and the next visit asks again", async (status) => {
    server.status = status;
    (await start())();
    expect([guide.guideNow(), page.slot.open]).toEqual([null, false]);
    server.status = 200;
    await start();
    expect(guide.guideNow()?.step).toBe(1);
  });

  it.each([
    ["«كيف سمعت عن بسطة؟» first", () => void (page.heard = true), () => void (page.heard = false)],
    ["the 2-step ask first", () => tab.setItem(TWO_STEP_ASK, "1"), () => tab.removeItem(TWO_STEP_ASK)],
    ["another pop-up is open", () => void (page.slot.open = true), () => void (page.slot.open = false)],
    ["a rejected document has the page", () => void (page.slot.doc = true), () => void (page.slot.doc = false)],
  ])("%s: it waits, then opens", async (_what, before, over) => {
    before();
    await start();
    expect(guide.guideNow()).toBeNull();
    over();
    changed();
    await settle();
    expect(guide.guideNow()?.step).toBe(1);
  });

  it("on his way to turn the 2-step on: not on this visit, but on the next", async () => {
    tab.setItem(TWO_STEP_ASK, "1");
    const leave = await start();
    tab.setItem(TWO_STEP_BACK, "/dashboard");
    tab.removeItem(TWO_STEP_ASK);
    changed();
    await settle();
    expect(guide.guideNow()).toBeNull();
    leave();
    await start();
    expect(guide.guideNow()?.step).toBe(1);
  });

  it("the card's code comes slowly: nothing has begun until it is here, and what he did meanwhile counts", async () => {
    const slow = () => {
      let here = () => {};
      page.card = new Promise<void>((done) => (here = done));
      return () => (here(), settle());
    };
    let arrives = slow();
    await start();
    expect([guide.guideNow(), RUNNING(), page.slot.open]).toEqual([null, null, true]);
    page.busy = true;
    await arrives();
    expect([guide.guideNow(), page.slot.open]).toEqual([null, false]);
    page.busy = false;
    /* he opened Wallet himself */
    arrives = slow();
    (await start())();
    guide.guideArrives("/wallet", "");
    await arrives();
    expect([guide.guideNow(), sent]).toEqual([null, []]);
    page.card = Promise.reject(new Error("no connection"));
    await start();
    expect([guide.guideNow(), page.slot.open]).toEqual([null, false]);
    arrives = slow();
    await start();
    await arrives();
    expect(guide.guideNow()).toEqual({ step: 1, ask: false });
  });

  it("he started something meanwhile, or left the page: the place is free again", async () => {
    page.busy = true;
    await start();
    expect([guide.guideNow(), page.slot.open]).toEqual([null, false]);
    page.busy = false;
    waitToStart()();
    await settle();
    expect([guide.guideNow(), page.slot.open]).toEqual([null, false]);
  });
});
