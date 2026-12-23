/* Opens every page of the site in real Chrome, on a small phone, a phone, a tablet and a computer, in Arabic and English,
   presses what opens something on it, and measures what is on screen (scripts/layout/probe.mjs says what is a problem).
   It ends with a list of what is wrong and fails when there is any.

   Run:  DATABASE_URL=postgres://postgres@127.0.0.1:5432/bastah_layout_test npm run check:layout
   The database is made by the check itself, on this computer, with a name that ends in _test; it is emptied on each run,
   and one the check did not make is refused. DATABASE_URL is read from the environment only, never from .env.local.

   It opens at most 6 tabs at a time in one Chrome, and waits while the computer has under 6 GB of memory free.

   Options (after --):
             --only=/orders,/wallet only the pages whose address holds one of these
             --width=390  --lang=ar only these
             --built                the build of the last run (.next-layout) as it is
             --open-only            the pages as they open, no buttons pressed (a quick look)
             --shots=<folder>       a picture of every state with a problem
             --tabs=3               how many tabs at a time (6 at most)
   The pages, what is allowed and why: scripts/layout/pages.mjs. The sample data: scripts/layout/seed.mjs. */
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { startChrome } from "./layout/chrome.mjs";
import { loader } from "./layout/load.mjs";
import { NEVER_PRESS, PAGES, RIGHT_AS_IT_IS } from "./layout/pages.mjs";
import { installProbe } from "./layout/probe.mjs";
import { freshDatabase, seed } from "./layout/seed.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIST = ".next-layout";
const args = process.argv.slice(2);
const opt = (k) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const only = (opt("only") ?? "").split(",").filter(Boolean);
const WIDTHS = [390, 320, 1440, 768].filter((w) => !opt("width") || opt("width").split(",").includes(String(w)));
const LANGS = ["ar", "en"].filter((l) => !opt("lang") || opt("lang") === l);
const SHOTS = opt("shots");
const OPEN_ONLY = args.includes("--open-only");
const TABS = Math.min(6, Number(opt("tabs")) || Math.max(2, Math.floor(os.availableParallelism() / 2)));
const ROOM = 6 * 1024 ** 3;
const started = Date.now();
const PROF = {};
const secs = () => `${Math.round((Date.now() - started) / 1000)}s`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const freePort = () => new Promise((ok) => { const s = net.createServer().listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => ok(port)); }); });

/* ---------------- the site, on its own build, database and key ---------------- */

const address = process.env.DATABASE_URL ?? "";
if (!address) stop("Give DATABASE_URL, a database on this computer whose name ends in _test (this check makes it).");
process.env.DUKKAN_DATA_KEY = randomBytes(32).toString("base64");
process.env.NODE_ENV = "production";
/* nothing leaves this computer: no emails, messages or outside accounts, whatever .env.local holds */
const quietEnv = Object.fromEntries(["RESEND_API_KEY", "WHATSAPP_TOKEN", "WHATSAPP_PHONE_ID", "META_APP_ID", "META_APP_SECRET", "META_LOGIN_CONFIG_ID", "CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ZONE_ID", "DIWAN_SETUP_KEY"].map((k) => [k, ""]));
Object.assign(process.env, quietEnv);

function stop(why) {
  console.error(`check:layout: ${why}`);
  process.exit(2);
}
const next = path.join(ROOT, "node_modules/next/dist/bin/next");
const run = (argv, env) => spawn(process.execPath, [next, ...argv], { cwd: ROOT, env: { ...process.env, NEXT_DIST_DIR: DIST, ...env }, stdio: ["ignore", "pipe", "pipe"] });

async function build() {
  if (args.includes("--built") && existsSync(path.join(ROOT, DIST, "BUILD_ID"))) return;
  /* Next writes the build folder's name into these two files: put back as they were */
  const kept = ["tsconfig.json", "next-env.d.ts"].map((f) => path.join(ROOT, f)).filter(existsSync).map((f) => [f, readFileSync(f)]);
  const child = run(["build"], { SKIP_CHECKS: "1" });
  let said = "";
  child.stdout.on("data", (d) => (said += d));
  child.stderr.on("data", (d) => (said += d));
  const code = await new Promise((r) => child.on("close", r));
  for (const [f, was] of kept) if (!readFileSync(f).equals(was)) writeFileSync(f, was);
  if (code) stop(`the site did not build:\n${said.slice(-3000)}`);
}

