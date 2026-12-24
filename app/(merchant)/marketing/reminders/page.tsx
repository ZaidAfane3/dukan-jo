import type { Metadata } from "next";
import { CartAutoReminders } from "@/components/CartAutoReminders";

export const metadata: Metadata = {
  title: "بسطة | التذكيرات التلقائية",
  description: "Remind customers about the carts they left behind.",
};

/* the store's automatic reminders of abandoned carts (the repurchase page keeps components/Reminders.tsx) */
export default function RemindersPage() {
  return <CartAutoReminders />;
}
