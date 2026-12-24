/* The marketplace's steps, one copy for Diwan's page and the server (app/api/diwan/marketplace) */

export type DevStatus = "waiting" | "approved" | "blocked";
export type ItemStatus = "sent" | "checking" | "approved" | "rejected" | "live" | "removed";

/* Where an item can go from each step: sent → checking → approved or rejected → live → removed (and back when it makes sense) */
export const NEXT: Record<ItemStatus, ItemStatus[]> = {
  sent: ["checking", "rejected"],
  checking: ["approved", "rejected"],
  approved: ["live", "rejected"],
  rejected: ["checking"],
  live: ["removed"],
  removed: ["live"],
};
