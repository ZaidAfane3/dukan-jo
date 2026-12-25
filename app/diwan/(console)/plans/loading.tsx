import { PlansSkeleton, SkelBar, SkelBtn, SkelPage } from "@/components/diwan/skeletons";

/* Shown while this route loads: the page in its own shape (components/diwan/skeletons.tsx), the same skeleton its list
   shows while the data loads, so nothing jumps when it arrives. */
export default function Loading() {
  return (
    <SkelPage actions={<SkelBtn w="w-[180px]" />} bar={<SkelBar tabs={[41, 82, 110, 104, 56, 66, 44, 126]} chips search="w-56" />}>
      <PlansSkeleton />
    </SkelPage>
  );
}
