/* Writing to a store's customer through Bastah (owner, 19 Dec 2026), so the merchant never needs the customer's full
   email (he sees it masked: components/safeEmail.ts):
   - «راسل العميل» / "Message customer" on an order: a subject and a message (POST /api/orders/<id>/email);
   - «رد» / "Reply" on a message from his store's contact form, in the bell: a message (POST /api/notifications/<id>/reply).
   Bastah's server sends it from its own address under the store's name (server/customerMail.ts). These are the limits
   the page and the server share. */

export const CUSTOMER_MAIL_LIMITS = { subject: 120, message: 2000 } as const;

/* how many replies one contact-form message can get: enough to answer a follow-up mistake, never a stream of mail to
   an address a stranger typed into the form */
export const CONTACT_REPLIES_MAX = 3;