let server, base, data;
let chrome;
async function up() {
  try {
    await freshDatabase(address, ROOT);
  } catch (e) {
    stop(e.message);
  }
  [data] = await Promise.all([seed(loader(ROOT)), build()]);
  console.log(`built and filled with sample data (${secs()})`);
  const port = Number(process.env.LAYOUT_PORT) || (await freePort());
  base = `http://127.0.0.1:${port}`;
  server = run(["start", "-H", "127.0.0.1", "-p", String(port)], { PORT: String(port) });
  let said = "";
  for (const s of [server.stdout, server.stderr]) s.on("data", (d) => (said = (said + d).slice(-4000)));
  for (let i = 0; i < 100; i++) {
    if (server.exitCode !== null) stop(`the site did not start:\n${said}`);
    if (await fetch(`${base}/api/health`).then((r) => r.ok, () => false)) break;
    await sleep(200);
  }
  chrome = await startChrome(Number(process.env.LAYOUT_CHROME_PORT) || (await freePort()));
}

/* ---------------- one page ---------------- */

const PHONE = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36";
const COMPUTER = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";
const found = new Map();
const lost = [];
const times = [];
const used = new Set();
let looked = 0;

function note(job, width, state, issue) {
  const allowed = RIGHT_AS_IT_IS.find((a) => a.kind === issue.kind && (!a.page || job.page.at.startsWith(a.page)) && a.at.test(`${issue.what} ${issue.at}`));
  if (allowed) return void used.add(allowed);
  const key = `${issue.kind}|${issue.at}|${issue.what.replace(/\d+/g, "#").replace(/«[^»]*»/, issue.kind === "covered" || issue.kind === "off" ? "$&" : "«»")}`;
  const f = found.get(key) ?? { ...issue, pages: new Map(), n: 0 };
  f.n++;
  const at = `${job.page.at}${job.page.who === "fresh" ? " (new store)" : ""}${state ? ` > ${state}` : ""}`;
  if (!f.pages.has(at)) f.pages.set(at, new Set());
  f.pages.get(at).add(`${job.lang} ${width}`);
  found.set(key, f);
  return f.n === 1;
}

