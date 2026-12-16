import { ShopsBarSkeleton, ShopsSkeleton, SkelBtn, SkelPage } from "@/components/diwan/skeletons";

/* Shown while this route loads: the page in its own shape (components/diwan/skeletons.tsx), the same skeleton its list
   shows while the data loads, so nothing jumps when it arrives. */
export default function Loading() {
  return (
    <SkelPage actions={<SkelBtn w="w-[108px]" />} bar={<ShopsBarSkeleton />}>
      <ShopsSkeleton />
    </SkelPage>
  );
}
