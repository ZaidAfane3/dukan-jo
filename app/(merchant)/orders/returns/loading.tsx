import { DashSkeleton } from "@/components/DashSkeleton";

/* Shown while the return requests open: the archive's cards, the same shape (components/DashSkeleton.tsx). */
export default function Loading() {
  return <DashSkeleton variant="archive" />;
}
