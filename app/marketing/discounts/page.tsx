import type { Metadata } from "next";
import { Discounts } from "@/components/DiscountsPage";

/* Coupons and Free delivery became this one page (13 Dec 2026); their old addresses open it (next.config.mjs) */
export const metadata: Metadata = {
  title: "دكان | الخصومات",
  description: "Discount codes and automatic discounts that apply at checkout: amount off products, buy X get Y, amount off the order and free delivery.",
};

export default function DiscountsPage() {
  return <Discounts />;
}
