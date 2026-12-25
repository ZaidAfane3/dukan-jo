/* The store's layers over the screen (the basket, the side menu, the pop-ups): placed against the screen on older
   browsers too, and the "Added to your cart" box shows what was picked */
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LineChoice, picturedIn } from "./Cart";
import { storeWidthVars } from "./StorefrontTheme";
import type { StoreProduct } from "./useStoreData";

const file = (name: string) => readFileSync(new URL(name, import.meta.url), "utf8");

/* the store around its sections */
const root = ["./StorefrontTheme.tsx", "./AnnouncementBar.tsx", "./Footer.tsx"].map(file).join("\n");

describe("the store's root is never a size container", () => {
  it("its width is kept without container-type, which held every fixed layer inside the page before iOS 18.4", () => {
    for (const v of [storeWidthVars(null), storeWidthVars(1425, 1440), storeWidthVars(600, 1440)]) {
      expect(v).not.toHaveProperty("containerType");
      expect(v.contain).toBe("inline-size");
    }
    expect(root).not.toMatch(/containerType|\[container-type|@container/);
  });
  it("the window's width before measuring and for a store that fills it, a preview's own width", () => {
    expect(storeWidthVars(null)["--sf-w"]).toBe("100vw");
    expect(storeWidthVars(1425, 1440)["--sf-w"]).toBe("100vw");
    expect(storeWidthVars(600, 1440)["--sf-w"]).toBe("600px");
  });
  it("no size in the store asks the root for a container's width: only the banners, which are containers themselves", () => {
    expect(root).not.toMatch(/\dcq[wihb]/);
    const uses = ["./sections.tsx", "./sectionBase.tsx", "./Hero.tsx", "./Banners.tsx"].map(file).join("\n").split(/\r?\n/).filter((l) => /(\d|\})cq(w|i|h|b|min|max)\b/.test(l));
    /* 50cqi: the group of pictures in a one-colour card takes half of that card on a phone; the card around it is the
       container (the next check) */
    const inCard = "min(5.5rem, calc((50cqi + ";
    for (const l of uses) if (!l.includes(inCard)) expect(l).toMatch(/177\.78cqh|56\.25cqw|const fitTitle|const fitWord/);
    const code = file("./Banners.tsx");
    const card = code.slice(code.indexOf('if (b.variant === "card") {'), code.indexOf(inCard));
    expect(card).toMatch(/<div key=\{n\} data-item=\{itemOf\(b\)\}(?: data-sf-own=\{[^}]*\})? className=\{`[^`]*\[container-type:inline-size\]/);
  });
});

it("the \"store open\" pop-up lets go of its last frame, so its Share sheet is placed on the screen", () => {
  expect(/\.so-wow \{[^}]*\}/.exec(file("../storeOpened.css"))?.[0]).toMatch(/ backwards;/);
});

describe("the colour picked", () => {
  const p = {
    id: 1, name: "Hoodie", image: "/main.jpg",
    colours: [{ id: "grey", ar: "رمادي", en: "Grey", hex: "#999999", quantity: 2 }, { id: "peach", ar: "خوخي", en: "Peach", hex: "#f2b8a0", quantity: 2, images: ["/peach.jpg"] }],
  } as unknown as StoreProduct;
  it("its own picture, else the product's", () => {
    expect(picturedIn(p, "peach").image).toBe("/peach.jpg");
    expect(picturedIn(p, "grey").image).toBe("/main.jpg");
    expect(picturedIn(p)).toBe(p);
  });
  it("its name and the size in the store's language; nothing for a product with neither", () => {
    expect(renderToStaticMarkup(<LineChoice p={p} colour="peach" size="M" lang="ar" />)).toMatch(/اللون.*خوخي.*المقاس.*M/);
    expect(renderToStaticMarkup(<LineChoice p={p} colour="peach" size="M" lang="en" />)).toMatch(/Colour.*Peach.*Size.*M/);
    expect(renderToStaticMarkup(<LineChoice p={p} lang="en" />)).toBe("");
  });
});
