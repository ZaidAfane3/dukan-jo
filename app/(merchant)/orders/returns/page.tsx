import type { Metadata } from "next";
import { OrderReturns } from "@/components/OrderReturns";

export const metadata: Metadata = {
  title: "بسطة | طلبات الإرجاع",
  description: "Products your customers want to return.",
};

export default function OrderReturnsPage() {
  return <OrderReturns />;
}
