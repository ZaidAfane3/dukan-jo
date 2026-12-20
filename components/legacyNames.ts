/* The Dukkan → Bastah rename of the browser's own names (20 Dec 2026). Every cookie and every key this site keeps in
   the browser was called "dukkan-…"; they are "bastah-…" now. Nobody may be signed out and nothing kept in a browser
   lost by it, so for a while the old names are still read:
   - cookies: readCookie() takes the new name and, when it is missing, the old one; setCookie() sets the new name and
     expires the old one that came with the request (or any old one, when the cookie is being cleared). A session that
     came in under the old name moves to the new one at its next renewal, and dies under either name at a sign-out.
   - localStorage and sessionStorage: legacyStorageScript runs first thing on every page (app/layout.tsx), before any
     of the site's code, and gives each "dukkan-…" key its "bastah-…" name. A key that already has its new name is left
     as it is, beside it (a tab still on the old version wrote it after the move): nothing is ever thrown away here,
     and a sign-out (forgetAccount.ts) clears both names.
   Not renamed, so not here: the browser's picture database ("dukkan-media", storefront/mediaStore.ts) and the names
   that sign the links of emails already sent (server/merchantCampaigns.ts). Once no session or key can still carry
   an old name (the longest-lived cookie is the staff device mark, server/staffSignin.ts DEVICE_DAYS), this file's
   fallbacks can go. */

export const OLD_PREFIX = "dukkan-";
export const NEW_PREFIX = "bastah-";

/** The old name of a renamed cookie or key ("bastah-session" → "dukkan-session"), or null for any other name. */
export const oldName = (name: string): string | null => (name.startsWith(NEW_PREFIX) ? OLD_PREFIX + name.slice(NEW_PREFIX.length) : null);

type CookieJar = { get(name: string): { value: string } | undefined };

/** A cookie's value under its new name, else under its old one; undefined when neither is there (or both are empty). */
export function readCookie(jar: CookieJar, name: string): string | undefined {
  const now = jar.get(name)?.value;
  if (now) return now;
  const old = oldName(name);
  return (old && jar.get(old)?.value) || undefined;
}

type CookieOptions = { path?: string; maxAge?: number; httpOnly?: boolean; sameSite?: "lax" | "strict" | "none"; secure?: boolean; domain?: string; expires?: Date };
type ResponseJar = { set(name: string, value: string, options?: CookieOptions): unknown };

/** Sets a cookie under its (new) name, and expires its old name with the same path when the request brought it, or
    always when this clears the cookie (an empty value or no lifetime). */
export function setCookie(req: { cookies: CookieJar }, res: { cookies: ResponseJar }, name: string, value: string, options: CookieOptions) {
  res.cookies.set(name, value, options);
  const old = oldName(name);
  const clearing = value === "" || options.maxAge === 0;
  if (old && (clearing || req.cookies.get(old) !== undefined)) res.cookies.set(old, "", { ...options, maxAge: 0 });
}

/* Plain ES5 for the page's first inline script; keep it in step with moveStorageKeys below (the test runs both). */
export const legacyStorageScript = `try{["localStorage","sessionStorage"].forEach(function(n){try{var s=window[n],o=${JSON.stringify(OLD_PREFIX)},w=${JSON.stringify(NEW_PREFIX)},k=[],i,v;for(i=0;i<s.length;i++){v=s.key(i);if(v&&v.indexOf(o)===0)k.push(v)}k.forEach(function(x){var y=w+x.slice(o.length);if(s.getItem(y)===null){v=s.getItem(x);if(v!==null){s.setItem(y,v);s.removeItem(x)}}})}catch(e){}})}catch(e){}`;

type KeyStore = { readonly length: number; key(i: number): string | null; getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void };

/** What legacyStorageScript does, for one storage (the tests use it; the page runs the script). */
export function moveStorageKeys(s: KeyStore) {
  const keys: string[] = [];
  for (let i = 0; i < s.length; i++) {
    const k = s.key(i);
    if (k?.startsWith(OLD_PREFIX)) keys.push(k);
  }
  for (const k of keys) {
    const to = NEW_PREFIX + k.slice(OLD_PREFIX.length);
    if (s.getItem(to) !== null) continue;
    const v = s.getItem(k);
    if (v === null) continue;
    s.setItem(to, v);
    s.removeItem(k);
  }
}
