import { DashSkeleton } from "@/components/DashSkeleton";

/* Shown while one of Bastah's pages opens: the way back and the article (without this file the list's shape showed). */
export default function Loading() {
  return <DashSkeleton variant="fromBastahPage" />;
}
