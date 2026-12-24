import type { Metadata } from "next";
import { StoreLink } from "@/components/StoreLink";

export const metadata: Metadata = {
  title: "بسطة | رابط المتجر",
  description: "Your store's link on Bastah: copy it, share it or change it.",
};

export default function StoreLinkPage() {
  return <StoreLink />;
}
