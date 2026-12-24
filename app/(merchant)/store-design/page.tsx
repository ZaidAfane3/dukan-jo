import type { Metadata } from "next";
import { StoreDesign } from "@/components/StoreDesign";

export const metadata: Metadata = {
  title: "بسطة | تصميم المتجر",
  description: "Your store's design: open the store designer in a new tab, or pick a theme.",
};

export default function StoreDesignPage() {
  return <StoreDesign />;
}
