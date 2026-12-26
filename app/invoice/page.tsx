import type { Metadata } from "next";
import { headers } from "next/headers";
import { InvoiceGone, InvoiceLink } from "@/components/InvoiceLink";
import { tooManyFor, visitorIp } from "@/server/auth";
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
   holding the link sees that one order's invoice, without signing in, the A4 sheet the merchant prints (with less about
   the customer: server/invoiceEmails.ts invoiceForLink), and can print it or save it as a PDF. A link that isn't a real
   one, an order cancelled or deleted, a link older than Diwan's days, a store that is gone or suspended, or any link
   while Diwan has invoice emails off opens no invoice: the page says why (InvoiceGone), and middleware.ts sends it with
   410 (expired, no longer there), 404 (no such invoice, emails off) or 429 (too many opens). When the server couldn't
   look (503), the link is not called wrong: the page offers "Try again". Never kept by a cache.

   Per visitor at most 60 opens in 10 minutes (more than a customer opening his invoice ever needs), so the links can't
   be guessed at or the page used to load the database. */
const OPENS = 60;
const MINUTES = 10;

export default async function InvoicePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  if (tooManyFor(`invoice-page@visitor:${visitorIp({ headers: await headers() })}`, OPENS, MINUTES)) return <InvoiceGone why="slow" />;
  const token = typeof sp.t === "string" ? sp.t.slice(0, 120) : "";
  const view = token ? await invoiceForLink(token).catch((e) => (console.error("[invoice page]", (e as Error)?.message ?? e), { why: "failed" as const })) : null;
  if (!view) return <InvoiceGone why="missing" />;
  if ("why" in view) return <InvoiceGone why={view.why} store={"store" in view ? view.store : undefined} />;
  return <InvoiceLink settings={view.settings} data={view.data} marks={view.marks} store={view.store} />;
}
