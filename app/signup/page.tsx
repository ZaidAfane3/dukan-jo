import type { Metadata } from "next";
import { SignupForm } from "@/components/SignupForm";

export const metadata: Metadata = {
  title: "دكان | إنشاء حساب",
  description: "Create your Dukkan account and launch your online store in minutes.",
  /* one address for the page, whichever tab it opens on (?tab=login) */
  alternates: { canonical: "/signup" },
};

export default function SignupPage() {
  return <SignupForm />;
}
