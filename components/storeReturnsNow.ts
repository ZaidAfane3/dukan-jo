"use client";

import { useEffect, useSyncExternalStore } from "react";
import { onAccountChange } from "./accountChange";
import { readTourReturns } from "./demoData";
import { demoActive } from "./demoSandbox";
import { merchantCall, onServer } from "./merchantApi";
import { publicSettings } from "./platformPublic";
import { returnDaysOf } from "./returnsPromise";
import { staffStorePage } from "./staffStore";

/* The days the merchant's own store takes returns for, for what he sees of it before customers do: his preview, the
   designer and his invoices (the public store gets them from the server: server/publicStore.ts returnDays) */

type Now = { on: boolean; ask: boolean; days: number };
let known: Now | null = null;
let asked = 0;
/* the account the answer is for: one asked before he signed out is dropped */
let turn = 0;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((f) => f());
const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => void listeners.delete(f);
};
onAccountChange(() => {
  known = null;
  asked = 0;
  turn++;
  tell();
});

/** His settings were saved, or read by another page (OrderReturns.tsx) */
export function returnSettingsNow(s: Now) {
  if (!demoActive()) known = s;
  tell();
}

const own = () => onServer() && !staffStorePage();
/** The days now. Signed out, on Bastah's own designs, or until his settings are read: Diwan's starting ones */
export const returnDaysNow = (): number | null => returnDaysOf(demoActive() ? readTourReturns().settings : (own() && known) || publicSettings().order_returns);
/** The same for a paper that can't be taken back (an invoice): no days until his settings are read */
export const returnDaysSure = (): number | null => (own() && !known ? null : returnDaysNow());

/** Asks the server for his settings, at most every 10 s (exported for its test) */
export async function askReturnSettings() {
  if (!own() || Date.now() - asked < 10_000) return;
  asked = Date.now();
  const mine = turn;
  const r = await merchantCall("/api/returns?only=settings", "GET");
  if (mine !== turn) return;
  const s = r?.status === 200 ? r.data.settings : null;
  if (s && typeof s.days === "number") {
    known = { on: s.on === true, ask: s.ask === true, days: s.days };
    tell();
  } else asked = 0;
}

/** Keeps the page drawing with the days as they are now (`on` false: the public store, which asks nothing) */
export function useReturnDays(on = true): number | null | undefined {
  const days = useSyncExternalStore(subscribe, () => (on ? returnDaysNow() : undefined), () => undefined);
  useEffect(() => {
    if (!on) return;
    void askReturnSettings();
    /* changed in another tab */
    const again = () => void askReturnSettings();
    window.addEventListener("focus", again);
    window.addEventListener("storage", tell);
    return () => {
      window.removeEventListener("focus", again);
      window.removeEventListener("storage", tell);
    };
  }, [on]);
  return days;
}
/** The same, by returnDaysSure (an invoice on the screen) */
export function useReturnDaysSure(): number | null {
  useReturnDays();
  return useSyncExternalStore(subscribe, returnDaysSure, () => null);
}
