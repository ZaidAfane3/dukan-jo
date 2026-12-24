/* The bell's icon says how it went: a tick for good news, the cross only for something refused or stopped. */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { answerIcon, BellPanel } from "./DashboardBar";
import { DkIcon, type DkIconName } from "./dash/Icon";
import type { AppNotification } from "./notifications";

vi.mock("next/navigation", () => ({ usePathname: () => "/", useRouter: () => ({}), useSearchParams: () => new URLSearchParams() }));

it.each([
  ["documentStatus", { status: "approved" }, "done"],
  ["documentStatus", { status: "rejected" }, "alert"],
  ["documentStatus", { status: "waiting" }, "alert"],
  ["twoStepOn", { method: "email" }, "done"],
  ["twoStepOff", {}, "alert"],
] as [AppNotification["kind"], Record<string, string>, DkIconName][])("%s %o", (kind, params, icon) => {
  const items = [{ id: "1", kind, icon: answerIcon({ kind, params }), read: true, text: "x", when: "" }];
  const html = renderToStaticMarkup(createElement(BellPanel, { lang: "en", items, tab: 0, setTab: () => {}, unread: 0, onMarkAll: () => {}, onPick: () => {} }));
  expect(html).toContain(renderToStaticMarkup(createElement(DkIcon, { name: icon, size: 22 })));
});
