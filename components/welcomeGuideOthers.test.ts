/* What a page's bar does as it opens while the welcome guide is open in the tab (welcomeGuideState.ts guideOn): the other
   pop-ups wait for a later page, and the menu's red number stays. */
import { beforeEach, describe, expect, it, vi } from "vitest";

/* a page's first draw, by hand: only its layout effects run */
const ends = vi.hoisted(() => [] as (() => void)[]);
vi.mock("react", async (real) => ({
  ...(await real<object>()),
  useState: (first: unknown) => [typeof first === "function" ? first() : first, () => {}],
  useRef: (current: unknown) => ({ current }),
  useCallback: (f: unknown) => f,
  useEffect: () => {},
  useLayoutEffect: (run: () => unknown) => {
    const end = run();
    if (typeof end === "function") ends.push(end as () => void);
  },
}));
vi.mock("./Prefs", () => ({ usePrefs: () => ({ lang: "en" }), LangSwitch: () => null }));
vi.mock("next/navigation", () => ({ usePathname: () => window.location.pathname, useRouter: () => ({}) }));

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
const win = Object.assign(new EventTarget(), { localStorage: local, sessionStorage: tab, location: new URL("https://x.test/orders"), setTimeout, clearTimeout });
Object.assign(globalThis, { Storage: FakeStorage, localStorage: local, sessionStorage: tab, window: win, document: Object.assign(new EventTarget(), { visibilityState: "visible" }) });
const sent: string[] = [];
vi.stubGlobal("fetch", (url: string, o?: { method?: string }) => {
  sent.push(`${o?.method ?? "GET"} ${url}`);
  return new Promise(() => {});
});

const { installAccounts, signInAs } = await import("./demoSandbox");
const { TWO_STEP_ASK } = await import("./accounts");
const { HeardAbout } = await import("./HeardAbout");
const { TwoStepPrompt } = await import("./TwoStepPrompt");
const { popupSlot } = await import("./MerchantPopup");
const { useMerchantBadges } = await import("./merchantBadges");
const guide = await import("./welcomeGuideState");
installAccounts();

const ME = "m@x.com";
const RUNNING = `bastah-guide-step:${ME}`;
const tours: [string, () => void][] = [
  ["on the page the tour moved to", () => guide.guideTo(2, () => {})],
  ["on that page loaded again, before the tour is drawn", () => tab.setItem(RUNNING, "1")],
];

beforeEach(() => {
  ends.splice(0).forEach((end) => end());
  signInAs(ME);
  guide.closeGuide();
  local.setItem(`bastah-heard-done:${ME}`, "1");
  tab.setItem(TWO_STEP_ASK, "1");
  win.location = new URL("https://x.test/orders");
  sent.length = 0;
});

describe.each([
  ["«كيف سمعت عن بسطة؟»", () => (local.removeItem(`bastah-heard-done:${ME}`), HeardAbout()), "GET /api/account/heard-about"],
  ["the 2-step ask", () => TwoStepPrompt(), "GET /api/auth/totp/setup"],
])("%s", (_what, open, asks) => {
  it.each(tours)("%s: waits, and is asked on a page after it", (_when, tour) => {
    tour();
    sent.length = 0;
    open();
    expect([sent, popupSlot.open]).toEqual([[], false]);
    guide.closeGuide();
    open();
    expect([sent, popupSlot.open]).toEqual([[asks], true]);
  });
});

describe("the red number beside Orders", () => {
  it.each(tours)("%s: stays", (_when, tour) => {
    tour();
    sent.length = 0;
    useMerchantBadges("/orders");
    expect(sent).toEqual(["GET /api/badges"]);
  });

  it("goes when he opens the page himself, also with a tour left on another page", () => {
    useMerchantBadges("/orders");
    tab.setItem(RUNNING, "1");
    win.location = new URL("https://x.test/marketing/abandoned-carts");
    useMerchantBadges("/marketing/abandoned-carts");
    expect(sent).toEqual(["POST /api/badges", "POST /api/badges"]);
  });
});
