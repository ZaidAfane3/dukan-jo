import type { Metadata } from "next";
import { HOME_LANGUAGES, HomePage } from "@/components/HomePage";
import { shareMeta } from "@/components/shareMeta";

/* The page is made again at most once an hour, so the support email in its structured data (set by staff in Diwan >
   Platform settings) follows a change within the hour without asking the database on every visit. While the app is
   being built there is no database to ask: that first copy carries the starting email and is replaced on the first
   visit after the hour. */
export const revalidate = 3600;

/* the one address search engines should keep for this page (also when it is opened as /?ref=... or /#faq), and its
   English twin */
export const metadata: Metadata = {
  alternates: { canonical: "/", languages: HOME_LANGUAGES },
  ...shareMeta({ title: "دكان | أطلق متجرك الإلكتروني في دقائق", description: "أنشئ متجرك الإلكتروني في دقائق، واربط المدفوعات والشحن والمخزون والتسويق في مكانٍ واحد.", url: "/" }),
};

export default function Home() {
  return <HomePage />;
}
