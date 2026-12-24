"use client";

import { content, type Lang } from "./content";
import { jordanDayKey, dateText } from "./jordanTime";
import { imageRules, uploadProblemFor } from "./safe";
import { pickPicture } from "./designer/image";
import { sendable, type MerchantStatus, type Sent } from "./ticketsApi";
import { whyRefused } from "./whyRefused";

/* What the support page (Support.tsx) and an open ticket (SupportThread.tsx) share */

export const field =
  "w-full rounded-xl border border-control bg-white px-[14px] text-sm text-dk-ink outline-none transition placeholder:text-dk-muted focus:border-primary focus:ring-[3px] focus:ring-[rgb(var(--primary)/0.18)]";
/* bug or idea, and «رد جديد»: small round badges beside the subject */
export const kindBadge = (kind: "bug" | "idea" | "new") =>
  `rounded-full px-2 font-display text-[10.5px] font-bold leading-[1.7] ${kind === "bug" ? "bg-dk-bad-tint text-dk-bad" : kind === "idea" ? "bg-dk-info-tint text-dk-info" : "bg-[rgb(var(--brand))] text-onink"}`;
/* the status as a solid tag with 7px corners and no dot (owner's «Option D», 10 Dec) */
export const statusTag: Record<MerchantStatus, string> = {
  open: "dk-tag bg-[#F6B27A] text-[#4A2206]",
  reply: "dk-tag bg-[#F0CE5E] text-[#3F3000]",
  solved: "dk-tag bg-success-fill text-dk-ink",
  closed: "dk-tag bg-silver text-dk-ink-2",
};

/** «اليوم · 5:53 م» / "Today · 5:53 PM" for today, «11 ديسمبر · 6:33 م» for other days (
    owner 10 Dec) */
export function ticketWhen(ts: number, lang: Lang) {
  const time = dateText(ts, lang, "time");
  const day = jordanDayKey(ts) === jordanDayKey(Date.now()) ? content[lang].support.today : dateText(ts, lang, "dayMonthShort");
  return `${day} · ${time}`;
}

export const xIcon = <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg>;
/* why a ticket or a reply was not sent (`failed`: the words when there is no better one: a close or reopen says "saved") */
export const failText = (lang: Lang, r: Sent<unknown>, failed = content[lang].support.server.sendFailed) => {
  const sv = content[lang].support.server;
  if (r.ok) return "";
  return r.why === "too-many" ? sv.tooMany : r.why === "pictures-full" ? sv.picturesRoom : r.field === "pictures" ? sv.picturesBad : (r.said && whyRefused(lang, r.said)) || failed;
};

/* A ticket's pictures from the files picked: each checked from its bytes, shrunk and drawn again (designer/image.ts).
   Signed in, only what the server takes (safe.ts imageRules.ticket: PNG, JPG or WebP, a moving one only as big as the
   server takes, else its first frame), so nothing
   is dropped later without a word. Gives the pictures and, when some were refused, why (the first reason, with the real
   kinds and limits). */
export async function readTicketPictures(files: File[], server: boolean, lang: Lang): Promise<{ urls: string[]; problem: string }> {
  const rule = server ? imageRules.ticket : imageRules.photo;
  const picked = await Promise.all(files.map((f) => pickPicture(f, rule, 1200, "image/jpeg", 0.78)));
  const urls: string[] = [];
  let problem = "";
  for (const p of picked) {
    if ("url" in p && (!server || sendable([p.url]).length)) urls.push(p.url);
    else if (!problem) problem = uploadProblemFor("problem" in p ? p.problem : "type", rule, lang);
  }
  return { urls, problem };
}
