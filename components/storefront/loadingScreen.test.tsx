/* The store's loading screen (StorefrontTheme `skeleton`) is replaced by the store a moment later: it has no cart, whose
   look for an order on its way would take the answer and forget the order before the store shows its thank-you */
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { PrefsProvider } from "../Prefs";
import { defaultConfig } from "./config";
import { StorefrontTheme } from "./StorefrontTheme";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }), usePathname: () => "/s", useSearchParams: () => new URLSearchParams() }));
vi.mock("./Cart", async (real) => ({ ...(await real<object>()), CartPanel: () => "THE CART" }));

const drawn = (skeleton: boolean) => renderToStaticMarkup(<PrefsProvider><StorefrontTheme config={defaultConfig} store={{ name: "Amman Fashion", description: "", color: "#ae72ff", phone: "" }} firstLang="en" skeleton={skeleton} /></PrefsProvider>);

it("the store has a cart, its loading screen has none", () => {
  expect([drawn(false).includes("THE CART"), drawn(true).includes("THE CART")]).toEqual([true, false]);
});