const turn = {};
/** A worker's tab for one kind of visitor in one language */
async function openTab(who, lang, number, opened) {
  const people = data.people[who] ?? [{}];
  const me = people[(turn[who] = (turn[who] ?? -1) + 1) % people.length];
  const t = { errors: [], live: true, tired: false };
  t.tab = await chrome.tab((method, p) => {
    if (method === "Runtime.exceptionThrown") t.errors.push((p.exceptionDetails.exception?.description ?? p.exceptionDetails.text).split("\n").slice(0, 2).join(" "));
    else if (method === "Runtime.consoleAPICalled" && p.type === "error") t.errors.push(p.args.map((a) => a.value ?? a.description ?? "").join(" ").split("\n")[0].slice(0, 220));
    else if (method === "Log.entryAdded" && p.entry.level === "error" && p.entry.source === "network" && p.entry.url?.startsWith(base) && !t.refused.has(p.entry.url)) t.errors.push(`${p.entry.text} ${p.entry.url.slice(base.length)}`);
    /* this visitor has asked for more than one person may in ten minutes: the page is opened again as another one */
    else if (method === "Network.responseReceived" && p.response.status === 429) t.tired = true;
    else if (method === "Network.requestWillBeSent" && p.type !== "EventSource") t.flying.set(p.requestId, Date.now());
    else if (method === "Network.loadingFinished" || method === "Network.loadingFailed") t.flying.delete(p.requestId);
    else if (method === "Fetch.requestPaused") {
      /* pressing buttons must not change the sample data under the other tabs: a change is answered "try again" */
      if (p.request.method === "GET" || p.request.method === "HEAD" || t.live) void t.tab.cmd("Fetch.continueRequest", { requestId: p.requestId });
      else {
        t.refused.add(p.request.url);
        void t.tab.cmd("Fetch.fulfillRequest", { requestId: p.requestId, responseCode: 503, responseHeaders: [{ name: "content-type", value: "application/json" }], body: Buffer.from('{"result":"error"}').toString("base64") });
      }
    }
  });
  t.flying = new Map();
  t.refused = new Set();
  opened(t);
  const { cmd } = t.tab;
  await Promise.all([cmd("Page.enable"), cmd("Runtime.enable"), cmd("Log.enable"), cmd("Network.enable"), cmd("Fetch.enable", { patterns: [{ urlPattern: "*/api/*" }] })]);
  await cmd("Network.setExtraHTTPHeaders", { headers: { "x-forwarded-for": `10.1.${number >> 8}.${number & 255}` } });
  await cmd("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  await cmd("Emulation.setFocusEmulationEnabled", { enabled: true });
  await cmd("Page.addScriptToEvaluateOnNewDocument", { source: `/* "leave without saving?" when the check goes on: never asked */ { const add = window.addEventListener; window.addEventListener = (type, ...rest) => (type === "beforeunload" ? undefined : add.call(window, type, ...rest)); } if (top === window) { try { localStorage.setItem("seen-lang", "${lang}") } catch {} }\n(${installProbe})()` });
  for (const [name, value] of Object.entries({ "seen-lang": lang, ...(who === "tour" ? { "bastah-guest": "1" } : {}), ...me.cookies })) await cmd("Network.setCookie", { name, value, url: base });
  /* the browser knows who is signed in too (components/accounts.ts): the first page takes the store from the server */
  if (me.email) {
    await go(t, "/terms");
    await t.tab.run(`localStorage.setItem("bastah-account", ${JSON.stringify(me.email)}); sessionStorage.setItem("seen-signed-in", "1")`);
    await go(t, "/settings");
    await sleep(500);
    await settle(t);
  }
  if (who === "tour") {
    await size(t, 1440);
    await go(t, "/terms");
    await t.tab.run(`sessionStorage.setItem("seen-signed-in", "1")`);
    await go(t, "/demo");
    for (let i = 0; i < 80 && (await t.tab.run("location.pathname + document.readyState")).value !== "/dashboardcomplete"; i++) await sleep(150);
  }
}

const size = async (t, width) => {
  const phone = width < 700;
  await t.tab.cmd("Emulation.setDeviceMetricsOverride", { width, height: phone ? 780 : 900, deviceScaleFactor: 1, mobile: phone });
  await t.tab.cmd("Emulation.setUserAgentOverride", { userAgent: phone ? PHONE : COMPUTER, userAgentMetadata: { platform: phone ? "Android" : "Windows", platformVersion: "14", architecture: "", model: "", mobile: phone } });
  await t.tab.cmd("Emulation.setTouchEmulationEnabled", { enabled: phone });
};

/** Waits until the page is loaded, its requests are answered and it stops changing */
async function settle(t) {
  for (let i = 0; i < 100; i++) {
    const r = await t.tab.run("document.readyState");
    if (r.value === "complete") break;
    await sleep(60);
  }
  let last;
  for (let i = 0; i < 40; i++) {
    last = await t.tab.run("window.__layout?.quiet(1200, 140)");
    /* a request that hangs (a page kept for later, one that listens) is not waited for */
    if (!last.error && last.value && !last.value.waiting && ![...t.flying.values()].some((at) => Date.now() - at < 1200)) return;
    if (last.error) await sleep(100);
    if (i > 5 && last.value && !last.value.waiting) return;
    if (i > 14) return;
  }
}
async function go(t, at) {
  t.flying.clear();
  t.refused.clear();
  t.errors.length = 0;
  await t.tab.cmd("Page.navigate", { url: "about:blank" });
  const r = await t.tab.cmd("Page.navigate", { url: base + at });
  if (r.error || r.result?.errorText) throw new Error(r.error?.message ?? r.result.errorText);
  await prof('settle', () => settle(t));
}

const prof = async (k, f) => { const b = Date.now(); try { return await f(); } finally { const p = (PROF[k] ??= [0, 0]); p[0]++; p[1] += Date.now() - b; } };
/** What is wrong in one look, with the page's own title and words when it has just opened */
function wrongIn({ issues, title, chars }, job, opened) {
  if (opened) return issues;
  const more = [];
  if (job.page.title !== "own" && (/[\u0620-\u064a]/.test(title) ? "ar" : "en") !== job.lang) more.push({ kind: "title", what: `the tab says "${title}" on a page in ${job.lang}`, at: "" });
  if (chars < 40) more.push({ kind: "empty", what: `the page has next to no words (${chars} letters)`, at: "" });
  return [...issues, ...more];
}
class Tired extends Error {}
async function look(t, job, width, state, fresh) {
  let r = await prof(`look ${fresh}`, () => t.tab.run(`window.__layout.look(${fresh})`));
  /* looked at again a moment later: what is gone by then was still on its way in */
  for (let i = 0; i < 3 && r.value && wrongIn(r.value, job, fresh || state).length; i++) {
    await sleep(350);
    const later = await prof(`look ${fresh}`, () => t.tab.run(`window.__layout.look(${fresh})`));
    if (later.error) break;
    const same = new Set(wrongIn(r.value, job, fresh || state).map((x) => `${x.kind}|${x.at}`));
    const stay = wrongIn(later.value, job, fresh || state).filter((x) => same.has(`${x.kind}|${x.at}`));
    r = { value: { ...later.value, issues: later.value.issues.filter((x) => same.has(`${x.kind}|${x.at}`)) } };
    if (stay.length === same.size) break;
  }
  if (r.error) return void (/context|navigat|no answer|undefined/i.test(r.error) || lost.push(`${job.page.at} ${job.lang} ${width}${state ? ` > ${state}` : ""}: ${r.error.slice(0, 200)}`));
  if (t.tired) throw new Tired("the site answered 429 (too many requests)");
  looked++;
  const issues = wrongIn(r.value, job, fresh || state);
  for (const e of t.errors.splice(0)) if (!(job.page.missing && / 404 | 410 /.test(e))) issues.push({ kind: "error", what: e, at: "" });
  let shoot = false;
  for (const i of issues) shoot = note(job, width, state, i) || shoot;
  if (shoot && SHOTS) {
    const s = await t.tab.cmd("Page.captureScreenshot", { format: "jpeg", quality: 70 });
    if (s.result) writeFileSync(path.join(SHOTS, `${job.page.at}${state ? ` ${state}` : ""} ${job.lang} ${width}`.replace(/[^\p{L}\d=-]+/gu, "_").slice(0, 110) + ".jpg"), Buffer.from(s.result.data, "base64"));
  }
}

async function check(t, job, width) {
  const { page, lang } = job;
  const begun = Date.now();
  const at = (lang === "en" && page.en !== undefined ? (page.en === "en" ? "/en" : `/en${page.at}`) : page.at).replace(/\{(\w+)\}/g, (_, k) => (k === "lang" ? lang : data.names[k === "bastahUnsub" && lang === "en" ? "bastahUnsubEn" : k] ?? ""));
  t.live = true;
  await size(t, width);
  /* a visitor comes with an empty basket each time */
  if (page.who === "visitor") await t.tab.cmd("Storage.clearDataForOrigin", { origin: base, storageTypes: "local_storage" });
  await go(t, at);
  const landed = (await t.tab.run("location.pathname")).value;
  if (landed !== encodeURI(at.split(/[?#]/)[0]) && landed !== page.to) return void lost.push(`${at} ${lang} ${width}: it went to ${landed}`);
  await look(t, job, width, "", false);
  /* the other width of the same kind, the page only turned to it */
  if (job.also) {
    await size(t, job.also);
    await t.tab.run("scrollTo(0, 0); window.__layout.quiet(1500, 150)");
    await look(t, job, job.also, "", false);
  }
  if (page.steps) {
    t.live = !!page.sends;
    for (const [name, code] of page.steps) {
      let r = await t.tab.run(code);
      for (let i = 0; i < 8 && r.error; i++) {
        await sleep(250);
        r = await t.tab.run(code);
      }
      if (r.error) { lost.push(`${page.at} ${lang} ${width} > ${name}: ${r.error.slice(0, 160)}`); break; }
      await sleep(page.sends ? 350 : 60);
      await settle(t);
      await look(t, job, width, name, false);
    }
  }
  if (page.press && !OPEN_ONLY) {
    const here = (await t.tab.run("location.pathname")).value;
    const ask = `window.__layout.openers(false, ${page.press}, ${JSON.stringify(NEVER_PRESS)})`;
    await t.tab.run("window.__layout.mark()");
    const list = (await t.tab.run(ask)).value ?? [];
    let clean = true;
    t.live = !!page.sends;
    const again = async () => {
      t.live = true;
      await prof('again', () => go(t, at));
      t.live = !!page.sends; 
      await t.tab.run("window.__layout.mark()");
      clean = true;
    };
    const one = async (o) => {
      if (!clean) await again();
      const state = `«${o.words || "a button"}»`;
      const r = await t.tab.run(`window.__layout.press(${JSON.stringify(o)})`);
      if (r.error) return void (clean = false);
      if (!r.value) return false;
      await prof('quiet', () => t.tab.run("window.__layout?.quiet(900, 90)"));
      const now = await t.tab.run("[location.pathname, window.__layout?.fresh() ?? -1, window.__layout?.layers() ?? 0]");
      if (now.error || now.value[1] < 0 || now.value[0] !== here) return void (clean = false);
      if (now.value[1] === 0) return;
      await look(t, job, width, state, true);
      /* what opens from inside a window or a side panel */
      if (now.value[2] > 0) {
        const inside = (await t.tab.run(`window.__layout.openers(true, 6, ${JSON.stringify(NEVER_PRESS)}).filter((o) => /~(menu|listbox|dialog|true)~|tab|combobox|checkbox/.test(o.kind))`)).value ?? [];
        for (const p of inside) {
          await t.tab.run("window.__layout.mark(true)");
          const s = await t.tab.run(`window.__layout.press(${JSON.stringify(p)})`);
          if (s.error || !s.value) break;
          await t.tab.run("window.__layout?.quiet(700, 90)");
          await look(t, job, width, `${state} > «${p.words || "a button"}»`, true);
          await t.tab.run("window.__layout?.unmark()");
        }
      }
      /* closed as a visitor closes it. What stays without covering the page (another tab of it, a row taken away) is the
         page from now on; a window that stays needs the page opened again */
      const shut = await prof('shut', () => t.tab.run("window.__layout.shut()"));
      if (shut.error || !shut.value.closed) clean = false;
      else if (shut.value.left) await t.tab.run("window.__layout.mark()");
    };
    const gone = [];
    for (const o of list) if ((await one(o)) === false) gone.push(o);
    if (gone.length) {
      clean = false;
      for (const o of gone) await one(o);
    }
  }
  times.push([Date.now() - begun, `${page.at} ${lang} ${width}`]);
}

/* ---------------- all of them ---------------- */

const kindOf = (j) => `${j.page.who} ${j.lang}`;
const jobs = [];
for (const lang of LANGS)
  for (const page of PAGES) {
    if (page.only && page.only !== lang) continue;
    if (only.length && !only.some((w) => page.at.includes(w))) continue;
    /* a page with nothing to press is opened once on a phone and once on a computer, and turned to the other width */
    if (!page.steps && (OPEN_ONLY || !page.press)) for (const kind of [WIDTHS.filter((w) => w < 700), WIDTHS.filter((w) => w > 700)]) { if (kind.length) jobs.push({ page, lang, width: kind[0], also: kind[1] }); }
    else for (const width of WIDTHS) jobs.push({ page, lang, width });
  }
if (!jobs.length) stop("no page has those words in its address");
/* the long ones first, so no worker is left alone with one at the end */
jobs.sort((a, b) => (b.page.press ?? 0) + (b.page.steps ? 15 : 0) - (a.page.press ?? 0) - (a.page.steps ? 15 : 0));
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

process.on("exit", () => server?.kill());
for (const end of ["SIGINT", "SIGTERM", "SIGHUP", "SIGBREAK"]) process.on(end, () => process.exit(130));

let failed = null;
try {
  await up();
  const total = jobs.length;
  let number = 0, working = 0;
  /* the next page for the visitor this tab already is; else of the visitor with the most pages left */
  const next = (kind) => {
    let i = jobs.findIndex((j) => kindOf(j) === kind);
    if (i < 0) {
      const left = {};
      for (const j of jobs) left[kindOf(j)] = (left[kindOf(j)] ?? 0) + 1;
      const most = Object.keys(left).sort((a, b) => left[b] - left[a])[0];
      i = jobs.findIndex((j) => kindOf(j) === most);
    }
    return i < 0 ? undefined : jobs.splice(i, 1)[0];
  };
  /* one tab may always go on: the check then only gets slower */
  const room = async () => {
    for (let said = false; os.freemem() < ROOM && working > 0; await sleep(2000)) {
      if (!said) console.log(`waiting: under 6 GB of memory free (${secs()})`);
      said = true;
    }
  };
  await Promise.all(
    Array.from({ length: TABS }, async () => {
      let tab = null, kind = "", pages = 0;
      const drop = async () => {
        await tab?.tab.close();
        tab = null;
      };
      for (let job = next(kind); job; job = next(kind)) {
        if (os.freemem() < ROOM && working > 0) await drop();
        await room();
        working++;
        /* a tab of its own for each visitor and language, and a new one now and then: a tab keeps what it once used */
        if (kindOf(job) !== kind || ++pages > 25) await drop();
        kind = kindOf(job);
        for (let i = 0; i < 4; i++) {
          try {
            if (!tab) {
              pages = 0;
              await openTab(job.page.who, job.lang, ++number, (t) => (tab = t));
            }
            await check(tab, job, job.width);
            break;
          } catch (e) {
            await drop();
            if (i === 3 || (i && !(e instanceof Tired))) {
              lost.push(`${job.page.at} ${job.lang} ${job.width}: ${e.message}`);
              break;
            }
          }
        }
        working--;
        const done = total - jobs.length;
        if (done % 100 === 0) console.log(`${done} of ${total} (${secs()})`);
      }
      await drop();
    }),
  );
} catch (e) {
  failed = e;
} finally {
  await chrome?.close();
  server?.kill();
}
if (failed) stop(failed.stack ?? failed.message);

const NAMES = { wide: "Page wider than the screen", off: "Past the screen's side", covered: "Covered", cut: "Words cut", broken: "Words broken in the middle", over: "Text over text", picture: "Pictures not loaded", code: "Code words on screen", direction: "Wrong direction", title: "Tab title in the wrong language", error: "Page errors", empty: "Empty pages" };
for (const [kind, name] of Object.entries(NAMES)) {
  const list = [...found.values()].filter((f) => f.kind === kind).sort((a, b) => b.n - a.n);
  if (!list.length) continue;
  console.log(`\n${name}: ${list.length}`);
  for (const f of list) {
    const pages = [...f.pages].map(([at, where]) => `${at} (${[...where].sort().join(", ")})`);
    console.log(`  - ${f.what}${f.at ? `  [${f.at}]` : ""}\n      ${pages.slice(0, 3).join("\n      ")}${pages.length > 3 ? `\n      and ${pages.length - 3} more` : ""}`);
  }
}
if (lost.length) console.log(`\nNot looked at: ${lost.length}\n  - ${lost.slice(0, 40).join("\n  - ")}`);
const unused = RIGHT_AS_IT_IS.filter((a) => !used.has(a));
if (unused.length && !only.length && !opt("width") && !opt("lang")) console.log(`\nAllowed but not found any more (take them out of scripts/layout/pages.mjs):\n  - ${unused.map((a) => `${a.kind} ${a.at}`).join("\n  - ")}`);
if (args.includes("--times")) console.log(`\nSlowest:\n  ${times.sort((a, b) => b[0] - a[0]).slice(0, 15).map(([ms, w]) => `${(ms / 1000).toFixed(1)}s ${w}`).join("\n  ")}`);
console.log(JSON.stringify(PROF));
console.log(`\n${looked} states looked at in ${secs()}: ${found.size ? `${found.size} problems` : "nothing wrong"}`);
process.exit(found.size || lost.length ? 1 : 0);
