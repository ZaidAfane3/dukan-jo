/* What he has filled in during setup, and the rest of his store's own settings, as the pages read them. It is one of the
   store's kinds (store/setup.ts): the server has it, and a page changes it through store/memory.ts. */

import { pageTab } from "./pageStorage";
import { cleanProfile, cleanSetup, savedPhone } from "./safeAccount";
import type { OwnSpeed, ProductKind, SizeStock } from "./safeOrder";
import { demoActive, signedInAs } from "./demoSandbox";
import { staffStorePage } from "./staffStore";
import { kindNow } from "./store/now";
import { flatSetup, setupKind, withStep } from "./store/setup";

export type SavedSetup = {
  name: string;
  /* the store's description in Arabic, and in English (`descriptionEn`, left out: none). Each language keeps its own, so
     writing one never replaces the other; the store shows the one of the visitor's language, or none (owner, 17 Dec 2026) */
  description: string;
  descriptionEn?: string;
  color: string;
  phone: string;
  /* The store's WhatsApp number from setup (+9627XXXXXXXX), or "" for none. The footer shows it until the design has its own. */
  whatsapp?: string;
  slug: string;
  done: boolean[];
  pickup?: boolean;
  /* The store logo he uploaded in setup: its address on Bastah's server (a guest's: a small data URL) */
  logo?: string;
  /* `quantity`: how many are for sale; left out when the stock is unlimited */
  /* `image`: its cropped picture (a small data URL); `id`: the product it became in the product list */
  /* `description`: the product's description (optional, the same rule as the product editor's) */
  /* `kind`: the product form's kinds (safeOrder PRODUCT_KINDS); `sizes`: clothing and shoes, each size and its stock;
     `shipping`: false when he said it needs no delivery (a digital product or a service never ships) */
  product: { kind: ProductKind; name: string; price: string; quantity?: number; image?: string; description?: string; id?: number; sizes?: SizeStock[]; shipping?: boolean } | null;
  /* `fee`: with his own courier, what a customer pays for delivery per order in JOD (left out or 0: free). Bastah Ship
     has no fee of his: the price Bastah's staff set in Diwan is charged */
  /* `cities`: with his own courier, the cities he delivers to (English names of safeOrder KNOWN_CITIES); left out: all */
  /* free: with his own courier, the ids of his options his free delivery covers (safeOrder savedFreeOwn/freeKeys); left
     out: he has not chosen, Diwan's default holds; [] is his choice of none */
  /* options: with his own courier, his own delivery options beside his fee (safeOrder OwnSpeed/ownSpeeds); left out: none */
  /* courierNote: with Bastah Ship, his standing note for its courier at pickup («ملاحظات لمندوب التوصيل»: which door, call
     before arriving; ACCOUNT_LIMITS.courierNote), shown to Bastah Ship on each of his pickups; with his own
     courier it is only kept, for when he goes back to Bastah Ship; left out: none */
  shipping: { mode: "own" | "seen"; kind: number; name: string; phone: string; city: string; address: string; fee?: number; cities?: string[]; free?: string[]; options?: OwnSpeed[]; courierNote?: string } | null;
  /* The ways to pay he takes (safeOrder savedPays/orderPays). Left out: a store from before he could choose, every way
     Bastah has on. A new store starts with [] (no orders until he turns one on). */
  pays?: ("cliq" | "cash" | "card")[];
};

const KEY = "seen-setup";

/* The name he signed up with, kept for this browser session by the sign-up page. */
export function accountName(): string {
  try {
    const raw = pageTab.getItem("seen-account-profile");
    return raw ? cleanProfile(JSON.parse(raw)).name : "";
  } catch {
    return "";
  }
}

/* The name a store shows while he has not typed one: the designer's own default (designer/panels.tsx). Never his own
   name from signup: that is the account's name, not the store's. */
export const defaultStoreName = (lang: "en" | "ar") => (lang === "ar" ? "متجرك" : "Your store");

/* The phone number he registered with (without +962), kept for this browser session by the sign-up page. */
export function accountPhone(): string {
  if (staffStorePage()) return "";
  try {
    const raw = pageTab.getItem("seen-account-profile");
    const fromProfile = raw ? cleanProfile(JSON.parse(raw)).phone : "";
    return fromProfile || savedPhone(pageTab.getItem("seen-account-phone") ?? "");
  } catch {
    return "";
  }
}

/* a guest's and the tour's: in this browser only */
function readHere(): SavedSetup | null {
  try {
    const raw = localStorage.getItem(KEY);
    /* anything can be written into this browser storage: a wrong or missing field becomes a safe empty one */
    return raw ? cleanSetup(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

/* A step a guest finished outside the setup page is marked done in his own copy, as the server does for a merchant: his
   first design (the design step). Like every setup step, once done it stays done. */
export function stepDoneHere(step: number) {
  if (demoActive() || signedInAs()) return;
  try {
    localStorage.setItem(KEY, setupKind.write(withStep(setupKind.read(readHere()), step)));
  } catch {
    /* no room, or storage blocked */
  }
}

/** The setup as this page knows it. Null: not known yet, or there is none (a page that waits for it: useKind("setup")). */
export function loadSetup(): SavedSetup | null {
  /* Bastah's own design (the starter template, a Diwan theme): never the setup of the merchant signed in here */
  if (staffStorePage()) return null;
  if (demoActive() || !signedInAs()) return readHere();
  const s = kindNow("setup");
  return s && flatSetup(s);
}
