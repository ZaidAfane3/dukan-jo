/* «+ New order»: it waits for what its panel starts from, and says why the order was not made where he can see it. */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { boardCopy, ordersCopy } from "./ordersContent";

const page = vi.hoisted(() => ({ state: {} as Record<string, string>, said: "" }));
/* his store's orders are in: only what a new order needs is on its way */
vi.mock("react", async (real) => {
  const react = await real<typeof import("react")>();
  return { ...react, useState: (first: unknown) => react.useState(first === "loading" ? "ready" : first) };
});
vi.mock("next/navigation", () => ({ useRouter: () => ({}), usePathname: () => "/orders", useSearchParams: () => null }));
vi.mock("./DashboardBar", () => ({ DashboardBar: () => null }));
vi.mock("./Prefs", () => ({ usePrefs: () => ({ lang: "en" }) }));
vi.mock("./useSending", async (real) => ({ ...(await real<object>()), useSaid: () => [page.said, () => {}] }));
vi.mock("./store/memory", async (real) => ({
  ...(await real<object>()),
  useKind: (k: "orders" | "products" | "setup") => {
    const value = readKind(k, null);
    return { state: page.state[k] ?? "ready", value, shown: value, going: null };
  },
}));
const { readKind } = await import("./store/kinds");
const { Orders } = await import("./Orders");
const { ManualOrderPanel } = await import("./OrderBoard");
beforeEach(() => Object.assign(page, { state: {}, said: "" }));

describe("the «+ New order» button", () => {
  const opens = () => {
    const buttons = renderToStaticMarkup(createElement(Orders)).match(/<button[^>]*>(?:(?!<\/button>).)*<\/button>/g) ?? [];
    const own = buttons.filter((b) => b.replace(/<[^>]*>/g, "").includes(ordersCopy.en.newOrder));
    expect(own.length).toBeGreaterThan(0);
    return own.map((b) => !/ disabled=""/.test(b));
  };
  it("opens once his products and setup are in", () => expect(opens()).not.toContain(false));
  it.each([["products", "loading"], ["products", "failed"], ["setup", "loading"], ["setup", "failed"]])("%s %s: it waits", (k, state) => {
    page.state = { [k]: state };
    expect(opens()).not.toContain(true);
  });
  it("what could not be read is said, with a button to try again", () => {
    const words = () => renderToStaticMarkup(createElement(Orders)).replace(/<[^>]*>/g, "");
    expect(words()).not.toContain("Try again");
    page.state = { products: "failed" };
    expect(words()).toContain("Try again");
  });
});

it("why the order was not made is beside its button, never under the fold of the form", () => {
  page.said = "The reason";
  const html = renderToStaticMarkup(createElement(ManualOrderPanel, { lang: "en", products: [], cities: { en: [], ar: [] }, fee: null, way: "own", onClose: () => {}, onCreate: async () => ({ result: "failed" as const }) }));
  const [form, footer] = html.split("<footer>");
  expect(form).toContain(boardCopy.en.total);
  expect(form).not.toContain(page.said);
  expect(footer).toContain(page.said);
});
