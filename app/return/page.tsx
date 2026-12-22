import type { Metadata } from "next";
import { ReturnLink } from "@/components/ReturnLink";

export const metadata: Metadata = {
  title: "طلب إرجاع | Return",
  description: "A customer's return of one order.",
  /* a page for one customer of one store, never for search engines, and its link is never sent on to another site */
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

/* Where the return link of a store's "delivered" email leads (server/returns.ts returnAddress): /return#r=<token>. The
   part after the "#" never reaches the server, so the page's own script asks which store it is for and goes on to that
   store's return page (components/ReturnLink.tsx). */
export default function ReturnPage() {
  return <ReturnLink />;
}
