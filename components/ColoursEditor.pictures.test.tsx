/* Pictures of two colours still on their way at once: whichever finishes first, both are kept. */
import { isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { ColoursEditor, type ColourDraft } from "./ColoursEditor";

type Input = ReactElement<{ type?: string; children?: ReactNode; onChange: (e: unknown) => void }>;
const inputs = (n: ReactNode): Input[] =>
  Array.isArray(n) ? n.flatMap(inputs) : isValidElement<{ type?: string; children?: ReactNode }>(n) ? [...(n.type === "input" && n.props.type === "file" ? [n as Input] : []), ...inputs(n.props.children)] : [];

it("two colours' pictures that finish before the page draws again are both kept", async () => {
  const colours: ColourDraft[] = ["a", "b"].map((id) => ({ id, ar: id, en: id, hex: "#111111", qty: "1", cells: [], images: [] }));
  let kept = colours;
  let files: Input[] = [];
  const Probe = () => {
    const tree = ColoursEditor({ lang: "en", colours, onChange: (next) => void (kept = next), sizes: [], sized: false, unlimited: false, pics: true, addPhoto: async (f) => f.name, onBusy: () => {} });
    files = inputs(tree);
    return null;
  };
  renderToStaticMarkup(<Probe />);
  expect(files).toHaveLength(2);
  files.forEach((x, i) => x.props.onChange({ target: { files: [new File(["x"], `${i}.png`, { type: "image/png" })], value: "" } }));
  await new Promise((r) => setTimeout(r, 20));
  expect(kept.map((c) => c.images)).toEqual([["0.png"], ["1.png"]]);
});
