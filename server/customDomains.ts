import { isIP } from "node:net";
import { Resolver } from "node:dns/promises";
import { DEFAULT_DOMAIN_IP, DEFAULT_DOMAIN_TARGET, domainHosts, isRootDomain, type DomainError, type DomainInfo, type DomainState, type WwwState } from "@/components/customDomain";
import { db } from "./db";

/* «اربط نطاقك الخاص» / "Connect your own domain" (owner, 16 Dec 2026): a store's own domain, kept in store_domains
   (server/schema.ts), claimed and checked from the Store link page (components/CustomDomainCard.tsx, app/api/shop/domain).

   The main case is a root domain, example.com: its A record (Name "@") names Bastah's server address (CUSTOM_DOMAIN_IP;
   AAAA for CUSTOM_DOMAIN_IPV6 when set) and its www name has a CNAME naming Bastah's target (CUSTOM_DOMAIN_TARGET). A
   sub-name (shop.example.com) has one CNAME naming the target, as before.

   The check only asks DNS (never opens the domain over HTTP, so a merchant can't make Bastah's server visit an address
   of his choosing). A name passes when its CNAME names the target, or, with no CNAME, when every address it has (A and
   AAAA) is Bastah's: CUSTOM_DOMAIN_IP / CUSTOM_DOMAIN_IPV6, or the target's own addresses (what a DNS host that
   "flattens" a CNAME at the root answers: Cloudflare, ALIAS/ANAME records). A root domain is verified (its own record is
   right) once "@" passes, and "found" once www passes too.

   What is left for the server's own setup (docs/ON-LAUNCH.md "Custom domains", Zaid): a certificate for each verified
   domain's hosts (root and www) and serving the store when a visitor opens it. The hooks for that are at the end of this
   file: domainsToCertify (what needs a certificate), setDomainActive (the domain works now: «يعمل» on his page) and
   storeForHost (which store a visitor's Host header opens, and that www is sent to the root). Nothing in the app calls
   them yet. */

const plain = (x: string) => x.toLowerCase().replace(/\.$/, "");

