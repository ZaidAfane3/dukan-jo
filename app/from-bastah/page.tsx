import type { Metadata } from "next";
import { FromBastahList } from "@/components/FromBastah";

export const metadata: Metadata = {
  title: "بسطة | من بسطة",
  description: "Guides, news and rules from the Bastah team.",
};

export default function FromBastahPage() {
  return <FromBastahList />;
}
