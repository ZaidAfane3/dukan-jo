import type { Metadata } from "next";
import { ThemeStore } from "@/components/ThemeStore";

export const metadata: Metadata = {
  title: "بسطة | متجر الثيمات",
  description: "Ready-made designs for your store.",
};

export default function ThemesPage() {
  return <ThemeStore />;
}
