import type { Metadata } from "next";
import { FromBastahPage } from "@/components/FromBastah";

export const metadata: Metadata = {
  title: "بسطة | من بسطة",
};

export default async function BastahPage(props: { params: Promise<{ slug: string }> }) {
  const params = await props.params;
  return <FromBastahPage slug={params.slug} />;
}
