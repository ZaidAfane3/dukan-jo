import { DashSkeleton } from "@/components/DashSkeleton";

/* Shown while this page opens: same frame, content shaped like the page (a head above one card of rows). */
export default function Loading() {
  return <DashSkeleton variant="list" tabs={1} />;
}
