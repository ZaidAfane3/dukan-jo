import type { Metadata } from "next";
import { OrdersArchive } from "@/components/OrdersArchive";

export const metadata: Metadata = {
  title: "بسطة | الأرشيف",
  description: "Delivered orders you are done with.",
};

export default function OrdersArchivePage() {
  return <OrdersArchive />;
}
