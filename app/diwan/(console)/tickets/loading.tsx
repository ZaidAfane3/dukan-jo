import { SkelPage } from "@/components/diwan/skeletons";
import { DeskSkeleton } from "@/components/diwan/TicketDesk";

/* Shown while this route loads: the Tickets page's split box in grey (components/diwan/TicketDesk.tsx), the same rows
   its list shows while the data loads, so nothing jumps when it arrives. */
export default function Loading() {
  return (
    <SkelPage tabs filters>
      <DeskSkeleton />
    </SkelPage>
  );
}
