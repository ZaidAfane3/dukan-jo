import type { Metadata } from "next";
import { SignupForm } from "@/components/SignupForm";
import { shareMeta } from "@/components/shareMeta";

export const metadata: Metadata = {
  title: "دكان | إنشاء حساب",
  description: "Create your Dukkan account and launch your online store in minutes.",
  /* one address for the page, whichever tab it opens on (?tab=login) */
  alternates: { canonical: "/signup" },
  ...shareMeta({ title: "دكان | إنشاء حساب", description: "أنشئ حسابك في دكان وأطلق متجرك الإلكتروني في دقائق.", url: "/signup" }),
};

export default function SignupPage() {
  return <SignupForm />;
}
