import { HomeSkeleton, PeriodSkeleton, SkelPage } from "@/components/diwan/skeletons";

/* Shown while Diwan's home loads: its heading (the date, the greeting, its line, the period switch at the end), then the
   figures and the lists in their own places (components/diwan/skeletons.tsx). */
export default function Loading() {
  return (
    <SkelPage actions={<PeriodSkeleton />}>
      <HomeSkeleton />
    </SkelPage>
  );
}
