import { DashSkeleton } from "@/components/DashSkeleton";

/* Shown while Customer notifications opens: the dashboard frame, the page head and the four step cards. */
export default function Loading() {
  return <DashSkeleton variant="notices" />;
}
