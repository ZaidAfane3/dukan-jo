import type { Metadata } from "next";
import { ObjectionPage } from "@/components/WalletObjection";

export const metadata: Metadata = {
  title: "دكان | اعترض على العمولة",
  description: "Question Dukkan's commission: every order behind it, then your objection and Dukkan's answer.",
};

/* «اعترض على العمولة» (the Wallet's strip, «تابع اعتراضك», the bell's answered notice): its own page, a plain statement
   and a plain form, because it is money (the owner, 13 Dec 2026). Under /wallet, so robots.ts and safe.ts already
   cover it. */
export default function WalletObjectionPage() {
  return <ObjectionPage />;
}
