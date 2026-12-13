import { DashSkeleton } from "@/components/DashSkeleton";

/* Shown while Discounts opens: the dashboard frame, content shaped like the page (a heading and a list, no tab row). */
export default function Loading() {
  return <DashSkeleton variant="table" tabs={0} />;
}
