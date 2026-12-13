import { DashSkeleton } from "@/components/DashSkeleton";

/* Shown while the Store design page opens: the dashboard frame, content shaped like the page. */
export default function Loading() {
  return <DashSkeleton variant="design" tabs={1} />;
}
