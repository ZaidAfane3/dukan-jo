import { DashSkeleton } from "@/components/DashSkeleton";

/* Shown while the abandoned carts opens: the dashboard's frame with this page's own shape (components/DashSkeleton.tsx). */
export default function Loading() {
  return <DashSkeleton variant="abandoned" />;
}
