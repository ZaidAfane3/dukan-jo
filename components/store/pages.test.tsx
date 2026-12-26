/* The pages that show a kind (memory.ts useKind): until it is read they never show its default as his, they say so when
   it could not be read, and what became of a change is said also to a menu opened again meanwhile. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Outcome } from "./backend";

const kind = vi.hoisted(() => ({ slot: {} as Record<string, unknown>, job: null as Promise<unknown> | null, now: null as unknown }));
vi.mock("./memory", async (real) => ({ ...(await real<object>()), useKind: () => kind.slot, onItsWay: () => kind.job, kindNow: () => kind.now }));
vi.mock("../Prefs", () => ({ usePrefs: () => ({ lang: "en" }) }));
vi.mock("../demoSandbox", async (real) => ({ ...(await real<object>()), useDemo: () => false }));
vi.mock("../DashboardBar", () => ({ DashboardBar: () => null }));
vi.mock("../ReadyToSell", async (real) => ({ ...(await real<object>()), useSellReady: () => ({ read: true, missing: [], why: {} }), setupComesFirst: () => false }));
/* a component called by hand keeps its state here, and its effects run at once */
const hand = vi.hoisted(() => ({ on: false, at: 0, cells: [] as unknown[] }));
vi.mock("react", async (real) => {
  const react = await real<typeof import("react")>();
  return {
    ...react,
    useState: (first: unknown) => {
      if (!hand.on) return react.useState(first);
      const i = hand.at++;
      if (!(i in hand.cells)) hand.cells[i] = first;
      return [hand.cells[i], (v: unknown) => void (hand.cells[i] = v)];
    },
    useEffect: (f: () => void, deps?: unknown[]) => (hand.on ? void f() : react.useEffect(f, deps)),
  };
});
const { StoreQrCard } = await import("../StoreQrCard");
const { StoreStatus } = await import("../StoreStatus");
const { Reminders } = await import("../Reminders");
const { KindFailed } = await import("./words");

const failed = renderToStaticMarkup(createElement(KindFailed, { lang: "en" })).replace(/<[^>]*>/g, "");
beforeEach(() => {
  kind.job = kind.now = null;
  Object.assign(hand, { on: false, at: 0, cells: [] });
});

describe("the QR code's card", () => {
  const draw = (state: string) => {
    kind.slot = { state, value: { logo: false, color: "ink" }, going: null };
    return renderToStaticMarkup(createElement(StoreQrCard, { slug: "s", name: "S", logo: null, lang: "en" }));
  };
  const code = /role="img" aria-label="QR code: /;
  const locked = (html: string) => [...html.matchAll(/<button[^>]*(?:role="(?:switch|radio)"|aria-haspopup)[^>]*>/g)].map(([b]) => / disabled=""/.test(b));

  it("read: his code, to change and download", () => {
    const html = draw("ready");
    expect(html).toMatch(code);
    expect(locked(html)).toEqual([false, false, false, false]);
  });

  it.each(["loading", "failed"])("%s: no code that may not be his, and nothing to press", (state) => {
    const html = draw(state);
    expect(html).not.toMatch(code);
    expect(locked(html)).toEqual([true, true, true, true]);
    expect(html.includes("skeleton")).toBe(state === "loading");
    expect(html.replace(/<[^>]*>/g, "").includes(failed)).toBe(state === "failed");
  });
});

describe("the account menu's switch", () => {
  const words = (x: unknown): string => (typeof x === "string" ? x : Array.isArray(x) ? x.map(words).join(" ") : x && typeof x === "object" && "props" in x ? words((x as ReactElement<{ children?: unknown }>).props.children) : "");
  const draw = () => {
    Object.assign(hand, { on: true, at: 0 });
    const said = words(StoreStatus({ lang: "en" }));
    hand.on = false;
    return said;
  };
  const slot = (going: object | null) => ({ state: "ready", value: { on: false, ready: false }, going });

  it("could not be read: says so", () => {
    kind.slot = { state: "failed", value: { on: false, ready: false }, going: null };
    expect(renderToStaticMarkup(createElement(StoreStatus, { lang: "en" })).replace(/<[^>]*>/g, "")).toContain(failed);
  });

  it.each([
    ["refused", { result: "offline" }, "Couldn't save. Try again."],
    ["refused as not ready to sell", { result: "refused", missing: ["pay"], why: {} }, "way to pay"],
  ] as [string, Outcome, string][])("opened again while a switch is on its way, then %s: said", async (_, answer, says) => {
    const closed = answer.result === "refused";
    kind.slot = { ...slot({ on: !closed }), value: { on: closed, ready: false } };
    kind.now = { on: closed, ready: false };
    kind.job = Promise.resolve(answer);
    expect(draw()).not.toMatch(new RegExp(says, "i"));
    await kind.job;
    kind.job = null;
    kind.slot = { ...slot(null), value: { on: closed, ready: false } };
    expect(draw()).toMatch(new RegExp(says, "i"));
  });
});

describe("the reminders", () => {
  const one = { id: 1, name: "Buy again soon", amount: 1, unit: 1, channel: 0, discount: 0, active: true };
  const draw = (state: string, shown: object[] = []) => {
    kind.slot = { state, value: shown, shown, going: null };
    return renderToStaticMarkup(createElement(Reminders, { kind: "repurchase" }));
  };
  const none = "No reminders yet";

  it("read: his list, or that there is none", () => {
    expect(draw("ready", [one])).toContain(one.name);
    expect(draw("ready", [one])).not.toContain(none);
    expect(draw("ready")).toContain(none);
  });

  it.each(["loading", "failed"])("%s: never said to be empty", (state) => {
    const html = draw(state);
    expect(html).not.toContain(none);
    expect(html.includes("skeleton")).toBe(state === "loading");
    expect(html.replace(/<[^>]*>/g, "").includes(failed)).toBe(state === "failed");
  });
});

/* pages too big to draw here */
describe("the other pages", () => {
  const read = (f: string) => readFileSync(path.resolve(__dirname, "../..", f), "utf8");
  it.each(["components/Dashboard.tsx", "components/Invoices.tsx", "components/InvoiceSheet.tsx", "components/Onboarding.tsx", "app/(merchant)/store/StorePreview.tsx", "components/ReportsPanels.tsx"])("%s says when it could not be read", (f) => {
    expect(read(f)).toContain("<KindFailed ");
  });
  it("a visitor's checkout loads nothing that asks for the merchant's store", () => {
    const code = read("components/storefront/Cart.tsx");
    expect(code).toContain('await import("./previewCheckout")');
    for (const [line] of code.matchAll(/^import .*(?:store\/|previewCheckout).*$/gm)) expect(line).toMatch(/^import type /);
  });
  it("the designer says neither open nor closed before it knows", () => {
    expect(read("components/designer/Designer.tsx")).toMatch(/isOpen && pauseRead !== "ready" \? \([^)]*null\s*\) : isOpen && closed \?/);
  });
  it("the invoice's bar at the bottom says why the last save was not kept", () => {
    expect(read("components/Invoices.tsx")).toContain("{why || c.unsaved}");
  });
  it("the invoice form says why its picture could not go, with the words of its box", () => {
    const code = read("components/Invoices.tsx");
    expect(code).toContain("return say(pictureLimitWords[lang][picture])");
    expect(code).toContain("return say(pictureProblem(picture, lang))");
  });
  it("the invoice form keeps only what he changed over a newer one", () => {
    expect(read("components/Invoices.tsx")).toContain('setS((cur) => onTop("invoice", was, cur, now))');
  });
});
