import type { NextRequest } from "next/server";

/* One-click unsubscribe (RFC 8058), owner decision 19 Dec 2026. A campaign email's List-Unsubscribe-Post header
   ("List-Unsubscribe=One-Click") tells a mail app (Gmail, Yahoo, Apple Mail, Outlook) that its own "Unsubscribe" button
   may POST that very text to the List-Unsubscribe address, from the mail service's own servers: no Origin header, no
   cookies, no page. The signed link in the address is the only proof, as it is for the page.
   Used by app/api/public/unsubscribe (a store's campaigns) and app/api/public/dukkan-unsubscribe (Bastah's to merchants). */

/* the body is one short field; anything longer is not a one-click request */
const MAX_BODY = 2_000;

/** Whether this POST is a mail app's one-click unsubscribe: a form body (urlencoded or multipart, both allowed by the
    RFC) holding List-Unsubscribe=One-Click. A JSON body (the pages' own requests) is never one. */
export async function isOneClick(req: NextRequest): Promise<boolean> {
  const type = (req.headers.get("content-type") ?? "").toLowerCase();
  if (type.includes("application/json")) return false;
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY) return false;
  const text = await readText(req);
  if (text === null) return false;
  if (type.includes("multipart/form-data")) return /name="?List-Unsubscribe"?\r?\n(?:[^\r\n]+\r?\n)*\r?\nOne-Click\r?\n/i.test(text);
  return new URLSearchParams(text.trim()).get("List-Unsubscribe") === "One-Click";
}

/* the body as text, piece by piece, dropped the moment it passes MAX_BODY (a missing or false Content-Length can't get
   past it); null when too big or unreadable */
async function readText(req: NextRequest): Promise<string | null> {
  const reader = req.body?.getReader();
  if (!reader) return "";
  const parts: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BODY) {
        await reader.cancel().catch(() => {});
        return null;
      }
      parts.push(value);
    }
  } catch {
    return null;
  }
  return Buffer.concat(parts).toString("utf8");
}
