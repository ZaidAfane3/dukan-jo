/* The counter under a field says the length the field is checked by, so "too long" never comes with a smaller number. */
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { LengthCounter } from "./LengthCounter";
import { cleanNoticeText, NOTICE_MAX, noticeTooLong } from "./orderNoticeRules";

it("a message of several paragraphs counts its line breaks, like its limit", () => {
  const body = Array.from({ length: 12 }, () => "x".repeat(82)).join("\n\n");
  const kept = cleanNoticeText({ ar: { subject: "", body: "" }, en: { subject: "", body } });
  expect(noticeTooLong(kept).length).toBeGreaterThan(0);
  const words = (html: string) => html.replace(/<[^>]*>/g, "").replace(/,/g, "");
  expect(words(renderToStaticMarkup(<LengthCounter value={body} count={kept.en.body.length} max={NOTICE_MAX.body} lang="en" />))).toContain("1006");
});
it("a one-line text counts as it is kept: no spaces at its ends", () => {
  const html = renderToStaticMarkup(<LengthCounter value={` ${"x".repeat(118)} `} max={120} lang="en" />);
  expect(html.replace(/<[^>]*>/g, "")).toContain("118");
});
