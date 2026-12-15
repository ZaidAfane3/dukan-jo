import { DashSkeleton } from "@/components/DashSkeleton";

/* Shown while Customize notifications opens: the settings head and tabs, then the table of events and their switches
   (without this file the account form's shape showed instead) */
export default function Loading() {
  return <DashSkeleton variant="notifications" tabs={1} />;
}
