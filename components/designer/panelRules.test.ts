import { describe, expect, it } from "vitest";
import { defaultConfig, swapNavHidden } from "../storefront/config";
import { readFileSync } from "node:fs";
import { themes } from "../themes";
import { cutFor, themeSetting, themeTextColor, withNumbers } from "./panelParts";
import { bgBefore } from "./panels";
import { tilesWithout } from "./sectionForms";

const drawer = (hidden: string[]) => ({ ...defaultConfig.drawer, items: [{ kind: "pages" as const, visible: true, hidden: ["1"] }, { kind: "links" as const, visible: true, hidden }] });
const left = (d: ReturnType<typeof swapNavHidden>) => d.items.find((x) => x.kind === "links")?.hidden;

describe("moving a header link", () => {
  it("keeps the same link out of the side menu", () => {
    /* Shop, Wholesale, Contact, with Wholesale left out: it goes up, then down twice */
    let d = swapNavHidden(drawer(["1"]), 1, 0);
    expect(left(d)).toEqual(["0"]);
    d = swapNavHidden(swapNavHidden(d, 0, 1), 1, 2);
    expect(left(d)).toEqual(["2"]);
    expect(left(swapNavHidden(drawer(["0", "2"]), 0, 1))).toEqual(["1", "2"]);
    /* another group's left-out items are not places of links */
    expect(d.items.find((x) => x.kind === "pages")?.hidden).toEqual(["1"]);
  });
});

it("Reset gives a cover's title the theme's own color back", () => {
  expect(themeTextColor("ghosn", { id: "cover", type: "hero" }, "title")).toBe("#292929");
  expect(themeTextColor("ghosn", { id: "cover-mine", type: "hero" }, "title")).toBeUndefined();
  expect(themeTextColor("", { id: "cover", type: "hero" }, "title")).toBeUndefined();
});

it("Cancel gives a plain color cover all of itself back", () => {
  const was = { kind: "color" as const, color: "#2255aa", image: "" };
  const now = { ...was, kind: "image" as const, image: "data:image/jpeg;base64,x" };
  expect(JSON.parse(JSON.stringify({ ...now, ...bgBefore(was) }))).toEqual(was);
});

it("an added picture taken back leaves the row of the categories following them", () => {
  const t = (key: string) => ({ key, image: `/${key}.jpg`, label: { en: key, ar: key }, link: `cat:${key}` });
  const row = [t("a"), t("b")];
  expect(tilesWithout([...row, t("new")], 2, row)).toEqual([]);
  /* two were added and one stays, or he changed a tile meanwhile: his own tiles now */
  expect(tilesWithout([...row, t("n1"), t("n2")], 3, row)).toHaveLength(3);
  expect(tilesWithout([{ ...row[0], big: true }, row[1], t("new")], 2, row)).toHaveLength(2);
  expect(tilesWithout([...row, t("new")], 2)).toEqual(row);
});

describe("a choice list offers what the theme gave the block", () => {
  it("its number, also on a copy, among the usual ones and in order", () => {
    /* Raneen's row of ten and Mawja's one featured product were in no list: one press and they were gone */
    const raneen = themes.find((t) => t.id === "raneen")!.build("en", { samples: false }).sections.find((s) => s.type === "collection" && s.settings.count === 10)!;
    expect(withNumbers([2, 3, 4, 6, 8, 12], 4, themeSetting("raneen", raneen, "count"))).toEqual([2, 3, 4, 6, 8, 10, 12]);
    expect(themeSetting("raneen", { id: "copy", type: "collection", like: raneen.id }, "count")).toBe(10);
    expect(withNumbers([2, 4], 4, themeSetting("raneen", { id: "mine", type: "collection" }, "count"))).toEqual([2, 4]);
  });

  it("every place, look and shape the themes use is in its list", () => {
    const panels = ["panels", "elementForm", "sectionForms", "productForms", "coverForms"].map((f) => readFileSync(`components/designer/${f}.tsx`, "utf8")).join("\n");
    /* the names the lists of these settings offer (Seg options, by the setting they change) */
    const list = (set: string) => [...new Set(panels.split(/\r?\n/).filter((l) => l.includes("<Seg") && l.includes(set)).flatMap((l) => [...l.matchAll(/key: "([\w-]+)"/g)].map((m) => m[1])))];
    const has: Record<string, string[]> = { "hero.textPos": list("set({ textPos })"), "tiles.style": [...list("set({ style })"), "accordion", "journal", "showcase"], "tiles.nameLook": list("set({ nameLook })"), "text.imageSide": list("set({ imageSide })"), "text.width": list("set({ width })"), "slides.ratio": ["wide", "standard"], "ribbon.speed": list("set({ speed })") };
    const missing = new Set<string>();
    for (const t of themes) for (const s of t.build("en", { samples: false }).sections) for (const [k, v] of Object.entries(s.settings)) if (has[`${s.type}.${k}`] && v !== undefined && !has[`${s.type}.${k}`].includes(String(v))) missing.add(`${t.id} ${s.type}.${k} ${v}`);
    expect([...missing]).toEqual([]);
    /* the looks only a theme gives are offered while the block has one or came with it */
    expect(themeSetting("ghosn", { id: "all", type: "tiles" }, "style")).toBe("accordion");
    expect(themeSetting("nada", { id: "sets", type: "tiles" }, "style")).toBe("journal");
    expect(themeSetting("raneen", { id: "collections", type: "tiles" }, "style")).toBe("showcase");
  });
});

it("a picture is cut to the shape of the frame it is shown in", () => {
  expect([4 / 5, 1, 1.29, 2].map(cutFor)).toEqual(["tall", "square", "original", "original"]);
});
