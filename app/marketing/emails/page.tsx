import type { Metadata } from "next";
import { CustomerEmails } from "@/components/CustomerEmails";

export const metadata: Metadata = {
  title: "دكان | إشعارات العملاء",
  description: "The emails your customers get after each step of their order, and what visitors left on your store.",
};

export default function CustomerEmailsPage() {
  return <CustomerEmails />;
}
