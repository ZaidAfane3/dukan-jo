import type { Metadata } from "next";
import { StorePreview } from "./StorePreview";

export const metadata: Metadata = {
  title: "بسطة | معاينة المتجر",
  description: "Preview of the starter storefront.",
};

/* A ready theme's preview (?theme=<id>) and the original design (?original=1) are read here, so the page's first HTML is
   that store's own loading screen (StorePreview); everything else is read in the browser */
export default async function StorePage(props: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = await props.searchParams;
  const theme = typeof q.theme === "string" ? q.theme.slice(0, 80) : undefined;
  return <StorePreview address={{ theme, original: q.original === "1" }} />;
}
