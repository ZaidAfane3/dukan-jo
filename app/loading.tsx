import { RouteSkeleton } from "@/components/Skeleton";

/* Shown by Next.js while a route without a loading screen of its own is loading (and, for a moment, before a page's own
   one): picked by the address in components/Skeleton.tsx RouteSkeleton. */
export default function Loading() {
  return <RouteSkeleton />;
}
