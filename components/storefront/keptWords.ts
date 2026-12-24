"use client";

import { useEffect, useRef } from "react";

/* What a customer typed in a store's form and has not sent yet (the contact form, the return request) is kept in this tab
   (sessionStorage), so a reload, the browser's Back or a signal lost on the way does not lose it. It comes back when the
   form opens again.
   Never kept: a code, a password or a picture. Cleared: once sent, when he signs out, and when another customer signs in.
   So each note keeps who was signed in when it was written: "" nobody (a guest), null not known yet, else his tag (Me.account
   in ShopperAccount.tsx, which says here who is signed in each time the server answers). A guest's words stay when he signs in. */

const PRE = "bastah-words:";
type Kept = { who: string | null; v: unknown };

/* who is signed in in this browser: null until the server has said */
let owner: string | null = null;
/* goes up when the words on screen are not this customer's any more */
let turn = 0;
const listeners = new Set<() => void>();

const read = (key: string): Kept | null => {
  try {
    const k = JSON.parse(sessionStorage.getItem(key) ?? "null") as Kept | null;
    return k && typeof k === "object" && "v" in k && (k.who === null || typeof k.who === "string") ? k : null;
  } catch {
    return null;
  }
};
const write = (key: string, k: Kept | null) => {
  try {
    if (k) sessionStorage.setItem(key, JSON.stringify(k));
    else sessionStorage.removeItem(key);
  } catch {
    /* no storage, or a full one: the form works, only without this */
  }
};
const keys = (): string[] => {
  try {
    return Array.from({ length: sessionStorage.length }, (_, i) => sessionStorage.key(i) ?? "").filter((k) => k.startsWith(PRE));
  } catch {
    return [];
  }
};

/** The words kept for this form, or null: another customer's are never given, nor a signed-in one's before it is known who is */
export function keptWords<T>(what: string): T | null {
  const k = read(PRE + what);
  return k && (!k.who || k.who === owner) ? (k.v as T) : null;
}
export const keepWords = (what: string, v: unknown) => write(PRE + what, { who: owner, v });
export const dropWords = (what: string) => write(PRE + what, null);

/** The server said who is signed in (`account`; "" nobody): every other customer's words go, a guest's become his */
export function wordsOwner(account: string) {
  if (account === owner) return;
  /* somebody was signed in here, and is not any more */
  if (owner) turn++;
  owner = account;
  for (const key of keys()) {
    const k = read(key);
    if (!k || (k.who && k.who !== account)) write(key, null);
    else if (k.who !== account) write(key, { ...k, who: account });
  }
  listeners.forEach((f) => f());
}
/** He signed out (or deleted his account) here: nothing he typed stays */
export function forgetWords() {
  keys().forEach((k) => write(k, null));
  owner = "";
  turn++;
  listeners.forEach((f) => f());
}

/** Keeps a form's words and brings them back. `what`: the form (its store in it), null: nothing is kept. `empty`: nothing
    typed. `put`: fills the form with what was kept; null empties it (its words are not this customer's any more). */
export function useKeptWords<T>(what: string | null, value: T, empty: boolean, put: (v: T | null) => void) {
  const now = useRef({ empty, put, turn });
  now.current.empty = empty;
  now.current.put = put;
  /* there were words here: an empty form then means they were sent or deleted, not that they still have to come back */
  const had = useRef(false);
  const text = JSON.stringify(value);
  useEffect(() => {
    if (!what) return;
    now.current.turn = turn;
    const look = () => {
      if (now.current.turn !== turn) {
        now.current.turn = turn;
        had.current = false;
        return now.current.put(null);
      }
      if (!now.current.empty || had.current) return;
      const v = keptWords<T>(what);
      if (v) now.current.put(v);
    };
    look();
    listeners.add(look);
    return () => void listeners.delete(look);
  }, [what]);
  useEffect(() => {
    if (!what) return;
    if (!empty) {
      had.current = true;
      keepWords(what, JSON.parse(text));
    } else if (had.current) {
      had.current = false;
      dropWords(what);
    }
  }, [what, text, empty]);
}
