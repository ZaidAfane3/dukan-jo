import { merchantCall, type Said } from "./merchantApi";

/* The merchant's tickets on the server (app/api/tickets). Used by Support and the designer's "Bug or idea?" button when a
   merchant is signed in (notifications.ts serverMode); in the tour or signed out they keep tickets in this browser. */

export type MerchantStatus = "open" | "reply" | "solved" | "closed";

export type ServerTicket = {
  number: number;
  kind: "support" | "bug" | "idea";
  category: number;
  subject: string;
  status: MerchantStatus;
  created: number;
  updated: number;
  preview: string;
  pictures: string[];
  unread: boolean;
};

export type ThreadMessage = { id: string; from: "me" | "dukkan" | "system"; body: string; at: number; pictures: string[] };
export type Thread = Omit<ServerTicket, "preview" | "pictures" | "unread"> & { where: string; messages: ThreadMessage[] };

/** "ok", or why it failed: "bad" (refused: field says which), "too-many", "signed-out", "pictures-full" (the account sent
    as many ticket pictures as it may in 30 days, server/tickets.ts pictureRoom), "error" (offline or server down) */
export type Sent<T> = { ok: true; data: T } | { ok: false; why: "bad" | "too-many" | "signed-out" | "none" | "pictures-full" | "error"; field?: string; /* the answer itself, for whyRefused.ts */ said: Said };

async function call<T>(path: string, method: "GET" | "POST" | "PATCH" = "GET", body?: unknown, opts: { leaving?: boolean } = {}): Promise<Sent<T>> {
  /* no answer in time counts as "error" (a message with pictures gets longer to go up) */
  const r = await merchantCall(path, method, body, { ...opts, wait: body ? 60_000 : 15_000 });
  if (r?.status === 200) return { ok: true, data: r.data as T };
  const why =
    r?.status === 401 ? "signed-out" : r?.status === 429 ? "too-many" : r?.status === 404 ? "none" : r?.status === 400 ? "bad" : r?.status === 409 && r.data.result === "pictures-full" ? "pictures-full" : "error";
  return { ok: false, why, field: r?.data.field, said: r };
}

export const fetchTickets = () => call<{ tickets: ServerTicket[] }>("/api/tickets");
/* `seen`: opening it marked a reply of Bastah as read just now (the bell asks for its list again) */
export const fetchThread = (n: number) => call<{ ticket: Thread; seen?: boolean }>(`/api/tickets/${n}`);
/* opts.leaving: the page is being closed, so the ticket is sent to outlive it when it is small enough (with pictures it
   rarely is: the caller keeps a draft for that) */
export const createTicket = (t: { subject: string; category: number; message: string; pictures: string[]; kind?: "support" | "bug" | "idea"; where?: string }, opts: { leaving?: boolean } = {}) =>
  call<{ number: number }>("/api/tickets", "POST", t, opts);
/* opts.leaving: as for createTicket; a reply sent as the tab closes (its Undo time cut short) must still reach Bastah */
export const replyTicket = (n: number, message: string, pictures: string[], opts: { leaving?: boolean } = {}) =>
  call<{ status: MerchantStatus }>(`/api/tickets/${n}/reply`, "POST", { message, pictures }, opts);
export const setTicketOpen = (n: number, open: boolean) => call<{ status: MerchantStatus }>(`/api/tickets/${n}`, "PATCH", { action: open ? "reopen" : "close" });
export const pictureUrl = (n: number, id: string) => `/api/tickets/${n}/pictures/${id}`;

/** Only pictures the server takes (JPEG, PNG, WebP): an animated GIF is kept as a GIF by the picture reader, so it is left out */
export const sendable = (urls: string[]) => urls.filter((u) => /^data:image\/(jpeg|png|webp);base64,/.test(u));
