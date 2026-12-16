import { ChatSkeleton, SkelPage } from "@/components/diwan/skeletons";

/* Shown while this route loads: the bug report's or idea's page in its own shape (the way back, its number and title,
   the conversation's box beside the side cards), the same skeleton TicketChat shows while its data loads. */
export default function Loading() {
  return (
    <SkelPage head={false}>
      <ChatSkeleton />
    </SkelPage>
  );
}
