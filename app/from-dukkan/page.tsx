import type { Metadata } from "next";
import { FromDukkanList } from "@/components/FromDukkan";

export const metadata: Metadata = {
  title: "بسطة | من بسطة",
  description: "Guides, news and rules from the Bastah team.",
};

export default function FromDukkanPage() {
  return <FromDukkanList />;
}
