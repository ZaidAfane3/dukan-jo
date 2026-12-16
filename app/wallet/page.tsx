import type { Metadata } from "next";
import { Wallet } from "@/components/Wallet";

export const metadata: Metadata = {
  title: "بسطة | المحفظة",
  description: "Your store's money: what customers paid, Bastah's commission and your Bastah Card.",
};

export default function WalletPage() {
  return <Wallet />;
}
