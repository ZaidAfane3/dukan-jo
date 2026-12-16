import { AnnouncementsSkeleton, DailyLineSkeleton, SkelBar, SkelBtn, SkelPage } from "@/components/diwan/skeletons";

/* Shown while this route loads: the page in its own shape (components/diwan/skeletons.tsx), the same skeleton its list
   shows while the data loads, so nothing jumps when it arrives. */
export default function Loading() {
  return (
    <SkelPage
      actions={<SkelBtn w="w-[129px]" />}
      bar={
        <>
          <DailyLineSkeleton />
          <SkelBar tabs={[139, 53, 134]} filters={false} className="mb-4" />
        </>
      }
    >
      <AnnouncementsSkeleton />
    </SkelPage>
  );
}