/** The address every CNAME record names (www and sub-names): CUSTOM_DOMAIN_TARGET on the server, else the placeholder */
export function domainTarget(): string {
  const v = (process.env.CUSTOM_DOMAIN_TARGET ?? "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/[/.]+$/, "");
  return /^[a-z0-9.-]{4,253}$/.test(v) && v.includes(".") ? v : DEFAULT_DOMAIN_TARGET;
}

/* an address in one written form ("2001:DB8::0:1" and "2001:db8::1" are the same), or null when it is not one */
function sameIp(x: string, family: 4 | 6): string | null {
  const v = x.trim().replace(/^\[|\]$/g, "");
  if (isIP(v) !== family) return null;
  if (family === 4) return v;
  try {
    return new URL(`http://[${v}]/`).hostname.replace(/^\[|\]$/g, "");
  } catch {
    return null;
  }
}
const ipList = (raw: string | undefined, family: 4 | 6) =>
  [...new Set((raw ?? "").split(/[\s,]+/).map((x) => sameIp(x, family)).filter((x): x is string => !!x))];

/** Bastah's server addresses a root domain's A (and AAAA) records name: CUSTOM_DOMAIN_IP and CUSTOM_DOMAIN_IPV6 on the
    server (one or more, comma-separated). `set` false: CUSTOM_DOMAIN_IP is not set yet, and the page shows the
    placeholder DEFAULT_DOMAIN_IP (which never passes a check). No IPv6: no AAAA record is asked for. */
export function domainAddresses(): { v4: string[]; v6: string[]; set: boolean } {
  const v4 = ipList(process.env.CUSTOM_DOMAIN_IP, 4);
  return { v4: v4.length ? v4 : [DEFAULT_DOMAIN_IP], v6: ipList(process.env.CUSTOM_DOMAIN_IPV6, 6), set: v4.length > 0 };
}

/* found: the name points at Bastah; none: no record at that name yet (or the name doesn't exist); elsewhere: its CNAME
   names another address; other-server: no CNAME, but addresses that are not Bastah's; unknown: DNS did not answer in
   time or failed, so nothing is known (the saved state stays as it was) */
type Look = { kind: "found" } | { kind: "none" } | { kind: "elsewhere"; to: string } | { kind: "other-server" } | { kind: "unknown" };

/* the longest a whole check may take (all its names together), and each DNS question */
const CHECK_MS = 6_000;
const ASK_MS = 2_500;

const codeOf = (e: unknown) => (e as { code?: string })?.code ?? "";
/* the name has no such record (ENODATA) or does not exist at all (ENOTFOUND, NXDOMAIN): a real answer, not a failure */
const noRecord = (e: unknown) => codeOf(e) === "ENODATA" || codeOf(e) === "ENOTFOUND";

/** Asks DNS where each of `hosts` points (the system's resolvers, a few seconds at most for all of them) */
export async function lookUp(hosts: string[], target = domainTarget()): Promise<Look[]> {
  const r = new Resolver({ timeout: ASK_MS, tries: 2 });
  const { v4, v6, set } = domainAddresses();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<Look[]>((ok) => {
    timer = setTimeout(() => {
      r.cancel();
      ok(hosts.map(() => ({ kind: "unknown" })));
    }, CHECK_MS);
  });
  /* the addresses that count as Bastah's: the configured ones (never the placeholder); only with none configured, the
     target's own, asked once (behind a proxy those are shared with other sites, so a configured address replaces them) */
  const ours = Promise.all([
    set ? ([] as string[]) : r.resolve4(target).catch(() => [] as string[]),
    set ? ([] as string[]) : r.resolve6(target).catch(() => [] as string[]),
  ]).then(([t4, t6]) => ({
    v4: new Set([...(set ? v4 : []), ...t4]),
    v6: new Set([...v6, ...t6.map((x) => sameIp(x, 6) ?? x)]),
  }));
  const ask = async (host: string): Promise<Look> => {
    try {
      const names = (await r.resolveCname(host)).map(plain);
      if (names.includes(target)) return { kind: "found" };
      if (!names[0]) return { kind: "none" };
      /* a CNAME to another of his names that ends at Bastah's own server address (www → @, GoDaddy's default, once @
         has its A record): the same as naming that address. Only the configured addresses count here, never the
         target's (behind a proxy those are shared with other sites). */
      if (set) {
        const [chain4, chain6] = await Promise.all([r.resolve4(host).catch(() => [] as string[]), r.resolve6(host).catch(() => [] as string[])]);
        if (chain4.length && chain4.every((ip) => v4.includes(ip)) && chain6.every((ip) => v6.includes(sameIp(ip, 6) ?? ip))) return { kind: "found" };
      }
      return { kind: "elsewhere", to: names[0].replace(/[^a-z0-9.-]/g, "").slice(0, 253) };
    } catch (e) {
      if (codeOf(e) === "ENOTFOUND") return { kind: "none" };
      if (codeOf(e) !== "ENODATA") return { kind: "unknown" };
    }
    /* no CNAME at the name: an A record (the root's own way), or a flattened CNAME, answers with addresses only. Every
       address must be Bastah's: a leftover one (a registrar's parking page) would send some visitors elsewhere. */
    try {
      const [mine4, mine6, ok] = await Promise.all([
        r.resolve4(host).catch((e) => (noRecord(e) ? ([] as string[]) : Promise.reject(e))),
        r.resolve6(host).catch((e) => (noRecord(e) ? ([] as string[]) : Promise.reject(e))),
        ours,
      ]);
      if (!mine4.length && !mine6.length) return { kind: "none" };
      const good = mine4.every((ip) => ok.v4.has(ip)) && mine6.every((ip) => ok.v6.has(sameIp(ip, 6) ?? ip));
      /* an AAAA record alone (no A) can't serve visitors without IPv6: not done yet */
      if (good && !mine4.length) return { kind: "none" };
      return good ? { kind: "found" } : { kind: "other-server" };
    } catch {
      return { kind: "unknown" };
    }
  };
  try {
    return await Promise.race([Promise.all(hosts.map(ask)), late]);
  } finally {
    clearTimeout(timer);
  }
}

type Row = {
  domain: string;
  status: DomainState;
  problem: DomainError | null;
  points_to: string | null;
  checked_at: Date | null;
  verified_at: Date | null;
  www_state: WwwState | null;
  www_points_to: string | null;
};

const infoOf = (r: Row): DomainInfo => ({
  domain: r.domain,
  status: r.status,
  problem: r.problem,
  pointsTo: r.points_to,
  checkedAt: r.checked_at ? new Date(r.checked_at).toISOString() : null,
  verifiedAt: r.verified_at ? new Date(r.verified_at).toISOString() : null,
  www: r.www_state,
  wwwPointsTo: r.www_points_to,
});

/** The store's domain and where it stands, or null when it has none */
export async function domainInfo(accountId: string): Promise<DomainInfo | null> {
  const { rows } = await (await db()).query<Row>(
    `SELECT domain, status, problem, points_to, checked_at, verified_at, www_state, www_points_to FROM store_domains WHERE account_id = $1`,
    [accountId],
  );
  return rows[0] ? infoOf(rows[0]) : null;
}

/** Another store has this domain verified: it is that store's (first verified wins) */
async function takenByOther(domain: string, accountId: string): Promise<boolean> {
  const { rowCount } = await (await db()).query(`SELECT 1 FROM store_domains WHERE domain = $1 AND verified_at IS NOT NULL AND account_id <> $2`, [domain, accountId]);
  return (rowCount ?? 0) > 0;
}

/** Keeps `domain` (as cleanDomain gives it: a root without www, or a sub-name) as the store's, in place of any it had;
    the same one again changes nothing. "taken" when another store already has it verified. */
export async function claimDomain(accountId: string, domain: string): Promise<"ok" | "taken"> {
  if (await takenByOther(domain, accountId)) return "taken";
  await (await db()).query(
    `INSERT INTO store_domains (account_id, domain) VALUES ($1, $2)
     ON CONFLICT (account_id) DO UPDATE SET domain = EXCLUDED.domain, status = 'pending', problem = NULL, points_to = NULL,
            checked_at = NULL, verified_at = NULL, www_state = NULL, www_points_to = NULL, created_at = now()
      WHERE store_domains.domain <> EXCLUDED.domain`,
    [accountId, domain],
  );
  return "ok";
}

/** Forgets the store's domain */
export async function removeDomain(accountId: string): Promise<void> {
  await (await db()).query(`DELETE FROM store_domains WHERE account_id = $1`, [accountId]);
}

/** Checks the store's domain with DNS now and keeps what was found. `checked`: false when DNS could not answer (the saved
    state is sent back unchanged). null: the store has no domain. A root domain is checked at "@" and at www together. */
export async function checkDomain(accountId: string): Promise<{ info: DomainInfo; checked: boolean } | null> {
  const pool = await db();
  const before = await domainInfo(accountId);
  if (!before) return null;
  const root = isRootDomain(before.domain);
  const [look, wwwLook] = await lookUp(domainHosts(before.domain));
  if (look.kind === "unknown" || (root && wwwLook?.kind === "unknown")) return { info: before, checked: false };
  const www: WwwState | null = root && wwwLook && wwwLook.kind !== "unknown" ? wwwLook.kind : null;
  const wwwTo = wwwLook?.kind === "elsewhere" ? wwwLook.to : null;
  /* every change is only for the domain that was checked: one changed or removed meanwhile is left alone */
  const set = (sql: string, v: unknown[] = []) =>
    pool.query(
      `UPDATE store_domains SET ${sql}, www_state = $3, www_points_to = $4, checked_at = now() WHERE account_id = $1 AND domain = $2`,
      [accountId, before.domain, www, wwwTo, ...v],
    );
  if (look.kind === "found") {
    /* the domain's own record is right; a root domain is ready ("found") only once its www name is too */
    const status: DomainState = !root || www === "found" ? "found" : www === "none" ? "pending" : "error";
    const problem: DomainError | null = status === "error" ? "www" : null;
    if (await takenByOther(before.domain, accountId)) await set(`status = 'error', problem = 'taken', points_to = NULL, verified_at = NULL`);
    else {
      try {
        /* a working domain stays working while its records are right */
        await set(`status = $5, problem = $6, points_to = NULL, verified_at = COALESCE(verified_at, now())`, [
          status === "found" && before.status === "active" ? "active" : status,
          problem,
        ]);
      } catch (e) {
        /* another store's check verified it a moment before (the unique index): it is that store's */
        if (codeOf(e) !== "23505") throw e;
        await set(`status = 'error', problem = 'taken', points_to = NULL, verified_at = NULL`);
      }
    }
  } else if (look.kind === "none") {
    await set(`status = 'pending', problem = NULL, points_to = NULL, verified_at = NULL`);
  } else if (look.kind === "elsewhere") {
    await set(`status = 'error', problem = 'elsewhere', points_to = $5, verified_at = NULL`, [look.to]);
  } else {
    await set(`status = 'error', problem = 'other-server', points_to = NULL, verified_at = NULL`);
  }
  return { info: (await domainInfo(accountId)) ?? before, checked: true };
}

/* ---------- hooks for the server's own setup (docs/ON-LAUNCH.md "Custom domains"): not called by the app yet ---------- */

/** The verified domains still waiting for their certificate (status "found"): what a job creates custom hostnames for
    (Cloudflare for SaaS or the like). `hosts`: every name that needs one, a root domain and its www name, or a sub-name. */
export async function domainsToCertify(): Promise<{ accountId: string; domain: string; hosts: string[]; verifiedAt: string }[]> {
  const { rows } = await (await db()).query(`SELECT account_id, domain, verified_at FROM store_domains WHERE status = 'found' AND verified_at IS NOT NULL ORDER BY verified_at`);
  return rows.map((r) => ({ accountId: String(r.account_id), domain: r.domain as string, hosts: domainHosts(r.domain as string), verifiedAt: new Date(r.verified_at).toISOString() }));
}

/* the kept domain for a host name: www.example.com is kept as example.com */
const keptDomain = (host: string) => (host.startsWith("www.") && isRootDomain(host.slice(4)) ? host.slice(4) : host);

/** The domain works (its certificate is ready for all its hosts and it is served): «يعمل» / "Working" on his page.
    `false` puts it back to "found". Only a verified domain can be made active. True when a row changed. */
export async function setDomainActive(domain: string, active: boolean): Promise<boolean> {
  const d = keptDomain(plain(domain));
  const { rowCount } = await (await db()).query(
    active
      ? `UPDATE store_domains SET status = 'active', problem = NULL WHERE domain = $1 AND verified_at IS NOT NULL AND status IN ('found', 'active')`
      : `UPDATE store_domains SET status = 'found' WHERE domain = $1 AND status = 'active'`,
    [d],
  );
  return (rowCount ?? 0) > 0;
}

/** The store a visitor's Host header opens (port and a final dot let go), or null when it is no store's working domain
    (not active, not verified, or its store suspended). `slug`: the store's link name. `host`: the host the store is
    served at; when it differs from the visitor's (he opened www.example.com of a root domain), send him there with a
    301 (the root is served, www is sent to it). For middleware.ts, through a small internal route like
    app/api/store-exists (middleware can't reach the database itself). */
export async function storeForHost(hostHeader: string): Promise<{ slug: string; host: string } | null> {
  const host = plain(hostHeader.trim().replace(/:\d+$/, ""));
  if (!/^[a-z0-9.-]{4,253}$/.test(host)) return null;
  const kept = keptDomain(host);
  const { rows } = await (await db()).query(
    `SELECT s.slug, d.domain FROM store_domains d JOIN shops s ON s.account_id = d.account_id
      WHERE d.domain = ANY($1::text[]) AND d.status = 'active' AND d.verified_at IS NOT NULL AND s.status = 'active' AND s.slug IS NOT NULL AND s.slug <> ''`,
    [[...new Set([host, kept])]],
  );
  /* the exact host first (a sub-name that happens to start with www.), then the root it belongs to */
  const row = rows.find((r) => r.domain === host) ?? rows.find((r) => r.domain === kept);
  return row ? { slug: row.slug as string, host: row.domain as string } : null;
}
