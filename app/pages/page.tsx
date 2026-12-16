import type { Metadata } from "next";
import { InfoPages } from "@/components/InfoPages";

export const metadata: Metadata = {
  title: "بسطة | السياسات",
  description: "Your store's return, terms and privacy policies, and policies of your own.",
};

/* «السياسات»: Bastah's three policies and his own; his other pages are at /pages/mine */
export default function PoliciesPage() {
  return <InfoPages screen="policies" />;
}
