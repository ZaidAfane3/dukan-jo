import type { Metadata } from "next";
import { Unsubscribe } from "@/components/Unsubscribe";
import { unsubInfo } from "@/server/campaigns";
import { langOr } from "@/components/langs";

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/* the tab's title in the email's language from the start (the page keeps it when the reader switches: usePageTitle) */
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  return {
    title: (await searchParams).l === "en" ? "Bastah | Unsubscribe" : "بسطة | إلغاء الاشتراك",
    description: "Stop a store's emails.",
    /* a page for one reader of one email, never for search engines */
    robots: { index: false, follow: false },
  };
}

/* Where "Unsubscribe" in a store's campaign email leads, and a mail app's own "Unsubscribe" too when it opens the
   address in a browser (server/campaigns.ts unsubPage, unsubOneClick): /unsubscribe?t=<link>&l=ar|en. Rendering it
   changes nothing on the server, so a mail service that opens the links of an email to check them never unsubscribes
   anyone; the page's own script then unsubscribes as it loads (one click, owner 19 Dec 2026) and offers "Undo"
   (components/Unsubscribe.tsx). */
export default async function UnsubscribePage({ searchParams }: Props) {
  const sp = await searchParams;
  const token = typeof sp.t === "string" ? sp.t.slice(0, 200) : "";
  const lang = langOr(sp.l);
  /* the server couldn't look ("failed") is not a bad link: the page keeps the link, and its own request says if it still
     fails, with "Try again" */
  const info = token ? await unsubInfo(token).catch((e) => (console.error("[unsubscribe page]", (e as Error)?.message ?? e), "failed" as const)) : null;
  if (info === "failed") return <Unsubscribe token={token} store="" logo="" lang={lang} />;
  return <Unsubscribe token={info ? token : ""} store={info?.store ?? ""} logo={info?.logo ?? ""} lang={lang} />;
}
