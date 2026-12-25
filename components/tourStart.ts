import { accountChanged, tourWritten } from "./accountChange";
import type { Lang } from "./content";
import { demoSeed } from "./demoData";
import { DEMO_SEED_VERSION, installAccounts, installTour, langKept } from "./demoSandbox";
import { demoActive, dropTour, guideStoreOn, takeTourStorage, writeTour, type Tour } from "./pageStorage";

/* What writes the tour's made-up store (demoData.ts), for the merchant's pages only: every other page has only
   demoSandbox.ts, without that data */

const freshTour = (lang: Lang): Tour => ({ ...demoSeed(lang), v: DEMO_SEED_VERSION, lang });

/** Starts the tour with fresh made-up data, in the given language. */
export const startDemo = (lang: Lang) => writeTour(freshTour(lang), "1");

/* Behind the welcome guide, for someone not signed in (owner, 25 Dec 2026): his store is empty, so the pages show the
   tour's orders and products while the guide explains them. The page is not loaded again: everything kept in memory is
   forgotten, as for another account, and DemoBoot.tsx MerchantPages builds the pages anew. His own store is not touched. */
export function startGuideStore() {
  if (demoActive()) return;
  const t = freshTour(langKept());
  writeTour(t, "guide");
  /* storage blocked: the guide goes on over his own store */
  if (!demoActive()) return;
  takeTourStorage(t);
  accountChanged();
}
/** The guide closed: his own store is back */
export function endGuideStore() {
  if (!guideStoreOn()) return;
  dropTour();
  takeTourStorage(null);
  installAccounts();
  accountChanged();
}

/** Writes the tour's data again in another language (the visitor switched language). Edits made in the tour are dropped. */
export function reseedDemo(lang: Lang) {
  writeTour(freshTour(lang));
  tourWritten();
}

/** Called before a merchant's page reads its data. Does nothing unless the tour is running. */
export const installDemoIfActive = () => installTour(freshTour);
