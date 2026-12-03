import type { Metadata } from "next";
import { shareMeta } from "@/components/shareMeta";
import { YourStorePage } from "@/components/YourStore";

/* The example store address the site shows everywhere (.../your-store). No store may take it (components/safe.ts), so it
   has a page of its own: "this could be your store", with a box to check a name (components/YourStore.tsx). Public and
   open to search engines; /yourstore is sent here (next.config.mjs). */
const title = "دكان | هنا يمكن أن يكون متجرك";
const description = "هذا هو العنوان الذي نضعه مثالًا في كل مكان على دكان. اختر اسمًا لمتجرك، وتحقق إن كان متاحًا، وأطلق متجرك في دقائق.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/your-store" },
  robots: { index: true, follow: true },
  ...shareMeta({ title, description, url: "/your-store" }),
};

export default function YourStore() {
  return <YourStorePage />;
}
