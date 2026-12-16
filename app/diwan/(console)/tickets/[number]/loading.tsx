import { DeskSkeleton, SkelPage, TicketsBarSkeleton } from "@/components/diwan/skeletons";

/* Shown while this route loads: the Tickets page's heading, its row of chips and search, and its split box (the list
   beside the conversation) in grey (components/diwan/skeletons.tsx, a small file that is there with Diwan's frame, so
   this shows at once, even the first time Tickets opens), the same rows its list shows while the data loads. */
export default function Loading() {
  return (
    <SkelPage sub={false} bar={<TicketsBarSkeleton />}>
      <DeskSkeleton />
    </SkelPage>
  );
}
