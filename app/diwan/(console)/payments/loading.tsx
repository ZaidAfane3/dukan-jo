import { PaymentsSkeleton, SkelBar, SkelBtn, SkelPage } from "@/components/diwan/skeletons";

/* Shown while this route loads: the page in its own shape (components/diwan/skeletons.tsx), the same skeleton its list
   shows while the data loads, so nothing jumps when it arrives. */
export default function Loading() {
  return (
    <SkelPage accent={false} actions={<SkelBtn w="w-[108px]" />} bar={<SkelBar tabs={[45, 128, 150]} chips={false} search="w-56 2xl:w-64" />}>
      <PaymentsSkeleton />
    </SkelPage>
  );
}
