"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { pageLocal } from "../pageStorage";
import { sendChange } from "../sendChange";
import { jordanMobile } from "../phone";
import { visitorEmail } from "../safeOrder";
import { dropKeys } from "./dropKeys";

/* The public store (app/[slug]) also keeps the visitor's basket on Bastah's server once he has typed a valid email or
   Jordan mobile at checkout, so the store's merchant can remind him of a cart he left (server/storeCarts.ts,
   Marketing > Abandoned carts). The checkout says so under the email field (Cart.tsx cartHint).

   The basket is sent a few seconds after each change, or at once when he leaves or hides the page (its lines, his
   email, mobile, name and the city he picked, and the language he shops in), under a random key this browser keeps for this store; never
   a price: the server prices it from the store's own products. Emptying the basket (or clearing both email and mobile) deletes it there. Placing the order
   sends the key with the order, so the server marks this cart recovered, and the next basket gets a new key. If the
   server says this key's cart was already ended by an order (placed on another device, from a reminder's link), the
   browser takes a new key too and sends the basket again under it, unless it is the very basket that order ended (it
   was bought): that one is sent again only once the basket or the contact changes. */

/* a basket's key in this browser, per store, and whether the server holds an open cart for it now */
const KEYS = "bastah-cart-key:";
const keyStore = (slug: string) => `${KEYS}${slug.trim().toLowerCase()}`;
const KEY = /^[A-Za-z0-9-]{16,64}$/;
/* how long after the last change the basket is sent (typing an email sends once, not at every letter) */
const WAIT_MS = 2500;

function freshKey(): string {
  try {
    if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
    return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
  } catch {
    return `${Date.now().toString(16)}-${Math.random().toString(16).slice(2)}`.slice(0, 64).padEnd(16, "0");
  }
}

/* storage turned off (private mode): the key lives as long as the page */
/* bought: the basket and contact the server said an order ended (see useServerCart), not sent under this key. link: the
   reminder's link (<id>-<signature>) this basket was brought back with, sent with its saves: the proof the server asks
   before it moves that reminded cart to this key (server/storeCarts.ts takeOverReminded) */
type KeyRecord = { key: string; kept: boolean; bought?: string; link?: string };
const LINK = /^\d{1,18}-[0-9a-f]{32}$/;
const memory = new Map<string, KeyRecord>();
function readKey(slug: string): KeyRecord {
  try {
    const v = JSON.parse(pageLocal.getItem(keyStore(slug)) ?? "null") as { key?: unknown; kept?: unknown; bought?: unknown; link?: unknown } | null;
    if (v && typeof v.key === "string" && KEY.test(v.key))
      return { key: v.key, kept: v.kept === true, ...(typeof v.bought === "string" && v.bought ? { bought: v.bought } : {}), ...(typeof v.link === "string" && LINK.test(v.link) ? { link: v.link } : {}) };
  } catch {
    /* a damaged entry or no storage: a new key below */
  }
  const had = memory.get(slug);
  if (had) return had;
  const made = { key: freshKey(), kept: false };
  writeKey(slug, made);
  return made;
}
function writeKey(slug: string, v: KeyRecord) {
  memory.set(slug, v);
  try {
    pageLocal.setItem(keyStore(slug), JSON.stringify(v));
  } catch {
    /* kept in memory only */
  }
}

/** This browser's keys for its baskets, in every store, are forgotten (he signed out: checkoutAttempt.ts). The carts kept
    on the server stay as he left them, for their merchants: under its old key, a checkout now empty would delete them,
    and the next person's basket and order would go into his. */
export function forgetCartKeys(): void {
  memory.clear();
  dropKeys(pageLocal, KEYS);
}

/** This browser's key for its basket at this store (made the first time) */
export const cartKey = (slug: string) => readKey(slug).key;

/** A reminder's link brought a cart back into this basket (StorefrontTheme): kept with this key and sent with its saves */
export function keepCartLink(slug: string, link: string): void {
  if (LINK.test(link)) writeKey(slug, { ...readKey(slug), link });
}

/** The reminder's link this basket was brought back with, if any: sent with the order, so the cart it names ends too
    (server/storeCarts.ts cartsRecovered), even when he orders on another device with only a mobile */
export const cartLinkOf = (slug: string): string | undefined => readKey(slug).link;

export type CartLine = { id: number; qty: number; size?: string };

/** Keeps the basket on the server while `slug` is set (the public store), as above. `hold`: an order is on its way or
    just placed, so nothing is sent meanwhile. Gives `restart`, for after an order: the next basket is a new cart. */
