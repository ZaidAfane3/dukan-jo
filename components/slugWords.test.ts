/* Rude and official words in a store's link: refused also when spelled across dashes, never when the letters of two
   ordinary words only happen to meet (review of PR #52, 23 Dec 2026) */
import { describe, expect, it } from "vitest";
import { dashboardNext, isNewSlug } from "./safe";

const GOOD = "fresh-items fish-items mash-items wash-it fresh-it thorny-rose design-interiors designinteriors designing ring-design-inn freshitems carwashit english-items shop-ornaments shopornaments top-ornaments menu-desserts menudesserts kitchen-tailor kitchentailor who-reads whoreads who-rents music-until opus-syria kids-lutfi abbaslutfi rabbit-chow orbit-charger sharm-outlet sharmoutlet sharm-otel sharm-hotel farah-balqa farahbalqa sabah-baladi salah-balloons barakah-bakery barakahbakery barakah-baby shafiqah-bazaar yaman-yakout roman-yakin hekmet-nakhleh hishmit-nakheel mandil-dokkan el-2a7bab el2a7bab glass-holder basta-rda book-signing signing-day sussex glass kosher-food koshary-tahrir kosmo-shop nikah-cards unik-gifts niko-shoes nike-jo kalbo-cafe zebra-toys tizian-art maskan harshita dukkan-ali".split(" ");
const BAD = "my-fuck-shop fu-ck f-u-c-k motherf-ucker shit shitshop bullshit bull-shit bull-sh-it sh-it s-h-i-t shi-t shi-tty s-hitty bullshi-t holyshit horseshit bitch my-bitches bi-tch b-i-t-c-h bas-tard cu-nt pus-sy porn freeporn po-rn slutty slu-ts wh-ore who-res nigga ass-hole hen-tai dil-do boo-bs horny hor-ny sendnudes nu-des sharmoota shar-moota sharmota sharmouta sharmo6a manyak ya-manyak yamanyak man-yak metnak mitnaka qah-ba kahba 9a7-ba el2a7ba ahbal ya-ahbal ah-bal kos-omak ibn-el-kalb kos best-tits nik xxx signin sign-in my-signin mysignin sign-in-now s-i-g-n-i-n login my-login secure-log-in help-center customer-care reset-password dukkan-team pay-dukkan bastah-support".split(" ");

describe("a new store link", () => {
  it.each(GOOD)("%s may be chosen", (s) => expect(isNewSlug(s)).toBe(true));
  it.each(BAD)("%s is refused", (s) => expect(isNewSlug(s)).toBe(false));
});

it("sign-in never goes on to an address that starts with two slashes", () => {
  for (const x of ["/.//support", "/.//orders", "/dashboard/..//orders", "/%2e//orders"]) expect(dashboardNext(x), x).toBeNull();
  expect(dashboardNext("/orders?id=5#top")).toBe("/orders?id=5#top");
});
