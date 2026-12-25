import { ANY_PHONE_MAX } from "./phone";

/* The longest each text may be, for the fields more than one page or route takes: the form's maxLength and the server's
   cleaning read the same number here (sharedRules.test.ts refuses a number typed into a form). A field that belongs to
   one feature keeps its limit beside that feature's rules: ACCOUNT_LIMITS (safeAccount.ts), ORDER_LIMITS (safeOrder.ts),
   PRODUCT_MAX, COUPON_MAX, INVOICE_MAX (records.ts), PASSWORD (safe.ts), LISTING_LIMITS (themeListing.ts) and the like. No server import. */

/** An email address (the mail standard's own longest) */
export const EMAIL_MAX = 254;
/** What a search box takes */
export const SEARCH_BOX_MAX = 100;
/** A customer's first or last name in his store account */
export const SHOPPER_NAME_MAX = 40;
/** The store page's contact form */
export const CONTACT_LIMITS = { name: 80, email: 120, phone: ANY_PHONE_MAX, message: 1500 } as const;

/** What staff type in Diwan */
export const STAFF_TEXT = {
  /* why something was done: at least `reasonMin` */
  reason: 500, reasonMin: 5,
  /* a payment's reference and note, and a plan change's note */
  reference: 100, payNote: 300,
  /* why Bastah Ship could not deliver an order */
  shipNote: 300,
  shopNote: 1000,
  popupLink: 300,
  documentNote: 500,
  complaintNotes: 2000,
  announceTitle: 120, announceBody: 2000,
  ticketReply: 5000, cannedTitle: 80, cannedBody: 3000,
  itemKey: 40, itemName: 80, itemVersion: 20, itemText: 600,
  developerName: 80, company: 80,
} as const;
