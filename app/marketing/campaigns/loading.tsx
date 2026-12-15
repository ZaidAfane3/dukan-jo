import { DashSkeleton } from "@/components/DashSkeleton";

/* Shown while the campaigns open: the dashboard frame, the page head with its button and the grid of campaign cards. */
export default function Loading() {
  return <DashSkeleton variant="campaigns" />;
}
