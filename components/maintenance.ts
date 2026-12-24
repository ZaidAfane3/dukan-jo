import { cleanLines } from "./safe";

/* The store paused for maintenance: while it is on, visitors of the store see a short "back soon" page with his message
   instead of the store. He turns it on and off in the account menu (StoreStatus.tsx); the pages read it with
   useKind("pause") (store/memory.ts). */

/* `ready`: closed since the setup ended and never opened yet (owner, 15 Dec 2026: finishing the setup leaves the store
   closed until he opens it himself, unless Diwan's setup_auto_open is on; server/store/rules/live.ts). The home page then says
   it is ready, with «افتح متجرك», instead of "not live"; opening it drops the mark. */
export type Maintenance = { on: boolean; ready?: boolean; message: { en: string; ar: string } };

export const MAINTENANCE_KEY = "seen-maintenance";
export const MAINTENANCE_MAX = 300;

/** What the visitors' page says (MaintenancePage.tsx): Bastah's words, then his own message when one is kept. Only
    visitors are told "maintenance"; to him his store is "not live" (StoreStatus.tsx). */
export const maintenanceDefault = {
  en: { title: "This store is under maintenance", message: "We'll be back soon." },
  ar: { title: "المتجر تحت الصيانة", message: "سنعود قريبًا." },
};

/** How it is saved */
export const maintenanceText = (m: Maintenance) => JSON.stringify({ on: m.on, ...(m.on && m.ready ? { ready: true } : {}), message: { en: cleanLines(m.message.en, MAINTENANCE_MAX), ar: cleanLines(m.message.ar, MAINTENANCE_MAX) } });
