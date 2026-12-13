import { DashSkeleton } from "@/components/DashSkeleton";

/* Shown while this page opens: same frame, content shaped like the page (the head, the tabs, two cards and Save). */
export default function Loading() {
  return <DashSkeleton variant="settings" tabs={1} />;
}
