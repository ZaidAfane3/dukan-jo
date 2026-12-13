"use client";

import { useParams } from "next/navigation";
import { TicketDesk } from "@/components/diwan/TicketDesk";

/* One support ticket: the Tickets page's split box with this ticket chosen (components/diwan/TicketDesk.tsx), so old
   links, the search and a store's page land on the same view as the list. A bug report or an idea opened here moves to
   /diwan/feedback/<number> (TicketChat). */
export default function TicketPage() {
  const number = String(useParams()?.number ?? "");
  return <TicketDesk fixed={number} />;
}
