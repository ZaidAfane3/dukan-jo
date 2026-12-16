import { ShopSkeleton, SkelPage } from "@/components/diwan/skeletons";

/* Shown while this route loads: the store's page in its own shape (components/diwan/skeletons.tsx), the same skeleton
   the page shows while its data loads, so nothing jumps when it arrives. */
export default function Loading() {
  return (
    <SkelPage head={false}>
      <ShopSkeleton />
    </SkelPage>
  );
}
