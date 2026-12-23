/* The Chrome already on this computer, driven over its debugging port with Node's own WebSocket (no package needed).
   It reaches this computer only: every other address fails, so a check never calls an outside service. */
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const PLACES = [process.env.CHROME_PATH, "C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function startChrome(port) {
  const exe = PLACES.find((p) => p && existsSync(p));
  if (!exe) throw new Error("Chrome was not found: put its path in CHROME_PATH");
  const dir = mkdtempSync(path.join(os.tmpdir(), "bastah-layout-"));
  /* no pages kept for "back" and no spare processes: a tab takes one process, whatever it opened before */
  const child = spawn(exe, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`, "--no-first-run", "--no-default-browser-check", "--disable-extensions", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows", "--mute-audio", "--disable-features=BackForwardCache,SpareRendererForSitePerProcess,IsolateOrigins,site-per-process,Prerender2", "--disable-site-isolation-trials", "--renderer-process-limit=6", "--hide-scrollbars", "--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1", "about:blank"], { stdio: "ignore" });
  /* gone with this program however it ends (an error, Ctrl+C): never a Chrome or its folder left behind */
  const away = () => {
    child.kill();
    try { rmSync(dir, { recursive: true, force: true, maxRetries: 8, retryDelay: 250 }); } catch { /* Windows still holds a file of it: the system's temp folder */ }
  };
  process.once("exit", away);
  let address;
  for (let i = 0; i < 80 && !address; i++) {
    address = await fetch(`http://127.0.0.1:${port}/json/version`).then((r) => r.json()).then((j) => j.webSocketDebuggerUrl, () => sleep(150));
  }
  if (!address) throw new Error("Chrome did not start");
  const ws = new WebSocket(address);
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  let id = 0;
  const waiting = new Map();
  const tabs = new Map();
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id) { waiting.get(m.id)?.(m); waiting.delete(m.id); } else tabs.get(m.sessionId)?.(m.method, m.params);
  };
  /* an answer that never comes (the page left meanwhile) is an answer too */
  const send = (method, params = {}, sessionId, most = 30_000) =>
    new Promise((ok) => {
      const n = ++id;
      const late = setTimeout(() => { waiting.delete(n); ok({ error: { message: `no answer to ${method}` } }); }, most);
      waiting.set(n, (m) => { clearTimeout(late); ok(m); });
      ws.send(JSON.stringify({ id: n, method, params, ...(sessionId ? { sessionId } : {}) }));
    });
  return {
    /** A tab of its own, with its own cookies and storage */
    async tab(heard) {
      const { result: { browserContextId } } = await send("Target.createBrowserContext", { disposeOnDetach: true });
      const { result: { targetId } } = await send("Target.createTarget", { url: "about:blank", browserContextId });
      const { result: { sessionId } } = await send("Target.attachToTarget", { targetId, flatten: true });
      tabs.set(sessionId, heard);
      const cmd = (method, params, most) => send(method, params, sessionId, most);
      return {
        cmd,
        async close() {
          tabs.delete(sessionId);
          await send("Target.closeTarget", { targetId }, undefined, 5000);
          await send("Target.disposeBrowserContext", { browserContextId }, undefined, 5000);
        },
        /** Runs code in the page; { error } when it threw or the page left */
        async run(expression, most = 30_000) {
          const r = await cmd("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, most);
          if (r.error) return { error: r.error.message };
          const x = r.result.exceptionDetails;
          return x ? { error: x.exception?.description ?? x.text } : { value: r.result.result.value };
        },
      };
    },
    async close() {
      await Promise.race([send("Browser.close"), sleep(2000)]);
      await sleep(300);
      process.off("exit", away);
      away();
    },
  };
}
