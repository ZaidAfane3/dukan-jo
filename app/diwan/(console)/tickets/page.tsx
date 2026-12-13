"use client";

import { TicketDesk } from "@/components/diwan/TicketDesk";

/* Support tickets from merchants: the list beside the chosen ticket's conversation (components/diwan/TicketDesk.tsx,
   the redesign mock-up's V.tickets). Bug reports and ideas have their own board (/diwan/feedback). */
export default function TicketsPage() {
  return <TicketDesk />;
}
