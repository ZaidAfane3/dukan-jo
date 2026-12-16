import { ShipRouteSkeleton, SkelPage } from "@/components/diwan/skeletons";

/* Shown while this route loads: the page in its own shape (components/diwan/skeletons.tsx), the same skeleton its list
   shows while the data loads, so nothing jumps when it arrives. */
export default function Loading() {
  /* the page opens on its Orders tab (Settings only with ?tab=settings) */
  return (
    <SkelPage accent={false}>
      <ShipRouteSkeleton />
    </SkelPage>
  );
}
