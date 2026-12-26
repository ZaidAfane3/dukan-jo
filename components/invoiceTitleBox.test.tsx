/* The invoice page's title box shows the word the customer gets: the invoice's language, not the page's. */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

const page = vi.hoisted(() => ({ lang: "en" }));
vi.mock("next/navigation", () => ({ usePathname: () => "/orders/invoices", useRouter: () => ({ push: () => {}, replace: () => {}, prefetch: () => {} }), useSearchParams: () => new URLSearchParams() }));
vi.mock("./Prefs", async (real) => ({ ...(await real<object>()), usePrefs: () => ({ lang: page.lang, setLang: () => {} }) }));
vi.mock("./DashboardBar", () => ({ DashboardBar: () => null }));

import { Invoices } from "./Invoices";
import { defaultInvoice } from "./ordersContent";

it.each([["en", "ar", "فاتورة"], ["ar", "en", "Invoice"], ["en", "en", "Invoice"]] as const)("page %s, invoice %s: %s", (lang, invoiceLang, word) => {
  page.lang = lang;
  const was = defaultInvoice.invoiceLang;
  defaultInvoice.invoiceLang = invoiceLang;
  try {
    const box = renderToStaticMarkup(createElement(Invoices)).match(/<input[^>]*id="iv-title"[^>]*>/)?.[0];
    expect(box).toContain(`value="${word}"`);
    expect(box).toContain(`placeholder="${word}"`);
  } finally {
    defaultInvoice.invoiceLang = was;
  }
});
