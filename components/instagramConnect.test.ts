/* The platform tour links nothing (round 9, 17 Dec 2026): "Connect with Instagram" was a live link in the tour, so a
   merchant signed in on this browser linked his REAL Instagram account from the tour (the link carries his real session),
   and a guest was told his session ended. Every other server call of the dashboard goes through fetch, which the tour
   stops (merchantApi.ts onServer, notifications.ts serverMode); a plain link or form is the one way around that. */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { connectButton, connectCopy, connectReturn, RETURN_COOKIE } from "./instagramConnect";

describe("Connect with Instagram", () => {
  it("a plan without the import comes back with its own words, not the general error", () => {
    vi.stubGlobal("window", { location: { href: "https://x.test/products?instagram=plan" }, history: { state: null, replaceState: () => {} } });
    vi.stubGlobal("document", { cookie: `${RETURN_COOKIE}=plan` });
    try {
      expect(connectReturn()).toBe("plan");
    } finally {
      vi.unstubAllGlobals();
    }
    for (const lang of ["ar", "en"] as const) expect(connectCopy[lang].errors.plan).not.toBe(connectCopy[lang].errors.error);
  });
  it("is switched off in the tour, signed in or not, whatever the server says", () => {
    expect(connectButton({ tour: true, guest: false, signedIn: false, login: true })).toBe("tour");
    expect(connectButton({ tour: true, guest: true, signedIn: false, login: false })).toBe("tour");
    expect(connectButton({ tour: true, guest: false, signedIn: true, login: true })).toBe("tour");
  });
  it("is a live link for a signed-in merchant when the server has Meta's settings, and in guest mode", () => {
    expect(connectButton({ tour: false, guest: false, signedIn: true, login: true })).toBe("live");
    expect(connectButton({ tour: false, guest: true, signedIn: false, login: false })).toBe("live");
  });
  it("is switched off, saying why, when the server has no Meta settings", () => {
    expect(connectButton({ tour: false, guest: false, signedIn: true, login: false })).toBe("not-ready");
  });
});

/* every page and component the merchant (or the tour) can open: not the API itself, not Diwan (staff only) */
const root = path.resolve(__dirname, "..");
const skip = (rel: string) => /^(app[\\/]api|app[\\/]diwan|components[\\/]diwan)([\\/]|$)/.test(rel) || /node_modules|\.next/.test(rel);
function files(dir: string, out: string[] = []): string[] {
  for (const e of readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const rel = path.join(dir, e.name);
    if (skip(rel)) continue;
    if (e.isDirectory()) files(rel, out);
    else if (/\.(tsx|ts)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name)) out.push(rel);
  }
  return out;
}

describe("plain links and forms to a server route", () => {
  it("only Connect with Instagram opens one, and only through connectButton", () => {
    const found: string[] = [];
    for (const rel of [...files("app"), ...files("components")]) {
      const src = readFileSync(path.join(root, rel), "utf8");
      const attrs = src.matchAll(/\b(?:href|action|formAction)=("[^"\n]*"|\{[^}\n]*\})/g);
      const navs = src.matchAll(/(?:window\.open\(|location\.(?:href\s*=|assign\(|replace\())([^;\n]*)/g);
      for (const m of [...attrs, ...navs]) if (/\/api\/|CONNECT_PATH/.test(m[1])) found.push(`${rel.replace(/\\/g, "/")}: ${m[0]}`);
    }
    expect(found).toEqual(["components/InstagramImport.tsx: href={CONNECT_PATH}"]);
    const ig = readFileSync(path.join(root, "components/InstagramImport.tsx"), "utf8");
    expect(ig).toMatch(/connectButton\(\{ tour: demoActive\(\)/);
    expect(ig).toMatch(/connect === "live" \? \(/);
  });
});
