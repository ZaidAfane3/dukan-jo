"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { isMediaUrl } from "../safe";

/* The browser's own storage for larger files (videos, big pictures and GIFs). Small settings stay in
   localStorage, which only holds a few megabytes. Everything stays in this browser.

   Today this is where the page background waits while it is being cut, and where it stays for a store that is not on
   the server (signed out, the tour). A signed-in store keeps it on Bastah's server instead, and the design names it by
   its address ("/media/<id>", see components/media.ts sendBackground). useMediaUrl shows both. */

const DB = "dukkan-media";  /* kept through the Bastah rename (legacyNames.ts): a new name would be a new, empty database in every browser */
const STORE = "media";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(STORE, mode);
        const req = fn(tx.objectStore(STORE));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
        tx.oncomplete = () => db.close();
      }),
  );
}

export const putMedia = (id: string, blob: Blob) =>
  run("readwrite", (s) => s.put(blob, id))
    .then(() => true)
    .catch(() => false);
export const getMedia = (id: string) => run<Blob | undefined>("readonly", (s) => s.get(id) as IDBRequest<Blob | undefined>).catch(() => undefined);
/** Whether a background's file is not here any more; false when the browser's storage could not be read */
export const mediaGone = (id: string): Promise<boolean> => run<number>("readonly", (s) => s.count(id)).then((n) => !n, () => false);
export const deleteMedia = (id: string) => run("readwrite", (s) => s.delete(id)).catch(() => undefined);

/* ---------------- background files no design names any more ----------------
   A background replaced or removed keeps its file here, as the designer's Undo can bring it back. The files are cleared
   when a designer opens, only while no other tab of this browser has one open (each holds DESIGNERS while it is, so no
   Undo history is left that names one), and only those older than a day that nothing kept in this browser names: the
   designs, drafts, saved themes and unsaved work of every account, the tour's too. A browser without locks clears
   nothing. */
const DESIGNERS = "bastah-designer-files";
const LEFT_OVER_MS = 24 * 60 * 60_000;

/** The files among `ids` to clear: a background's ("bg-" and when it was chosen), old enough, named nowhere in `texts` */
export function leftOverFiles(ids: string[], texts: string[], now: number): string[] {
  return ids.filter((id) => {
    const at = /^bg-[0-9a-z]{9,}$/.test(id) ? parseInt(id.slice(3, 11), 36) : NaN;
    return now - at > LEFT_OVER_MS && !texts.some((t) => t.includes(id));
  });
}

async function clearLeftOver() {
  const texts: string[] = [];
  /* read by its entries: getItem gives only the signed-in account's own (demoSandbox.ts) */
  for (const s of [window.localStorage, window.sessionStorage]) for (const [, v] of Object.entries(s)) texts.push(String(v));
  const ids = (await run<IDBValidKey[]>("readonly", (s) => s.getAllKeys())).filter((k): k is string => typeof k === "string");
  for (const id of leftOverFiles(ids, texts, Date.now())) await deleteMedia(id);
}

/** Called while a designer is open: clears the left over files if it is the only one, then keeps every file until the
    way back is called */
export function holdDesignerFiles(): () => void {
  const locks = typeof navigator !== "undefined" ? navigator.locks : undefined;
  if (!locks) return () => {};
  let letGo: () => void = () => {};
  const closed = new Promise<void>((r) => (letGo = r));
  let over = false;
  void locks
    .request(DESIGNERS, { ifAvailable: true }, (l) => (l && !over ? clearLeftOver().catch(() => {}) : undefined))
    .then(() => (over ? undefined : locks.request(DESIGNERS, { mode: "shared" }, () => closed)))
    .catch(() => {});
  return () => {
    over = true;
    letGo();
  };
}

/** Whether a background's file is known to be gone from this browser */
export function useMediaGone(id: string): boolean {
  const [gone, setGone] = useState("");
  useEffect(() => {
    if (!id.startsWith("bg-")) return;
    let alive = true;
    void mediaGone(id).then((g) => alive && setGone(g ? id : ""));
    return () => {
      alive = false;
    };
  }, [id]);
  return !!id && gone === id;
}

/* While a picture is being cropped, the page shows the cut picture as it is right now (a data URL) in place of the stored
   file; when the crop is done (or cancelled) the stored file is read again. */
const lives = new Map<string, string>();
const versions = new Map<string, number>();
const listeners = new Set<() => void>();
let tick = 0;
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};
/** Shows `url` wherever the file `id` is shown, until it is set back to null (then the stored file is read again) */
export function setLiveMedia(id: string, url: string | null) {
  if (url) lives.set(id, url);
  else {
    lives.delete(id);
    versions.set(id, (versions.get(id) ?? 0) + 1);
  }
  tick++;
  listeners.forEach((fn) => fn());
}

/** A link to a stored file, for <img> and <video>: a file on Bastah's server as it is, or a temporary link to one kept
    in this browser. */
export function useMediaUrl(id: string): string {
  const [url, setUrl] = useState("");
  useSyncExternalStore(subscribe, () => tick, () => 0);
  const live = id ? lives.get(id) ?? "" : "";
  const version = versions.get(id) ?? 0;
  const onServer = isMediaUrl(id);
  useEffect(() => {
    if (!id || onServer) {
      setUrl("");
      return;
    }
    let made = "";
    let alive = true;
    getMedia(id).then((blob) => {
      if (!alive || !blob) return;
      made = URL.createObjectURL(blob);
      setUrl(made);
    });
    return () => {
      alive = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [id, version, onServer]);
  return live || (onServer ? id : url);
}
