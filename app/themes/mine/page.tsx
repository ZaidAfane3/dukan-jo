import type { Metadata } from "next";
import { MyThemes } from "@/components/MyThemes";

export const metadata: Metadata = {
  title: "بسطة | ثيماتي",
  description: "Your free, bought and saved designs.",
};

export default function MyThemesPage() {
  return <MyThemes />;
}
