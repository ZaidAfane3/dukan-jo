import { DashSkeleton } from "@/components/DashSkeleton";

/* Shown while the discounts page opens: the dashboard's frame with this page's own shape (components/DashSkeleton.tsx). */
export default function Loading() {
  return <DashSkeleton variant="discounts" />;
}
