import type { Metadata } from "next";
import { Wallet } from "@/components/Wallet";

export const metadata: Metadata = {
  title: "دكان | المحفظة",
  description: "Your store's money: what customers paid, Dukkan's commission and your Dukkan Card.",
};

export default function WalletPage() {
  return <Wallet />;
}
