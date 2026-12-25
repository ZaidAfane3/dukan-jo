import { z } from "zod";
import { ORDER_LIMITS } from "@/components/safeOrder";
import { PASSWORD } from "@/components/safe";
import { STAFF_PASSWORD_MAX } from "@/components/diwan/staffRules";
import { REPORT_REASONS } from "@/components/storeReports";

/* The shape of every sign-in, sign-up and public store form, checked on the server with zod at the route's door, before
   anything else reads the body (security round, 17 Dec 2026). Each field must be of the right type and no longer than a
   real form can send; a request that fails gets the route's own "invalid" answer, the one the page already knows.

   These are the outer check only. The rules each route had before (server/auth.ts, components/safe.ts cleaners, the
   exact limits, trimming, invisible and direction characters taken out, the store's own checks) all still run after it,
   unchanged, so a form the page sends today is answered exactly as before. Unknown extra fields are let through (the
   routes never read them), so an older open page is not refused for a field it still sends. */

/* a word the page sends to say its language ("ar" / "en"); anything else is read as the default by the routes */
const lang = z.string().max(10).nullish();
/* a short code typed by a person (6 digits, or a recovery code), before spaces and Arabic digits are taken out */
const code = z.string().max(64);
/* an email or a mobile as typed, before it is checked (an email is at most 254 characters) */
const contact = z.string().max(320);
/* a phone as typed (spaces, +962, Arabic digits) */
const phone = z.string().max(40);
/* a yes/no the page sends as true; the routes only act on true */
const flag = z.boolean().optional();
/* text a visitor typed: the route's own cleaner cuts it to its limit (server/storeContact.ts CONTACT_LIMITS), so this
   only refuses what no form could send */
const typed = (max: number) => z.string().max(max);
/* a value of a customer's details at checkout: words, or a number or yes/no for the choices */
const detail = z.union([z.string().max(4_000), z.number(), z.boolean(), z.null()]);
/* an id as the page sends it: a number or a short text */
const someId = z.union([z.string().max(100), z.number()]);

export const FORMS = {
  /* merchant sign-in: app/api/auth/login */
  login: z.looseObject({ id: contact, password: z.string().max(PASSWORD.max), lang }),
  /* merchant sign-up: app/api/auth/signup (a name longer than the limit is refused there, never cut) */
  signup: z.looseObject({ email: contact, name: z.string().max(2_000), phone, password: z.string().max(PASSWORD.max), lang }),
  /* the sign-up's emailed code, a new code, or giving up: app/api/auth/signup/code */
  signupCode: z.looseObject({ code: code.optional(), resend: flag, cancel: flag, lang }),
  /* forgotten password: app/api/auth/reset/request, verify and set */
  resetRequest: z.looseObject({ contact, lang }),
  resetVerify: z.looseObject({ contact, code }),
  resetSet: z.looseObject({ token: z.string().min(20).max(100), password: z.string().max(PASSWORD.max) }),
  /* the 2-step code at sign-in, or a new one: app/api/auth/totp */
  twoStep: z.looseObject({ code: code.optional(), resend: flag, by: z.enum(["email"]).optional(), lang }),
  /* Diwan staff sign-in and its emailed code: app/api/diwan/auth/login and code */
  staffLogin: z.looseObject({ email: contact, password: z.string().min(1).max(128) }),
  staffCode: z.looseObject({ code: code.optional(), resend: flag, newPassword: z.string().max(STAFF_PASSWORD_MAX * 4).optional() }),
  /* a shopper's sign-in by WhatsApp code: app/api/shopper/code and verify */
  shopperCode: z.looseObject({ phone, lang }),
  shopperVerify: z.looseObject({ phone, code }),
  /* a store's public forms: app/api/public/store/<link>/... */
  storeContact: z.looseObject({
    name: typed(2_000).optional(),
    email: typed(2_000).optional(),
    phone: typed(200).optional(),
    message: typed(20_000).optional(),
    website: z.string().max(500).optional(),
    took: z.union([z.number(), z.string().max(20)]).optional(),
  }),
  storeNewsletter: z.looseObject({ email: contact.optional(), lang, page: z.number().optional(), product: z.union([z.boolean(), someId]).optional() }),
  storeBackInStock: z.looseObject({ email: contact.optional(), lang, product: someId.optional(), size: z.string().max(200).nullish(), colour: z.string().max(200).nullish() }),
  storeCoupon: z.looseObject({ code: z.string().max(200).optional() }),
  storeCart: z.looseObject({
    restore: z.string().max(200).optional(),
    key: z.string().max(200).optional(),
    link: z.string().max(200).nullish(),
    lines: z.array(z.unknown()).max(500).optional(),
    name: z.string().max(2_000).optional(),
    email: z.string().max(2_000).optional(),
    phone: z.string().max(200).optional(),
    city: z.string().max(400).optional(),
    lang,
  }),
  storeOrder: z.looseObject({
    lookup: z.string().max(200).optional(),
    lines: z.array(z.unknown()).max(ORDER_LIMITS.lines).optional(),
    customer: z.record(z.string().max(100), detail).optional(),
    coupon: z.string().max(200).optional(),
    expect: z.number().optional(),
    feeOpen: z.boolean().optional(),
    attempt: z.string().max(200).optional(),
    previous: z.array(z.string().max(200)).max(50).optional(),
    cart: z.string().max(200).optional(),
    cartLink: z.string().max(200).optional(),
    quick: z.boolean().optional(),
    lang,
  }),
  /* the return page of an order (app/api/public/store/<link>/return/...) */
  returnCode: z.looseObject({ number: z.union([z.number(), z.string().max(20)]), lang }),
  returnVerify: z.looseObject({ number: z.union([z.number(), z.string().max(20)]), code }),
  /* the page a return's emailed link opens (app/api/public/return) */
  returnLink: z.looseObject({ token: z.string().max(100) }),
  returnOpen: z.looseObject({ token: z.string().max(100).optional(), number: z.number().optional() }),
  returnAsk: z.looseObject({
    token: z.string().max(100).optional(),
    number: z.number().optional(),
    lines: z.array(z.looseObject({ i: z.number(), q: z.number() })).min(1).max(500),
    reason: z.string().max(20),
    note: typed(4_000).optional(),
    photos: z.array(z.string().max(3_600_000)).max(3).optional(),
  }),
  /* "Report this store" (app/api/store-reports) */
  storeReport: z.looseObject({ slug: z.string().max(100), reason: z.enum(REPORT_REASONS), body: z.string().max(20_000), contact: z.string().max(2_000).nullish() }),
} as const;

export type FormName = keyof typeof FORMS;

/** The body read as the form `name`, or null when a field is missing, of the wrong type or longer than any real form
    sends. The body itself is handed on unchanged when it passes (each route goes on with its own cleaners). */
export function formOk(name: FormName, body: unknown): boolean {
  return FORMS[name].safeParse(body).success;
}

/** The fields (top-level names) that failed, for the routes whose "invalid" answer names them ({ result, fields }) */
export function formProblems(name: FormName, body: unknown): string[] | null {
  const r = FORMS[name].safeParse(body);
  if (r.success) return null;
  const fields = new Set<string>();
  for (const i of r.error.issues) fields.add(i.path.length ? String(i.path[0]) : "body");
  return [...fields];
}
