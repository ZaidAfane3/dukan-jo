import type { Metadata } from "next";
import { AbandonedCarts } from "@/components/AbandonedCarts";

export const metadata: Metadata = {
  title: "بسطة | السلات المتروكة",
  description: "See the carts customers left behind and send them a reminder.",
};

export default function AbandonedCartsPage() {
  return <AbandonedCarts />;
}
