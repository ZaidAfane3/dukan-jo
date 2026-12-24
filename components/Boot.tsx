"use client";

import { usePathname, useSelectedLayoutSegment } from "next/navigation";
import { useEffect, useSyncExternalStore, type ComponentType } from "react";
import { merchantHere } from "./accountMarks";
import { installAccounts, installTour } from "./demoSandbox";
import { isStaffPage } from "./diwan/nav";
import { isStoreAddress, pageAccess } from "./safe";

/* The first thing on every page (app/layout.tsx). It says who is here before any page reads its data, and draws the
   merchant's part (DemoBoot.tsx: his session's check, notes and toasts, "open in another tab", the tour's bar). That part
   is big, and a website page or a store is mostly opened by visitors with nothing for it to do, so it is not in this file:
   - the merchant's pages (app/(merchant)) bring it with them, so it is there from their first moment;
   - on any other page it is loaded only when a merchant, a guest or the tour is here (accountMarks.ts merchantHere).
   Drawn from here either way, so it stays as it is while the pages change. */

let part: ComponentType | null = null;
const heard = new Set<() => void>();
const partNow = () => part;
const subscribe = (f: () => void) => {
  heard.add(f);
  return () => void heard.delete(f);
};
/** The merchant's part arrived (DemoBoot.tsx says so itself, as its code runs) */
export function merchantPart(P: ComponentType) {
  part = P;
  heard.forEach((f) => f());
}

/* Diwan and the starter template designer are staff pages, and a store at its address (app/[slug]) belongs to its
   visitors: none of them has the tour, the signed-in merchant's storage, or the session check that could send a visitor
   to sign up or to the suspended page while they only look at someone else's store */
export const notMerchantPage = () => isStaffPage(window.location.pathname, window.location.search) || isStoreAddress(window.location.pathname);

export function Boot() {
  const path = usePathname() ?? "";
  const brought = useSelectedLayoutSegment() === "(merchant)";
  if (typeof window !== "undefined" && !notMerchantPage()) {
    installTour();
    /* each account's own store (not while the tour runs) */
    installAccounts();
  }
  const Part = useSyncExternalStore(subscribe, partNow, () => null);
  useEffect(() => {
    if (part || brought || notMerchantPage()) return;
    /* (an address under the dashboard that leads nowhere sends to sign in too, as the dashboard does) */
    if (merchantHere() || pageAccess(window.location.pathname, window.location.search) === "merchant") import("./DemoBoot").catch(() => {});
  }, [path, brought]);
  /* (the browser says which page it is: the server's "not found" is one for every address) */
  const bastahs = useSyncExternalStore(subscribe, () => !notMerchantPage(), () => false);
  return (
    <>
      {bastahs && <i hidden data-bastah-page />}
      {Part && <Part />}
    </>
  );
}
