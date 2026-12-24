/* A Jordan mobile number is 9 digits starting with 7 (7X XXX XXXX). People may type
   it with a leading 0, or with the country code +962 or 00962, and with spaces. */
import { latin } from "./digits";

/* the invisible characters a copied or pasted number often carries: zero-width spaces and joiners, direction marks and
   isolates (a phone copied from an Arabic page or chat comes wrapped in them), the byte-order mark */
const INVISIBLE = /[\u200b-\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff]/g;

/** A number as typed or pasted, read the one way everywhere (checkout, sign-up, a store's contact form, the server):
    Arabic and Persian digits as Latin ones, invisible marks removed, trimmed. */
const cleanPhone = (value: string) => latin(value).replace(INVISIBLE, "").trim();

/** A number without its spaces, dashes, brackets, country code (+962, 00962 or 962) and leading 0, also the 0 kept after the
    code ("+962 079…", "+962 (0)79…"). Letters stay, so they fail the checks below. */
function localDigits(value: string): string {
  let d = cleanPhone(value).replace(/[\s\-()]/g, "");
  if (d.startsWith("+962")) d = d.slice(4);
  else if (d.startsWith("00962")) d = d.slice(5);
  /* without a sign: only when a whole number follows (no local number is this long) */
  else if (/^9620?(7\d{8}|[2356]\d{7})$/.test(d)) d = d.slice(3);
  if (d.startsWith("0")) d = d.slice(1);
  return d;
}

/** The 9 digits of a Jordan mobile, or "" when the number is not one. */
export function jordanMobile(value: string): string {
  const d = localDigits(value);
  return /^7\d{8}$/.test(d) ? d : "";
}

export const isJordanMobile = (value: string) => jordanMobile(value) !== "";

/** The digits of a Jordan number after 962, or "" when it is not one: a mobile (as above) or a landline, its area code
    (2, 3, 5 or 6) and 7 digits, like 06 123 4567. A store's customer service and WhatsApp numbers may be either. */
export function jordanNumber(value: string): string {
  const d = localDigits(value);
  return /^7\d{8}$/.test(d) || /^[2356]\d{7}$/.test(d) ? d : "";
}

export const isJordanNumber = (value: string) => jordanNumber(value) !== "";

/** A saved phone as a +962 field shows it: the digits of a Jordan mobile or landline, otherwise what was typed (cleaned). */
export const shownMobile = (value: string) => jordanNumber(value) || typedPhone(value);

/** What tells one courier's phone from another's: the 9 digits of a Jordan mobile, otherwise all its digits ("" for none) */
export const courierPhoneKey = (phone: string | null | undefined): string => (phone ? jordanMobile(phone) || phone.replace(/\D/g, "") : "");

/** A Jordan mobile in the one form it is saved in (+9627XXXXXXXX), or "" when it is not one. */
export const savedMobile = (value: string) => {
  const d = jordanMobile(value);
  return d ? `+962${d}` : "";
};

/** The most characters a phone from anywhere (a store's contact form) may have, spaces and signs included. */
export const ANY_PHONE_MAX = 24;

/** A phone from anywhere, not only Jordan (a store's contact form: the visitor may live abroad), cleaned as cleanPhone:
    "" when nothing was written, null when it is not a number (digits, spaces, dashes, brackets and one + at the start;
    7 to 15 digits). The form in the store and the server check it with this same rule and keep what it returns. */
export function anyPhone(value: string): string | null {
  const t = cleanPhone(value).replace(/\s+/g, " ");
  if (!t) return "";
  const n = t.match(/\d/g)?.length ?? 0;
  return t.length <= ANY_PHONE_MAX && /^\+?[\d\s\-()]+$/.test(t) && n >= 7 && n <= 15 ? t : null;
}

/** What a free phone field (with or without +962) keeps while he types: Latin digits, spaces and one leading plus. */
export const typedAnyPhone = (value: string) => latin(value).replace(/[^\d+ ]/g, "").replace(/(?!^)\+/g, "").slice(0, 20);

/** What a +962 phone field keeps while he types: Latin digits and spaces, no leading 0, at most 20 characters
    (a whole "962 0 79 123 4567" with room for its spaces). A pasted "+962 7…" or "00962 7…" keeps its 962, which
    jordanMobile then removes. */
export const typedPhone = (value: string) => latin(value).replace(/[^\d\s]/g, "").replace(/^[\s0]+/, "").slice(0, 20);

/** The message shown when the number is not a Jordan mobile. */
export const phoneError = {
  en: "Enter a valid Jordan mobile number, e.g. 0791234567",
  ar: "أدخل رقم موبايل أردني صحيح، مثل 0791234567",
};

/** The message shown when a number is not a Jordan mobile or landline. */
export const numberError = {
  en: "Enter a valid number: a mobile like 079 123 4567 or a landline like 06 123 4567.",
  ar: "أدخل رقمًا صحيحًا: جوال مثل 079 123 4567 أو أرضي مثل 06 123 4567.",
};

/** The message shown when letters or symbols were typed in a number field (they are not kept). */
export const digitsOnlyError = {
  en: "Numbers only: letters and symbols can't go in a phone number.",
  ar: "أرقام فقط: لا تُكتب الحروف والرموز في رقم الهاتف.",
};
