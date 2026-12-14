"use client";

import { useMemo } from "react";
import { InvoiceSheet, type SheetData } from "./InvoiceSheet";
import { invoicePageCopy, invoiceWords, type InvoiceSettings } from "./ordersContent";
import { resolveLogo } from "./storefront/parts";
import type { LogoConfig } from "./storefront/config";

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
  const L = settings.invoiceLang === "en" ? "en" : "ar";
  const c = invoicePageCopy[L];
  const title = settings.customTitle.trim() || invoiceWords[L].title;
  const face = useMemo(() => ({ name: store.name, color: store.color, url: store.url, logo: resolveLogo(store.logo ?? START_LOGO, store.setupLogo) }), [store]);
  return (
    <main dir={L === "ar" ? "rtl" : "ltr"} lang={L} className="invoice-page dash min-h-screen bg-page px-4 py-8 max-[620px]:px-2">
      <div className="invoice-page-chrome mx-auto mb-4 flex max-w-[600px] flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <b className="block truncate text-base font-bold">
            {title} · {store.name}
          </b>
          <small className="text-[12px] text-muted">{c.printHint}</small>
        </div>
        <button type="button" onClick={() => window.print()} className="h-[42px] rounded-full bg-fg px-5 text-[13px] font-semibold text-white transition hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
          {c.print}
        </button>
      </div>
      <InvoiceSheet s={settings} data={data} marks={marks} store={face} />
    </main>
  );
}

/** What the page says when its link opens no invoice: a wrong link, or invoice emails switched off in Diwan */
export function InvoiceGone({ why }: { why: "missing" | "off" }) {
  const w = invoicePageCopy[why];
  return (
    <main className="dash grid min-h-screen place-items-center bg-page px-5">
      <div className="grid max-w-[460px] gap-3 rounded-[18px] border border-fg/10 bg-card px-6 py-6 text-center">
        <p dir="rtl" lang="ar" className="text-[15px] font-semibold leading-[1.7]">{w.ar}</p>
        <p dir="ltr" lang="en" className="text-[14px] leading-[1.6] text-muted">{w.en}</p>
      </div>
    </main>
  );
}
