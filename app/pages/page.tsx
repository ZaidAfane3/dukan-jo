import type { Metadata } from "next";
import { InfoPages } from "@/components/InfoPages";

export const metadata: Metadata = {
  title: "دكان | السياسات",
  description: "Your store's return, terms and privacy policies, and policies of your own.",
};

/* «السياسات»: Dukkan's three policies and his own; his other pages are at /pages/mine */
export default function PoliciesPage() {
  return <InfoPages screen="policies" />;
}
