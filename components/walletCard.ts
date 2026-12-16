"use client";

import { useEffect, useState } from "react";
import { merchantCall, onServer } from "./merchantApi";

/* The signed-in merchant's Bastah Card in short (GET /api/wallet/card, server/commission.ts): whether CliQ is open to his
   customers (from the Silver card, or kept from before the cards) and the delivered orders still to go. The pages that
   offer CliQ (Delivery.tsx PaysPicker) show it locked until then; the server refuses it at checkout as well. In the tour
   or for a guest nothing is asked (open: null), and the pages show CliQ as before.
   `read`: the answer is here (or nothing is asked); `asked`: it is asked of the server (signed in, not the tour). Asked
   and read with open still null: the server could not be reached, and the server's own answer decides. */

export type WalletCard = { open: boolean | null; left: number; read: boolean; asked: boolean };

let cached: Promise<WalletCard> | null = null;
/* asked again on a page opened a minute after the last answer, and at once when the Wallet's own answer differs
   (cardFromWallet): a store that reaches the Silver card gets CliQ on every page without a reload */
let cachedAt = 0;
const FRESH_MS = 60_000;
const watchers = new Set<(c: WalletCard) => void>();

function fetchCard(): Promise<WalletCard> {
  return merchantCall("/api/wallet/card", "GET").then((r) => {
    const c = r && r.status === 200 ? r.data?.card : null;
    if (!c) {
      cached = null;
      return { open: null, left: 0, read: true, asked: true };
    }
    return { open: !!c.cliqOpen, left: Math.max(0, Number(c.silver) - Number(c.delivered)), read: true, asked: true };
  });
}

export function useWalletCard(): WalletCard {
  const [card, setCard] = useState<WalletCard>({ open: null, left: 0, read: false, asked: false });
  useEffect(() => {
    if (!onServer()) {
      setCard((c) => (c.read ? c : { ...c, read: true }));
      return;
    }
    setCard((c) => (c.asked ? c : { ...c, asked: true }));
    let live = true;
    if (!cached || Date.now() - cachedAt > FRESH_MS) {
      cached = fetchCard();
      cachedAt = Date.now();
    }
    cached.then((c) => live && setCard(c));
    const watch = (c: WalletCard) => live && setCard(c);
    watchers.add(watch);
    return () => {
      live = false;
      watchers.delete(watch);
    };
  }, []);
  return card;
}

/** The Wallet's own answer (GET /api/wallet: its card level): when CliQ's state differs from the one kept here, every
    page showing the card takes the Wallet's at once */
export function cardFromWallet(open: boolean, left: number): void {
  const next: WalletCard = { open, left: Math.max(0, left), read: true, asked: true };
  void (cached ?? Promise.resolve(null)).then((c) => {
    if (c && c.open === next.open && c.left === next.left) return;
    cached = Promise.resolve(next);
    cachedAt = Date.now();
    for (const w of watchers) w(next);
  });
}

/** Whether a page may offer CliQ or say it works (the ways-to-pay switch, the "customers can pay with" lists): only once
    the card says it is open, as the server gates it (server/commission.ts gatePays). In the tour or for a guest, as
    before. While the card is on its way, or could not be read, it is not offered. */
export const cliqOffered = (card: WalletCard): boolean => card.open === true || (card.read && !card.asked);

/** CliQ for the readiness rule (ReadyToSell sellPlatformOf `cliqOpen`): false once the card says closed, true once it
    says open; undefined when nothing is asked or the card could not be read (not counted: the server's answer decides) */
export const cliqForSell = (card: WalletCard): boolean | undefined => (card.open === null ? undefined : card.open);

/** The ways to pay without CliQ when it is not open to his customers (`cliqOpen` false), as the server gates them */
export const gateCliq = <P extends string>(pays: readonly P[], cliqOpen: boolean | undefined): P[] => (cliqOpen === false ? pays.filter((p) => p !== "cliq") : [...pays]);
