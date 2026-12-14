import type { Metadata } from "next";
import { InvoiceGone, InvoiceLink } from "@/components/InvoiceLink";
import { invoiceForLink } from "@/server/invoiceEmails";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "الفاتورة | Invoice",
  description: "A store's invoice for one order.",
  /* a page for one customer of one store, never for search engines, and its link is never sent on to another site */
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

/* Where the button of a store's invoice email leads (server/invoiceEmails.ts invoicePage): /invoice?t=<link>. Anyone
   holding the link sees that one order's invoice, without signing in, the A4 sheet the merchant prints, and can print it
   or save it as a PDF. A link that isn't a real one, an order or store that is gone, or a suspended store opens no
   invoice; nor does any link while Diwan has invoice emails off. */
export default async function InvoicePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const token = typeof sp.t === "string" ? sp.t.slice(0, 120) : "";
  const view = token ? await invoiceForLink(token).catch((e) => (console.error("[invoice page]", (e as Error)?.message ?? e), null)) : null;
  if (view === "off") return <InvoiceGone why="off" />;
  if (!view) return <InvoiceGone why="missing" />;
  return <InvoiceLink settings={view.settings} data={view.data} marks={view.marks} store={view.store} />;
}
