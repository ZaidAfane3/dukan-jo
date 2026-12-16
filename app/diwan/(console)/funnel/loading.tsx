import { FunnelSkeleton, SkelPage } from "@/components/diwan/skeletons";
import { Bone } from "@/components/diwan/ui";

/* Shown while this route loads: the page in its own shape (components/diwan/skeletons.tsx), the same skeleton its list
   shows while the data loads, so nothing jumps when it arrives. */
export default function Loading() {
  return (
    <SkelPage actions={<Bone className="h-10 w-[125px] !rounded-xl" />}>
      <FunnelSkeleton />
    </SkelPage>
  );
}
