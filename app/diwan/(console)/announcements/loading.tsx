import { AnnounceEditorSkeleton, AnnouncementsSkeleton, SkelBar, SkelPage } from "@/components/diwan/skeletons";

/* Shown while this route loads: the page in its own shape (components/diwan/skeletons.tsx), the same skeleton its list
   shows while the data loads, so nothing jumps when it arrives. */
export default function Loading() {
  /* the page opens on its editor (the fields beside the live preview), the announcements' list under it */
  return (
    <SkelPage bar={<AnnounceEditorSkeleton />}>
      <SkelBar tabs={[120, 60]} filters={false} className="mb-4" />
      <AnnouncementsSkeleton />
    </SkelPage>
  );
}
