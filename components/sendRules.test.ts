/* Every change goes through one door (components/sendChange.ts, and the wrappers of server/onceKey.ts), so a double press,
   a lost answer and a retry are settled there and not in each form again. A new fetch that changes something, or a new
   route without a request key, fails here: use sendChange / merchantCall / Diwan's send, or onceByKey. */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(n) && !/\.test\.tsx?$/.test(n) ? [p.replaceAll("\\", "/")] : [];
  });
const code = (p: string) => readFileSync(p, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/[^\n]*/g, "$1");
const isRoute = (p: string) => /\/route\.tsx?$/.test(p);

/* The files that may send a change themselves, and why */
const OWN_DOOR: Record<string, string> = {
  "components/sendChange.ts": "the door itself",
  "components/serverSync.ts": "the account's own saves: queued, numbered and merged there",
  "components/storefront/Cart.tsx": "placing an order: its keys are kept with the order in the database (attempt, previous)",
  "components/storeVisits.ts": "a visit counted with sendBeacon as the page goes",
};

/** The text of each call of `name(` in a file, its brackets matched */
function calls(text: string, name: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(new RegExp(`(?<![\\w.])(?:window\\.)?${name}\\(`, "g"))) {
    let depth = 0;
    let i = m.index + m[0].length - 1;
    do {
      if (text[i] === "(") depth++;
      if (text[i] === ")") depth--;
      i++;
    } while (depth && i < text.length);
    out.push(text.slice(m.index, i));
  }
  return out;
}
const changes = (text: string) =>
  calls(text, "fetch").some((c) => /\bmethod\b/.test(c) && !/\bmethod: *"(GET|HEAD)"/.test(c)) || /\bsendBeacon\(|\bnew XMLHttpRequest\b/.test(text);

/* Routes that take a change without a request key, and why asking twice does no harm */
const ONCE_BY_ITSELF = [
  /* signs in or out: its answer sets the browser's cookie, so it can't be given again; asked again it signs in once or says to sign in */
  "POST auth/login",
  "POST auth/logout",
  "POST auth/signup/code",
  "POST auth/totp",
  "POST diwan/auth/code",
  "POST diwan/auth/login",
  "POST diwan/auth/logout",
  "POST shopper/verify",
  "POST shopper/logout",
  /* sends a code: a second asking within the minute sends nothing new (server/emailVerify.ts) */
  "POST auth/signup",
  "POST auth/reset/request",
  "POST shopper/code",
  "POST public/store/[slug]/return/code",
  /* a right code just used is right again (server/emailVerify.ts `again`) */
  "POST account/email",
  "POST auth/reset/verify",
  "POST public/store/[slug]/return/verify",
  /* sets what it is sent, or takes away what may be gone already: twice is the same */
  "PUT account",
  "POST auth/totp/disable",
  "DELETE instagram",
  "PUT notification-prefs",
  "POST prefs/lang",
  "POST shopper/profile",
  "POST shopper/promo",
  "PUT shop/domain",
  "DELETE shop/domain",
  "DELETE order-deletions",
  "POST public/dukkan-unsubscribe",
  "POST public/unsubscribe",
  /* one row by a unique key in the database (the order, the theme and store, the shopper and order, the email and product, the basket's key) */
  "POST order-deletions",
  "POST themes/purchase",
  "POST shopper/rating",
  "POST public/store/[slug]/back-in-stock",
  "POST public/store/[slug]/cart",
  /* the same file is known by its bytes (server/media.ts) */
  "POST media",
  /* a post is imported once by its Instagram id */
  "POST instagram/import",
  /* the order keeps its own keys (attempt, previous) */
  "POST public/store/[slug]/orders",
  /* the saves are numbered and merged (app/api/store) */
  "PUT store",
  /* one return is open for an order: asked again it says so with the return, and the page shows it */
  "POST public/store/[slug]/return",
  /* only the first owner can be made */
  "POST diwan/setup",
  /* only reads or checks */
  "POST public/return",
  "POST public/store/[slug]/coupon",
  "POST public/store/[slug]/return/open",
  "POST shop/domain",
  /* a visit counts by itself */
  "POST public/store/[slug]/visit",
];

describe("changes go through one door", () => {
  it("no page sends a change with its own fetch", () => {
    const found = [...files("components"), ...files("app").filter((p) => !isRoute(p))].filter((p) => changes(code(p)));
    expect(found.filter((p) => !(p in OWN_DOOR))).toEqual([]);
    /* an exception that is over leaves the list */
    expect(Object.keys(OWN_DOOR).filter((p) => !found.includes(p))).toEqual([]);
  });

  it("the check sees the ways it was written before", () => {
    expect(changes('fetch(url, { method: "POST", body: JSON.stringify({ a: f(1) }) })')).toBe(true);
    expect(changes("await fetch(path, {\n method,\n })")).toBe(true);
    expect(changes('navigator.sendBeacon("/api/x")')).toBe(true);
    expect(changes('fetch("/api/x", { cache: "no-store" }); const o = { method: "POST" }')).toBe(false);
  });

  it("no form makes its own request key", () => {
    expect([...files("components"), ...files("app").filter((p) => !isRoute(p))].filter((p) => /\brequestKey\b|\buseCreateOnce\b/.test(code(p)))).toEqual([]);
  });

  it("every route that changes something is done once per key, or says why it need not be", () => {
    const found: string[] = [];
    for (const p of files("app").filter(isRoute)) {
      const text = code(p);
      for (const m of text.matchAll(/export (?:const|async function|function) (POST|PUT|PATCH|DELETE)\b([^\n]*)/g)) {
        if (/\b(merchantRoute|documentsRoute|staffRoute)\(/.test(m[2])) continue;
        /* its own part of the file, up to the next route in it */
        const rest = text.slice(m.index + 1);
        const end = rest.search(/\nexport (?:const|async function|function) (?:GET|POST|PUT|PATCH|DELETE)\b/);
        if (/\bonceByKey\(/.test(end < 0 ? rest : rest.slice(0, end))) continue;
        found.push(`${m[1]} ${p.replace(/^app\/api\//, "").replace(/\/route\.tsx?$/, "")}`);
      }
    }
    expect(found.filter((r) => !ONCE_BY_ITSELF.includes(r))).toEqual([]);
    expect(ONCE_BY_ITSELF.filter((r) => !found.includes(r))).toEqual([]);
  });
});
