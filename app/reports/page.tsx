import type { Metadata } from "next";
import { Reports } from "@/components/Reports";

export const metadata: Metadata = {
  title: "دكان | التقارير",
  description: "Your numbers, clearly: sales, visitors, payments and your busiest hours.",
};

export default function ReportsPage() {
  return <Reports />;
}
