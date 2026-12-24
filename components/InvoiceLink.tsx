"use client";

import { useMemo } from "react";
import { InvoiceSheet, type SheetData } from "./InvoiceSheet";
import { usePageTitle } from "./pageTitle";
import { invoicePageCopy, invoiceWords, type InvoiceSettings } from "./ordersContent";
import { resolveLogo } from "./storefront/parts";
import type { LogoConfig } from "./storefront/config";
import { langOr } from "./langs";

/* The invoice a store's customer opens from his invoice email (app/invoice; the link and the data: server/invoiceEmails.ts).
   The same A4 sheet the merchant prints from his order (components/InvoiceSheet.tsx), drawn with the store's saved invoice
   settings and the order as the server keeps it, in the invoice's language, with one button that prints it (the print
   window also saves it as a PDF). Only the sheet goes to paper (app/globals.css "invoice-page"). */

const START_LOGO: LogoConfig = { kind: "auto", sample: "shop", image: "" };

export function InvoiceLink({ settings, data, marks, store }: {
  settings: InvoiceSettings;
  data: SheetData;
  marks: boolean;
  store: { name: string; color: string; url: string; logo: LogoConfig | null; setupLogo: string };
}) {
  const L = langOr(settings.invoiceLang);
  const c = invoicePageCopy[L];
  const title = settings.customTitle.trim() || invoiceWords[L].title;
  /* the tab in the invoice's language too (app/invoice sends it in both, before the invoice is known) */
  usePageTitle(`${title} · ${store.name}`);
  const face = useMemo(() => ({ name: store.name, color: store.color, url: store.url, logo: resolveLogo(store.logo ?? START_LOGO, store.setupLogo) }), [store]);
  return (
    <main dir={L === "ar" ? "rtl" : "ltr"} lang={L} className="invoice-page dash min-h-screen bg-page px-4 py-8 max-[620px]:px-2">
      <div className="invoice-page-chrome mx-auto mb-4 flex max-w-[600px] flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <b className="block truncate text-base font-bold">
            <bdi>{title}</bdi> · <bdi>{store.name}</bdi>
          </b>
          <small className="text-[12px] text-muted">{c.printHint}</small>
        </div>
        <button type="button" onClick={() => window.print()} className="h-[42px] rounded-full bg-btn-ink px-5 text-[13px] font-semibold text-white transition hover:-translate-y-0.5 hover:bg-btn-ink-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
          {c.print}
        </button>
      </div>
      <InvoiceSheet s={settings} data={data} marks={marks} store={face} />
    </main>
  );
}

/** Why the page opens no invoice: a wrong link, invoice emails switched off in Diwan, an expired link, an order cancelled
    or deleted, too many opens in a short while, or the server couldn't look just now ("failed": "Try again") */
export type GoneWhy = "missing" | "off" | "expired" | "gone" | "slow" | "failed";

/** What the page says when its link opens no invoice, in Arabic and English (the link doesn't say which the customer
    reads). For an expired link or an order no longer there: the store's name (to its page) and a way to reach it.
    data-invoice-state tells middleware.ts which status the page is sent with (410, 404, 429 or 503). */
export function InvoiceGone({ why, store }: { why: GoneWhy; store?: { name: string; url: string; contact: string } }) {
  const w = invoicePageCopy[why];
  const c = invoicePageCopy;
  return (
    <main data-invoice-state={why} className="dash grid min-h-screen grid-cols-[minmax(0,1fr)] place-items-center bg-page px-5">
      <div className="grid max-w-[460px] gap-3 rounded-[18px] border border-fg/10 bg-card px-6 py-6 text-center">
        <p dir="rtl" lang="ar" className="text-[15px] font-semibold leading-[1.7]">{w.ar}</p>
        <p dir="ltr" lang="en" className="text-[14px] leading-[1.6] text-muted">{w.en}</p>
        {why === "failed" && (
          <button type="button" onClick={() => window.location.reload()} className="mt-1 inline-flex min-h-11 items-center justify-self-center rounded-full bg-btn-ink px-5 text-[13px] font-semibold text-white transition hover:bg-btn-ink-hover">
            <span lang="ar">{c.again.ar}</span>
            <span className="mx-1.5 opacity-50">·</span>
            <span lang="en">{c.again.en}</span>
          </button>
        )}
        {store && (
          <div className="mt-1 grid justify-items-center gap-2 border-t border-fg/10 pt-4">
            <p className="text-[14px]">
              <span className="text-muted">
                <span lang="ar">{c.store.ar}</span> · <span lang="en">{c.store.en}</span>:{" "}
              </span>
              {store.url ? (
                <a href={store.url} rel="noopener" className="font-semibold underline-offset-2 hover:underline">
                  <bdi>{store.name}</bdi>
                </a>
              ) : (
                <b className="font-semibold"><bdi>{store.name}</bdi></b>
              )}
            </p>
            {store.contact && (
              <a
                href={store.contact}
                rel="noopener noreferrer"
                target={store.contact.startsWith("https:") ? "_blank" : undefined}
                className="inline-flex h-[40px] items-center rounded-full bg-btn-ink px-5 text-[13px] font-semibold text-white transition hover:-translate-y-0.5 hover:bg-btn-ink-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <span lang="ar">{c.contact.ar}</span>
                <span className="mx-1.5 opacity-50">·</span>
                <span lang="en">{c.contact.en}</span>
              </a>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
