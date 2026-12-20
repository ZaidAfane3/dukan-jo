import { SITE_HOST } from "./siteAddress";

/* «اربط نطاقك الخاص» / "Connect your own domain" (owner, 15-16 Dec 2026; components/CustomDomainCard.tsx,
   app/api/shop/domain, server/customDomains.ts). A merchant who already owns a domain connects it to Bastah, as on Salla,
   Zid or Shopify; buying a domain inside Bastah (Name.com) comes later.

   The main case is his root domain, example.com (owner, 16 Dec 2026): an A record (Name "@") naming Bastah's server
   address (CUSTOM_DOMAIN_IP, and AAAA for CUSTOM_DOMAIN_IPV6 when set) plus a CNAME record for www naming
   CUSTOM_DOMAIN_TARGET. Both example.com and www.example.com open the store: the root is served and www.example.com
   is sent to it (301). One row keeps the root; www is worked out from it (domainHosts), so typing www.example.com
   connects example.com. A sub-name (shop.example.com) still works on its own with one CNAME record.

   The rules here are the same on the page and on the server: what a domain he types must look like, how its DNS record
   is written, and the states it goes through. Nothing here reads the network. */

/** The address every CNAME record names (a root domain's www, or a sub-name), until the server says otherwise: the server reads
    CUSTOM_DOMAIN_TARGET (server/customDomains.ts domainTarget) and sends it to the page. A placeholder until whoever runs
    the server sets it up (docs/ON-LAUNCH.md "Custom domains"). */
export const DEFAULT_DOMAIN_TARGET = "stores.bastah.store";

/** Bastah's server address (IPv4) that a root domain's A record names, until the server says otherwise: the server reads
    CUSTOM_DOMAIN_IP (server/customDomains.ts domainAddresses). 192.0.2.1 is an address kept for documentation (RFC
    5737), never anyone's server: a placeholder until whoever runs the server sets it (docs/ON-LAUNCH.md "Custom domains"). */
export const DEFAULT_DOMAIN_IP = "192.0.2.1";

/** pending: no record found yet; found: the record points at Bastah, the certificate waits for the server (infra);
    active: the domain opens the store (set only by the server's own setup, never by a check); error: see DomainProblem */
export const DOMAIN_STATES = ["pending", "found", "active", "error"] as const;
export type DomainState = (typeof DOMAIN_STATES)[number];

/** What is wrong with a domain in the "error" state: its CNAME names another address (elsewhere), it has an address
    record (A or AAAA) of another server (other-server), another store connected it first (taken), or, for a root domain
    whose own records are right, its www name is wrong (www: wwwState says how) */
export const DOMAIN_ERRORS = ["elsewhere", "other-server", "taken", "www"] as const;
export type DomainError = (typeof DOMAIN_ERRORS)[number];

/** Where a root domain's www name stands at the last check (null for a sub-name): its CNAME names Bastah's target or its
    addresses are Bastah's (found), nothing there yet (none), a CNAME to another address (elsewhere), another server's
    address (other-server) */
export const WWW_STATES = ["found", "none", "elsewhere", "other-server"] as const;
export type WwwState = (typeof WWW_STATES)[number];

/** Why a typed domain can't be used: nothing typed, not a domain's shape (a path, a port, spaces, symbols, or only an
    ending like com.jo), too long, one of Bastah's own addresses, or a name kept for tests and private networks (.local,
    .test, example.com) */
export type DomainProblem = "empty" | "shape" | "long" | "ours" | "reserved";

/* the second-level endings sold like a top-level one (example.com.jo, example.co.uk): with them, the root domain has
   three parts. Not the whole public suffix list: the ones merchants in the region are likely to have. */
const SECOND_LEVEL = new Set(["com", "net", "org", "edu", "gov", "co", "ac", "sch", "name", "info", "biz", "ltd", "plc", "me", "mil"]);
/* endings that never reach Bastah from the internet, or are kept for examples (RFC 2606, 6761, 6762) */
const RESERVED_ENDINGS = ["localhost", "local", "internal", "test", "invalid", "example", "onion", "arpa", "lan", "home", "corp"];
const RESERVED_ROOTS = ["example.com", "example.net", "example.org"];
/* Bastah's own addresses: the site's (components/siteAddress.ts), its final domain and the demo's */
const OURS = ["bastah.co", "bastah.store", "afaneh.dev", "dukkan.store"];

const LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

/** How many parts the domain's root has (2 for example.com, 3 for example.com.jo) */
function rootParts(labels: string[]): number {
  const n = labels.length;
  return n >= 3 && labels[n - 1].length === 2 && SECOND_LEVEL.has(labels[n - 2]) ? 3 : 2;
}

/** True for a root domain (example.com, example.com.jo), false for a name under one (shop.example.com) */
export function isRootDomain(host: string): boolean {
  const labels = host.split(".");
  return labels.length === rootParts(labels);
}

/** The host names one kept domain opens the store at: a root domain and its www name (the root first: it is the one
    served, www is sent to it), or a sub-name alone */
export function domainHosts(domain: string): string[] {
  return isRootDomain(domain) ? [domain, `www.${domain}`] : [domain];
}

/** A typed domain made into the form it is kept in (lower case, Arabic and other letters as punycode, "xn--..."), or why
    it can't be used. "https://" in front and a "/" or "." at the end are let go (pasted from a browser); anything else
    that is not a host name is refused, never guessed. www.example.com is kept as example.com (its www name comes with
    it, domainHosts). `target`: the CNAME target, which is Bastah's own too. */
