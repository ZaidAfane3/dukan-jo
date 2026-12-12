import type { Metadata } from "next";
import { HOME_LANGUAGES, HomePage } from "@/components/HomePage";
import { shareMeta } from "@/components/shareMeta";

/* The landing page in English (components/HomePage.tsx). See app/page.tsx for why it is made again hourly. */
export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Dukkan | Launch your online store in minutes",
  description: "Dukkan is the all-in-one e-commerce platform: build your store, take payments, ship orders and market, in one place.",
  alternates: { canonical: "/en", languages: HOME_LANGUAGES },
  ...shareMeta({
    title: "Dukkan | Launch your online store in minutes",
    description: "Build your online store in minutes, with payments, delivery, stock and marketing in one place.",
    url: "/en",
    siteName: "Dukkan",
    locale: "en_US",
  }),
};

export default function EnglishHome() {
  return <HomePage lang="en" />;
}
