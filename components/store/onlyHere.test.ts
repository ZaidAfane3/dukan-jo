import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { expect, it } from "vitest";
import { KIND_KEYS } from "./kinds";

/* One way for a store's data: pages read it with useKind() and change it with change() (memory.ts), and a store with no
   server is kept by pageStorage.ts alone. These hold the ways round it closed. */
const root = path.resolve(__dirname, "../..");
const code = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
const read = (f: string) => (existsSync(path.join(root, f)) ? code(readFileSync(path.join(root, f), "utf8")) : "");
const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "--", "app", "components"], { cwd: root, encoding: "utf8" })
  .split("\n")
  .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$|fixtures?\.ts$/i.test(f));

/* Who uses the browser's storage itself, and for what: never a value of a store, and nothing the tour must keep apart (that
   goes through pageLocal and pageTab) */
const DIRECT: Record<string, string> = {
  "components/pageStorage.ts": "the way for all the others",
  "components/demoSandbox.ts": "which account is signed in, and the tour carried to a new tab",
  "components/accounts.ts": "which account is signed in, and a log out not said to the server yet",
  "components/accountMarks.ts": "a log out not said to the server yet",
  "components/session.ts": "an account's kept words under its new email",
  "components/forgetAccount.ts": "empties what an account left",
  "components/store/unsent.ts": "an account's words that could not be sent",
  "components/sendChange.ts": "numbers of changes that got no answer",
  "components/oneTab.ts": "which tab is the active one",
  "components/OtherDeviceScreen.tsx": "which account is signed in",
  "components/suspended.ts": "the suspended store's screen",
  "components/SignupForm.tsx": "just signed in",
  "components/ProfileMenu.tsx": "just signed in",
  "app/(merchant)/demo/page.tsx": "just signed in",
  "components/Prefs.tsx": "the language",
  "components/langAddress.ts": "the language",
  "components/LoadError.tsx": "the language, and a page reloaded once",
  "components/loadFailScript.ts": "the language, and a page reloaded once",
  "app/layout.tsx": "the language, before the page shows",
  "app/[slug]/page.tsx": "the language, before the page shows",
  "components/keptRoom.tsx": "how much room a dashboard page starts with, before the page shows",
  "components/welcomeGuideState.ts": "that an account's welcome guide ended or is running, never in the tour",
  "components/WelcomeGuideStart.tsx": "that it asked already in this tab, never in the tour",
  "components/DashboardBar.tsx": "takes away an old setting",
  "components/catalog.ts": "the theme store's list, the same for all",
  "components/platformPublic.ts": "Bastah's own settings, the same for all",
  "components/storefront/storage.ts": "Diwan's starter design, for its designer's preview",
  "components/storefront/mediaStore.ts": "looks through everything for the pictures still used",
  "components/Unsubscribe.tsx": "a shopper's Undo",
  "components/BastahUnsubscribe.tsx": "a merchant's Undo from an email",
  "components/diwan/signInAgain.tsx": "Bastah's staff",
  "components/diwan/ticketDrafts.ts": "Bastah's staff",
  "components/diwan/useListState.ts": "Bastah's staff",
};

it("only these files use the browser's storage itself", () => {
  expect(files.length).toBeGreaterThan(300);
  const uses = files.filter((f) => /\b(?:local|session)Storage\b/.test(read(f)));
  expect(uses.filter((f) => !DIRECT[f]), "use pageLocal, pageTab, or the store's own way (memory.ts)").toEqual([]);
  expect(Object.keys(DIRECT).filter((f) => !uses.includes(f)), "no longer an exception").toEqual([]);
});

it("no file reads or writes a store's value in the browser, and nobody changes how its storage works", () => {
  const names = KIND_KEYS.map((k) => `["'\`]${k}["'\`]`).join("|");
  const kind = new RegExp(`(?:Storage|pageLocal|pageTab)\\.\\w+\\(\\s*(?:${names}|keyOf\\(["']|KINDS\\b|LISTS\\b|MAINTENANCE_KEY|INVOICE_KEY|STORE_QR_KEY)`);
  expect(kind.test('localStorage.setItem("seen-goal", x)') && kind.test('pageLocal.getItem(keyOf("orders"))')).toBe(true);
  expect(files.filter((f) => kind.test(read(f)))).toEqual([]);
  expect(files.filter((f) => /\bStorage\.prototype\b/.test(read(f)))).toEqual([]);
});

it("the engine that saved a whole copy of the store does not come back", () => {
  for (const f of ["serverSync.ts", "listMerge.ts", "notSaved.ts", "browserKeys.ts", "oldEngineKeys.ts"]) expect(existsSync(path.join(root, "components", f)), f).toBe(false);
});
