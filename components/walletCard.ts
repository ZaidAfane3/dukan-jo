"use client";

import { useEffect, useState } from "react";
import { merchantCall, onServer } from "./merchantApi";

/* The signed-in merchant's Dukkan Card in short (GET /api/wallet/card, server/commission.ts): whether CliQ is open to his
   customers (from the Silver card, or kept from before the cards) and the delivered orders still to go. The pages that
   offer CliQ (Delivery.tsx PaysPicker) show it locked until then; the server refuses it at checkout as well. In the tour
   or for a guest nothing is asked (open: null), and the pages show CliQ as before. */

export type WalletCard = { open: boolean | null; left: number };

let cached: Promise<WalletCard> | null = null;

function fetchCard(): Promise<WalletCard> {
  return merchantCall("/api/wallet/card", "GET").then((r) => {
    const c = r && r.status === 200 ? r.data?.card : null;
    if (!c) {
      cached = null;
      return { open: null, left: 0 };
    }
    return { open: !!c.cliqOpen, left: Math.max(0, Number(c.silver) - Number(c.delivered)) };
  });
}

export function useWalletCard(): WalletCard {
  const [card, setCard] = useState<WalletCard>({ open: null, left: 0 });
  useEffect(() => {
    if (!onServer()) return;
    let live = true;
    (cached ??= fetchCard()).then((c) => live && setCard(c));
    return () => {
      live = false;
    };
  }, []);
  return card;
}
