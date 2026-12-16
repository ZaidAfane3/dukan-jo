import { SiteSkeleton } from "@/components/site/SiteSkeleton";

/* While the page opens: its own top and first part, as bars (components/site/SiteSkeleton.tsx) */
export default function Loading() {
  return <SiteSkeleton page="/solutions/store-design" lang="en" />;
}
