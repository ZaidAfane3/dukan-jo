/* A request to close an account (tickets.close_request, app/api/account/close) is held to one open at a time per account
   by the unique index tickets_one_close_request (server/schema.ts). A resolved or closed request can open again (the
   merchant replies or presses Reopen, staff reply or move its status): when another request of his is open by then,
   the one opening again becomes an ordinary ticket (close_request false), so the newer request stands and the reply
   or status change is saved, never refused by the index.

   SET clause for an UPDATE of tickets that opens the row again (its new status is not resolved or closed). */
export const YIELD_CLOSE_REQUEST = `close_request = close_request AND NOT EXISTS (
  SELECT 1 FROM tickets o WHERE o.account_id = tickets.account_id AND o.id <> tickets.id AND o.close_request AND o.status NOT IN ('resolved', 'closed'))`;
