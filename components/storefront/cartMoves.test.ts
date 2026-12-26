import { describe, expect, it } from "vitest";
import { cartClosed, cartIsPage, cartMove, type CartKind, type CartMove, type CartNow } from "./cartMoves";
import { cartAfterOf, defaultConfig } from "./config";
import { mawjaConfig } from "./mawjaTheme";
import { masarConfig } from "./masarTheme";

/* the table of cartMoves.ts, pressed one move after the other as a shopper does */
const page: CartKind = { page: true, side: false };
const side: CartKind = { page: true, side: true };
const over: CartKind = { page: false, side: false };
const go = (kind: CartKind, ...moves: CartMove[]) => moves.reduce((n, m) => cartMove(n, m, kind), cartClosed);
const says = (n: CartNow, kind: CartKind) => (!n.open ? "closed" : `${cartIsPage(n, kind) ? "page" : "panel"}:${n.quick ? "buy now" : n.start}`);
const open = (from: Extract<CartMove, { to: "open" }>["from"]): CartMove => ({ to: "open", from });
const buy: CartMove = { to: "buy", item: { "3": 1 } };
const away: CartMove = { to: "away" };
const close: CartMove = { to: "close" };

describe("a design with a cart page", () => {
  it("opens on the products from the header, on the details from the added card's Checkout", () => {
    expect(says(go(page, open("header")), page)).toBe("page:cart");
    expect(says(go(page, open("view")), page)).toBe("page:cart");
    expect(says(go(page, open("checkout")), page)).toBe("page:details");
  });
  it("the header's button opens the products after a checkout left by any way (2.9)", () => {
    for (const leave of [away, close]) expect(says(go(page, open("checkout"), leave, open("header")), page)).toBe("page:cart");
  });
  it("the header's button shows the basket while Buy it now is open (2.8)", () => {
    expect(says(go(page, buy, open("header")), page)).toBe("page:cart");
    expect(says(go(side, buy, open("header")), side)).toBe("page:cart");
  });
  it("closes when something opens under it (1.3), Buy it now too", () => {
    expect(says(go(page, open("header"), away), page)).toBe("closed");
    expect(go(page, buy, away)).toMatchObject({ open: false, quick: null });
  });
  it("every opening is a new turn, so the step is set again even when nothing else changed", () => {
    const one = go(page, open("header"));
    expect(cartMove(one, open("header"), page).turn).toBe(one.turn + 1);
  });
});

describe("side panel first", () => {
  it("an add after a checkout left half way opens the products (2.2)", () => {
    for (const leave of [away, close]) {
      const now = go(side, open("added"), { to: "widen" }, leave, open("added"));
      expect(says(now, side)).toBe("panel:cart");
      expect(now.turn).toBe(2);
    }
  });
  it("the added card's buttons and Buy it now open the page at once", () => {
    expect(says(go(side, open("checkout")), side)).toBe("page:details");
    expect(says(go(side, buy), side)).toBe("page:buy now");
  });
  it("the panel covers the header: nothing under it closes it", () => {
    expect(says(go(side, open("header"), away), side)).toBe("panel:cart");
  });
});

describe("a cart over the whole store (the designs from before)", () => {
  it("only its own buttons close it", () => {
    expect(says(go(over, open("header"), away), over)).toBe("panel:cart");
    expect(says(go(over, buy, away), over)).toBe("panel:buy now");
    expect(says(go(over, buy, close), over)).toBe("closed");
  });
  it("its header button leaves Buy it now as it is", () => {
    expect(go(over, buy, open("header")).quick).toEqual({ "3": 1 });
  });
});

describe("which designs", () => {
  it("the default has no cart page; Mawja opens the page, Masar the panel first after an add", () => {
    const mawja = mawjaConfig("en", { samples: false });
    const masar = masarConfig("en", { samples: false });
    expect(defaultConfig.cart?.page).toBeFalsy();
    expect(mawja.cart?.page).toBe(true);
    expect(mawja.theme.fx).not.toContain("cartFoot");
    expect(masar.theme.fx).toContain("cartFoot");
    expect(cartAfterOf(masar)).toBe("open");
  });
});
