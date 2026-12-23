/* The two message boxes (CustomerMail.tsx): while a message is on its way nothing closes them, so its result is seen. */
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const now = vi.hoisted(() => ({ state: "idle" }));
vi.mock("./StatefulButton", async (real) => ({ ...(await real<typeof import("./StatefulButton")>()), useSaveState: () => ({ state: now.state, start() {}, finish() {}, reset() {}, afterSaved() {} }) }));
vi.mock("./Prefs", async (real) => ({ ...(await real<typeof import("./Prefs")>()), usePrefs: () => ({ lang: "en", t: {} }) }));
import { ContactReplyDialog, OrderMessageDialog } from "./CustomerMail";

const none = () => {};
const boxes = {
  order: () => <OrderMessageDialog lang="en" orderId="a" number={7} email="s***@x.com" tour={false} onClose={none} />,
  reply: () => <ContactReplyDialog lang="en" noticeId="a" name="Sara" contact="" message="Hello" canReply replied={0} tour={false} onClose={none} onReplied={none} />,
};
const button = (html: string, inside: string) => html.match(/<button[^>]*>/g)?.find((b, i) => b.includes(inside) || html.split(/<button[^>]*>/)[i + 1].startsWith(inside)) ?? "";

describe.each(["order", "reply"] as const)("the %s box", (k) => {
  beforeEach(() => void (now.state = "idle"));
  it("open: Cancel and the close button work", () => {
    const html = renderToStaticMarkup(boxes[k]());
    expect(button(html, "Cancel")).not.toContain("disabled=\"\"");
    expect(button(html, 'aria-label="Close"')).not.toContain("disabled=\"\"");
  });
  it("sending: neither works, and the words can't change", () => {
    now.state = "loading";
    const html = renderToStaticMarkup(boxes[k]());
    expect(button(html, "Cancel")).toContain("disabled=\"\"");
    expect(button(html, 'aria-label="Close"')).toContain("disabled=\"\"");
    expect(html).toMatch(/<textarea[^>]*readOnly=""/i);
  });
  it("sent, about to close: the words still can't change", () => {
    now.state = "success";
    expect(renderToStaticMarkup(boxes[k]())).toMatch(/<textarea[^>]*readOnly=""/i);
  });
  it("not sent: it can be closed again", () => {
    now.state = "error";
    expect(button(renderToStaticMarkup(boxes[k]()), "Cancel")).not.toContain("disabled=\"\"");
  });
});
