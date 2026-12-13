import type { Metadata } from "next";
import { InfoPages } from "@/components/InfoPages";

export const metadata: Metadata = {
  title: "دكان | الصفحات",
  description: "About us, size guide, FAQ and any page you add to your store.",
};

/* «الصفحات»: his own pages (about us, size guide...); the policies are at /pages */
export default function MyPagesPage() {
  return <InfoPages screen="pages" />;
}
