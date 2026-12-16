import type { Metadata } from "next";
import { SignupForm } from "@/components/SignupForm";
import { shareMeta } from "@/components/shareMeta";

export const metadata: Metadata = {
  title: "بسطة | إنشاء حساب",
  description: "Create your Bastah account and launch your online store in minutes.",
  /* one address for the page, whichever tab it opens on (?tab=login) */
  alternates: { canonical: "/signup" },
  ...shareMeta({ title: "بسطة | إنشاء حساب", description: "أنشئ حسابك في بسطة وأطلق متجرك الإلكتروني في دقائق.", url: "/signup" }),
};

/* the tab is chosen here, before the page is drawn: read in the browser after, the page first showed "Create account"
   and then jumped to "Sign in" (owner, 16 Dec 2026) */
export default async function SignupPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = await searchParams;
  const login = q.tab === "login" || (q.next === "demo" && !q.tab);
  return <SignupForm initialTab={login ? "login" : "create"} />;
}