export function useServerCart(slug: string | undefined, lines: CartLine[], who: { email: string; phone: string; name: string; city?: string }, lang: "ar" | "en", hold: boolean): { restart: () => void } {
  /* what was last kept for which key, so the same basket is not sent again */
  const sent = useRef("");
  /* a new key was taken because the server ended the old one's cart: the basket is sent again under it */
  const [round, setRound] = useState(0);
  /* the send waiting for its few seconds: sent at once when he leaves the page or hides it (below) */
  const pending = useRef<(() => void) | null>(null);
  /* the basket had something in it on this page: only then does emptying it end the cart a reminder's link names (a
     basket still being read back when the page opens is not an emptied one) */
  const hadLines = useRef(false);
  const linesFp = JSON.stringify(lines);
  const email = visitorEmail(who.email);
  const mobile = jordanMobile(who.phone.trim());
  const name = who.name.replace(/\s+/g, " ").trim();
  /* the merchant's cart card says which city a cart is from (the checkout's list, as he picked it) */
  const city = (who.city ?? "").replace(/\s+/g, " ").trim();
  const cleared = !who.email.trim() && !who.phone.trim();
  /* what a save says of each contact: the valid one, "" when the field is empty (cleared), or left out while it is
     half typed, so the server keeps the one the cart has rather than losing it */
  const emailSent = email || (who.email.trim() ? undefined : "");
  const phoneSent = mobile ? `0${mobile}` : who.phone.trim() ? undefined : "";

  useEffect(() => {
    if (!slug || hold) return;
    const k = readKey(slug);
    const list = JSON.parse(linesFp) as CartLine[];
    /* a valid email or mobile, or a cart already kept whose contact is being typed again (the server keeps its own) */
    const keep = list.length > 0 && (!!email || !!mobile || (k.kept && !cleared));
    /* a basket a reminder's link filled, emptied here: the server ends that reminded cart too, even when this key has no
       cart of its own (no contact typed on this device) */
    const emptiedLinked = list.length === 0 && !!k.link && hadLines.current;
    if (list.length > 0) hadLines.current = true;
    /* nothing to keep: the open cart goes only when the basket was emptied or both contacts cleared (an email half
       typed again keeps it as it was) */
    if (!keep && !(k.kept && (list.length === 0 || cleared)) && !emptiedLinked) return;
    const body = keep
      ? { key: k.key, lines: list, email: emailSent, phone: phoneSent, name, city, lang, ...(k.link ? { link: k.link } : {}) }
      : { key: k.key, lines: [], ...(list.length === 0 && k.link ? { link: k.link } : {}) };
    const fp = JSON.stringify(body);
    if (sent.current === fp) return;
    /* the basket and contact an order ended (bought, maybe on another device): not sent again under the new key, or it
       would be listed as abandoned an hour later and could be reminded of. Kept with the key (also across a reload),
       forgotten at the first change. */
    const what = JSON.stringify([list, emailSent, phoneSent]);
    if (k.bought) {
      if (k.bought === what) return;
      writeKey(slug, { key: k.key, kept: k.kept, ...(k.link ? { link: k.link } : {}) });
    }
    let timer = 0;
    const send = () => {
      window.clearTimeout(timer);
      if (pending.current === send) pending.current = null;
      /* a send started as the page goes away (see below) is finished by the browser after it has gone; offline: sent again
         with the next change */
      void sendChange(`/api/public/store/${encodeURIComponent(slug)}/cart`, "POST", body, { leaving: true, fresh: true }).then((r) => {
        if (!r.ok) {
          /* this key's cart was ended by an order elsewhere: a new key (unless one was taken meanwhile), sent again */
          if (r.data?.result === "ended" && readKey(slug).key === k.key) {
            sent.current = "";
            /* the basket that order ended: kept as sent, nothing new opened for what he bought */
            const wasBought = r.data.bought === true && keep;
            writeKey(slug, { key: freshKey(), kept: false, ...(wasBought ? { bought: what } : {}) });
            if (!wasBought) setRound((n) => n + 1);
          }
          return;
        }
        sent.current = fp;
        /* the key may have changed meanwhile (an order was placed): only this key's record is updated */
        if (readKey(slug).key === k.key) writeKey(slug, { ...readKey(slug), kept: keep });
      });
    };
    pending.current = send;
    timer = window.setTimeout(send, WAIT_MS);
    return () => {
      window.clearTimeout(timer);
      if (pending.current === send) pending.current = null;
    };
  }, [slug, hold, linesFp, email, mobile, emailSent, phoneSent, name, city, lang, cleared, round]);

  /* He closes the tab, goes to another site or hides the page (a phone switching apps) within those few seconds: the
     change waiting is sent now, so the last thing he did (an email just typed, a product just taken out) is what the
     server keeps, and a reminder never brings back a product he removed */
  useEffect(() => {
    if (!slug) return;
    const flush = () => pending.current?.();
    const onHide = () => document.visibilityState === "hidden" && flush();
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [slug]);

  const restart = useCallback(() => {
    if (!slug) return;
    sent.current = "";
    writeKey(slug, { key: freshKey(), kept: false });
  }, [slug]);
  return { restart };
}
