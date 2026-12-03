import type { Metadata } from "next";
import { LEGAL_DOCS } from "@/components/legalContent";
import { LegalPage } from "@/components/LegalPage";
import { shareMeta } from "@/components/shareMeta";

/* Dukkan's own privacy policy (components/LegalPage.tsx; its words are in components/legalContent.ts). Sent in Arabic,
   the language every page is first drawn in; the page puts its title in the visitor's language once open. */
const doc = LEGAL_DOCS.privacy;
const title = `دكان | ${doc.title.ar}`;

export const metadata: Metadata = {
  title,
  description: doc.description.ar,
  alternates: { canonical: "/privacy" },
  ...shareMeta({ title, description: doc.description.ar, url: "/privacy" }),
};

export default function PrivacyPage() {
  return <LegalPage kind="privacy" />;
}
