import { ANY_PHONE_MAX, anyPhone } from "@/components/phone";
import { cleanLine, cleanLines } from "@/components/safe";
import { maskEmail } from "@/components/safeEmail";
import { visitorEmail } from "@/components/safeOrder";
import { db } from "./db";
import { notify } from "./notify";
import { publicStore } from "./publicStore";
import { findShop, isOpen } from "./storeOrders";

/* «نموذج تواصل» / "Contact form": a visitor's message from a store's contact block (POST /api/public/store/<link>/contact,
   components/storefront/sections.tsx Contact). It goes to the store's merchant only: a notice in his bell (kind
   contactMessage, its free text sealed like every notice's: server/notify.ts) and, from there, an email to the owner with
   the visitor's details (his email masked). The merchant replies from the bell, and Bastah sends the reply
   (server/customerMail.ts), so the visitor's full address stays hidden (owner, 19 Dec 2026). Nothing else is kept: there is no inbox of messages yet (a decision for the owner).

   Only a store whose page shows a contact form takes messages: one with no shown «نموذج تواصل» block (home page, other
   pages' blocks or his own pages, as visitors see them: server/publicStore.ts) answers "none", so a script can't send
   mail through a store that never asked for it.

   Spam: a hidden field people never fill ("website") and a form sent less than 3 seconds after it showed are answered
   "ok" and dropped, so a script learns nothing; the route limits how many come from one visitor and to one store. */

export const CONTACT_LIMITS = { name: 80, email: 120, phone: ANY_PHONE_MAX, message: 1500 } as const;
/* faster than this from showing the form to sending it is a script (ms) */
const HUMAN_MS = 3000;

export type ContactResult =
  | { status: 200; body: { result: "ok" }; kept: boolean }
  | { status: 400; body: { result: "invalid"; fields: string[] }; kept: false }
  | { status: 404; body: { result: "none" }; kept: false }
  | { status: 409; body: { result: "closed" }; kept: false };

/* read, checked and kept by the one rule the store's form uses (components/phone.ts anyPhone): Arabic digits «٠٧٩…» as
   Latin ones and invisible direction marks dropped, as at checkout; "!": not a phone number */
const phoneOf = (v: unknown): string => {
  if (typeof v !== "string") return "";
  const t = anyPhone(v.slice(0, CONTACT_LIMITS.phone * 4));
  return t === null ? "!" : t;
};

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);
const showsContact = (list: unknown) => Array.isArray(list) && list.some((x) => isObj(x) && x.type === "contact" && x.visible !== false);

/** The store's page, as visitors see it, shows a contact form: on the home page, under another page's blocks, or on one
    of his published pages */
async function hasContactForm(slug: string): Promise<boolean> {
  const store = await publicStore(slug);
  if (store?.status !== "open") return false;
  const cfg = isObj(store.design) ? store.design : isObj(store.template) ? store.template : null;
  if (cfg && showsContact(cfg.sections)) return true;
  if (cfg && isObj(cfg.pageBlocks) && Object.values(cfg.pageBlocks).some(showsContact)) return true;
  return (store.pages ?? []).some((pg) => isObj(pg) && showsContact(pg.sections));
}

/** `o.email` false: the message goes to his bell only, with no email (all stores together sent their share of contact
    emails for now: the route) */
export async function contactMessage(slug: unknown, body: Record<string, unknown>, o: { email?: boolean } = {}): Promise<ContactResult> {
  const name = cleanLine(body.name, CONTACT_LIMITS.name);
  const emailIn = typeof body.email === "string" ? body.email.trim() : "";
  const email = emailIn ? visitorEmail(emailIn.slice(0, CONTACT_LIMITS.email)) : "";
  const phone = phoneOf(body.phone);
  const message = cleanLines(body.message, CONTACT_LIMITS.message);
  const bad: string[] = [];
  if (!name) bad.push("name");
  /* the email is always needed (the store replies by email; owner, 17 Dec 2026): "way" when none was written */
  if (!emailIn) bad.push("way");
  else if (!email) bad.push("email");
  if (phone === "!") bad.push("phone");
  if (!message) bad.push("message");
  if (bad.length) return { status: 400, body: { result: "invalid", fields: bad }, kept: false };
  const shop = await findShop(await db(), slug);
  if (!shop) return { status: 404, body: { result: "none" }, kept: false };
  if (!isOpen(shop)) return { status: 409, body: { result: "closed" }, kept: false };
  if (!(await hasContactForm(shop.slug))) return { status: 404, body: { result: "none" }, kept: false };
  /* a script: answered as sent, nothing kept */
  const took = Number(body.took);
  if ((typeof body.website === "string" && body.website.trim()) || !Number.isFinite(took) || took < HUMAN_MS) return { status: 200, body: { result: "ok" }, kept: false };
  /* the notice's sealed free-text keys (server/crypto.ts PRIVATE_PARAMS: name, subject, note) carry the visitor's name, how
     to reach him and his message, so nothing private is stored plain. His email is masked in the bell and in the email
     (the merchant never sees a customer's full email: owner, 18 Dec 2026). */
  const contact = [maskEmail(email), phone].filter(Boolean).join(" · ");
  /* his full address is kept sealed too (`email`), only so Bastah can send the merchant's reply from the bell
     (server/customerMail.ts; owner, 19 Dec 2026): it never reaches the merchant, and the email telling him about the
     message has no "Reply" to it. `lang`: the language the visitor wrote in, for the reply's own words. */
  const lang = body.lang === "en" ? "en" : "ar";
  await notify(shop.account_id, "contactMessage", { name, subject: contact, note: message, email, lang }, undefined, { email: o.email !== false });
  return { status: 200, body: { result: "ok" }, kept: true };
}

/** A bell notice's params as the merchant's page gets them (GET /api/notifications, and one contact-form message by its
    id: GET /api/notifications/<id>): a contact-form message's email masked ("sa***@gmail.com"), as the merchant never
    gets a customer's full email (owner, 18 Dec 2026). New ones are kept masked; this also covers the ones kept before.
    The visitor's full address (`email`, kept only so Bastah can send the merchant's reply: server/customerMail.ts) and
    his language never leave the server: the page gets `canReply` (a reply can be sent) and `replied` (how many were)
    instead. Any other kind: as kept. */
export function bellParams(kind: unknown, p: Record<string, unknown>): Record<string, unknown> {
  if (kind !== "contactMessage") return p;
  const { email, lang: _lang, ...rest } = p;
  return {
    ...rest,
    ...(typeof rest.subject === "string" ? { subject: rest.subject.split(" · ").map((x) => (x.includes("@") ? maskEmail(x) : x)).join(" · ") } : {}),
    canReply: typeof email === "string" && email.includes("@"),
  };
}
