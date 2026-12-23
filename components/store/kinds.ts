import { MAINTENANCE_KEY, maintenanceText } from "../maintenance";
import { INVOICE_KEY, type InvoiceSettings } from "../ordersContent";
import { cleanInvoice, money } from "../records";
import { cleanQrPrefs, STORE_QR_KEY, type StoreQrPrefs } from "../storeQr";

/* THE KINDS A STORE SAVES, the ones that go one change at a time (POST /api/store/change/<kind>/<id>): what each looks
   like, how it is read from the saved text and written back, and which of its fields a page may set. The server, the
   tour and the pages all go by this list. A kind here is never in the browser's own copy of the store nor in a whole
   save (server/store/save.ts refuses its key): it has one way in. */

export type Kinds = {
  /** his monthly sales goal in JOD (0: none) */
  goal: { amount: number };
  /** the look of the Store link page's QR code */
  qr: StoreQrPrefs;
  invoice: InvoiceSettings;
  /** the store closed to customers. `ready`: closed since the setup ended and never opened yet (maintenance.ts), which
      only the server sets */
  pause: { on: boolean; ready: boolean };
};
export type Kind = keyof Kinds;
export type Fields<K extends Kind = Kind> = Partial<Kinds[K]>;

export type KindRule<T> = {
  /** its name among the saved values */
  key: string;
  /** the saved value, each part checked (null, or broken: its defaults) */
  read: (saved: unknown) => T;
  write: (value: T) => string;
  /** the fields a page may set; the rest are the server's */
  fields: readonly (keyof T & string)[];
};

const INVOICE_FIELDS = Object.keys(cleanInvoice(null)) as (keyof InvoiceSettings & string)[];

export const KINDS: { readonly [K in Kind]: KindRule<Kinds[K]> } = {
  goal: { key: "seen-goal", read: (v) => ({ amount: money(v && typeof v === "object" ? (v as { amount?: unknown }).amount : v) ?? 0 }), write: (v) => String(v.amount), fields: ["amount"] },
  qr: { key: STORE_QR_KEY, read: cleanQrPrefs, write: (v) => JSON.stringify(v), fields: ["logo", "color"] },
  invoice: { key: INVOICE_KEY, read: cleanInvoice, write: (v) => JSON.stringify(v), fields: INVOICE_FIELDS },
  pause: {
    key: MAINTENANCE_KEY,
    read: (v) => {
      const m = v && typeof v === "object" ? (v as { on?: unknown; ready?: unknown }) : {};
      return { on: m.on === true, ready: m.on === true && m.ready === true };
    },
    write: (v) => maintenanceText({ on: v.on, ready: v.ready, message: { en: "", ar: "" } }),
    fields: ["on"],
  },
};

export const KIND_NAMES = Object.keys(KINDS) as Kind[];
export const isKind = (k: unknown): k is Kind => typeof k === "string" && Object.hasOwn(KINDS, k);
/** The saved values that only go through here */
export const KIND_KEYS: readonly string[] = KIND_NAMES.map((k) => KINDS[k].key);

/** A kind's value from the text it is saved as (null: nothing saved) */
export function readKind<K extends Kind>(kind: K, text: string | null): Kinds[K] {
  let v: unknown = null;
  try {
    v = text === null ? null : JSON.parse(text);
  } catch {
    /* broken: its defaults */
  }
  return KINDS[kind].read(v);
}

/** The id of a kind there is one of in each store (all of them, so far) */
export const ONE = "main";