export function cleanDomain(raw: unknown, target = DEFAULT_DOMAIN_TARGET): { ok: true; host: string } | { ok: false; why: DomainProblem } {
  if (typeof raw !== "string") return { ok: false, why: "empty" };
  let s = raw.trim().toLowerCase();
  if (s.length > 300) return { ok: false, why: "long" };
  s = s.replace(/^https?:\/\//, "").replace(/\/$/, "").replace(/\.$/, "");
  if (!s) return { ok: false, why: "empty" };
  /* a path, a port, a sign-in part, a query, spaces or a backslash: not a host name */
  if (/[\/\\?#@:\s%*_]/.test(s)) return { ok: false, why: "shape" };
  let host: string;
  try {
    /* the browser's and Node's own rules turn Arabic (or any) letters into punycode, the form DNS uses */
    host = new URL(`http://${s}`).hostname;
  } catch {
    return { ok: false, why: "shape" };
  }
  host = host.replace(/\.$/, "");
  if (host.length > 253) return { ok: false, why: "long" };
  let labels = host.split(".");
  /* www in front of a root domain: the root is what is kept, and www comes with it */
  if (labels.length > 2 && labels[0] === "www" && labels.length - 1 === rootParts(labels.slice(1))) {
    labels = labels.slice(1);
    host = labels.join(".");
  }
  if (labels.length < 2 || labels.some((l) => !LABEL.test(l))) return { ok: false, why: labels.some((l) => l.length > 63) ? "long" : "shape" };
  const tld = labels[labels.length - 1];
  /* the ending is letters (or punycode), never a number: an IP address is not a domain */
  if (!/^(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59})$/.test(tld)) return { ok: false, why: "shape" };
  if (RESERVED_ENDINGS.includes(tld) || RESERVED_ROOTS.some((r) => host === r || host.endsWith(`.${r}`))) return { ok: false, why: "reserved" };
  const own = [...OURS, SITE_HOST.replace(/:\d+$/, ""), target].map((d) => d.toLowerCase().replace(/\.$/, "")).filter(Boolean);
  if (own.some((d) => host === d || host.endsWith(`.${d}`))) return { ok: false, why: "ours" };
  /* only an ending, with no name of his own in front (com.jo, co.uk): nobody's domain */
  if (labels.length === 2 && labels[1].length === 2 && SECOND_LEVEL.has(labels[0])) return { ok: false, why: "shape" };
  return { ok: true, host };
}

/** The record's "Name" (also called Host) as registrars ask for it: the part before his root domain ("shop" for
    shop.example.com, "" for example.com itself, which registrars write "@"), and the root domain itself */
export function recordName(host: string): { name: string; root: string } {
  const labels = host.split(".");
  const r = rootParts(labels);
  return { name: labels.slice(0, labels.length - r).join("."), root: labels.slice(-r).join(".") };
}

/** A punycode domain as people read it (xn--mgbh0fb.com as مثال.com), for showing only: what is kept and sent is the
    punycode one */
export function domainForPeople(host: string): string {
  if (!host.includes("xn--")) return host;
  try {
    /* the URL API only goes one way; the labels are shown as they are when the browser can't turn them back */
    return host
      .split(".")
      .map((l) => (l.startsWith("xn--") ? decodePunycode(l.slice(4)) ?? l : l))
      .join(".");
  } catch {
    return host;
  }
}

/* RFC 3492 decoding, for showing a punycode label in its own letters (there is no built-in for this side in browsers) */
function decodePunycode(input: string): string | null {
  const base = 36, tMin = 1, tMax = 26, skew = 38, damp = 700;
  const out: number[] = [];
  let n = 128, i = 0, bias = 72;
  const d = input.lastIndexOf("-");
  for (let j = 0; j < Math.max(d, 0); j++) out.push(input.charCodeAt(j));
  const adapt = (delta: number, points: number, first: boolean) => {
    delta = first ? Math.floor(delta / damp) : delta >> 1;
    delta += Math.floor(delta / points);
    let k = 0;
    while (delta > ((base - tMin) * tMax) >> 1) {
      delta = Math.floor(delta / (base - tMin));
      k += base;
    }
    return k + Math.floor(((base - tMin + 1) * delta) / (delta + skew));
  };
  for (let p = d > 0 ? d + 1 : 0; p < input.length; ) {
    const old = i;
    for (let w = 1, k = base; ; k += base) {
      if (p >= input.length) return null;
      const c = input.charCodeAt(p++);
      const digit = c - 48 < 10 ? c - 22 : c - 65 < 26 ? c - 65 : c - 97 < 26 ? c - 97 : base;
      if (digit >= base) return null;
      i += digit * w;
      const t = k <= bias ? tMin : k >= bias + tMax ? tMax : k - bias;
      if (digit < t) break;
      w *= base - t;
      if (w > 1e9) return null;
    }
    bias = adapt(i - old, out.length + 1, old === 0);
    n += Math.floor(i / (out.length + 1));
    i %= out.length + 1;
    if (n > 0x10ffff) return null;
    out.splice(i++, 0, n);
  }
  return String.fromCodePoint(...out);
}

/** What a page holds about his domain (GET /api/shop/domain): none connected, or the domain and where it stands */
export type DomainInfo = {
  domain: string;
  status: DomainState;
  problem: DomainError | null;
  /* what his record points at instead, with "elsewhere" (a host name, shown to him so he can fix it) */
  pointsTo: string | null;
  checkedAt: string | null;
  /* when a check found the domain's own record pointing at Bastah (for a root domain: its A record(s)) */
  verifiedAt: string | null;
  /* a root domain's www name at the last check (null for a sub-name, or not checked yet), and what its CNAME names
     instead with "elsewhere" */
  www: WwwState | null;
  wwwPointsTo: string | null;
};
