import { cleanLines } from "./safe";

/* The store paused for maintenance: while it is on, visitors of the store see a short "back soon" page with his message
   instead of the store. He turns it on and off on the dashboard's home page. Kept with the store's other data (and on the
   server with his account, see serverSync.ts). */

/* `ready`: closed since the setup ended and never opened yet (owner, 15 Dec 2026: finishing the setup leaves the store
   closed until he opens it himself, unless Diwan's setup_auto_open is on; app/api/store PUT). The home page then says
   it is ready, with «افتح متجرك», instead of "not live"; opening it drops the mark. */
export type Maintenance = { on: boolean; ready?: boolean; message: { en: string; ar: string } };

/* the pause switch sends this key on its own, at once (StoreStatus.tsx) */
export const MAINTENANCE_KEY = "seen-maintenance";
const KEY = MAINTENANCE_KEY;
export const MAINTENANCE_MAX = 300;

/** What the visitors' page says (MaintenancePage.tsx): Bastah's words, then his own message when one is kept. Only
    visitors are told "maintenance"; to him his store is "not live" (StoreStatus.tsx). */
export const maintenanceDefault = {
  en: { title: "This store is under maintenance", message: "We'll be back soon." },
  ar: { title: "المتجر تحت الصيانة", message: "سنعود قريبًا." },
};

export function loadMaintenance(): Maintenance {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<Maintenance> | null;
    const m = v && typeof v === "object" ? v.message : undefined;
    return {
      on: v?.on === true,
      ...(v?.on === true && v.ready === true ? { ready: true } : {}),
      message: { en: cleanLines(m?.en, MAINTENANCE_MAX), ar: cleanLines(m?.ar, MAINTENANCE_MAX) },
    };
  } catch {
    return { on: false, message: { en: "", ar: "" } };
  }
}

/** How it is saved */
export const maintenanceText = (m: Maintenance) => JSON.stringify({ on: m.on, ...(m.on && m.ready ? { ready: true } : {}), message: { en: cleanLines(m.message.en, MAINTENANCE_MAX), ar: cleanLines(m.message.ar, MAINTENANCE_MAX) } });

/** False when this browser could not keep it */
export function saveMaintenance(m: Maintenance): boolean {
  try {
    localStorage.setItem(KEY, maintenanceText(m));
    return true;
  } catch {
    return false;
  }
}
