import { ComplaintsSkeleton, SkelBar, SkelBtn, SkelPage } from "@/components/diwan/skeletons";

/* Shown while this route loads: the page in its own shape (components/diwan/skeletons.tsx), the same skeleton its list
   shows while the data loads, so nothing jumps when it arrives. */
export default function Loading() {
  return (
    <SkelPage actions={<SkelBtn w="w-[115px]" />} bar={<SkelBar tabs={[58, 45, 95, 60, 41]} className="mb-4" />}>
      <ComplaintsSkeleton />
    </SkelPage>
  );
}
