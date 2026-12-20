import type { Metadata } from "next";
import { BastahUnsubscribe } from "@/components/BastahUnsubscribe";
import { marketingUnsubInfo, readUnsubText, unsubLinkLang } from "@/server/merchantCampaigns";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "بسطة | رسائل بسطة التسويقية",
  description: "Stop Bastah's marketing emails.",
  /* a page for one merchant's email, never for search engines */
  robots: { index: false, follow: false },
};

/* Where "Stop Bastah's marketing emails" in a campaign Bastah's team sent to merchants leads
   (server/merchantCampaigns.ts), and a mail app's own "Unsubscribe" when it opens the address in a browser:
   /unsubscribe/bastah?t=<link> (the old /unsubscribe/dukkan sends here). The link signs the account and the email's
   language, so the page opens in that language. Rendering it changes nothing on the server, so a mail service that
   opens an email's links to check them never changes anyone's emails; the page's own script then stops them as it
   loads (one click, owner 19 Dec 2026) and offers "Undo" (components/BastahUnsubscribe.tsx). */
export default async function BastahUnsubscribePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const token = typeof sp.t === "string" ? sp.t.slice(0, 100) : "";
  const [info, text] = await Promise.all([token ? marketingUnsubInfo(token).catch(() => null) : null, readUnsubText()]);
  return (
    <BastahUnsubscribe token={info ? token : ""} linkLang={unsubLinkLang(token) ?? "ar"} text={text} />
  );
}
