import { tourWritten } from "./accountChange";
import type { Lang } from "./content";
import { demoSeed } from "./demoData";
import { DEMO_SEED_VERSION, installTour } from "./demoSandbox";
import { writeTour, type Tour } from "./pageStorage";

/* What writes the tour's made-up store (demoData.ts), for the merchant's pages only: every other page has only
   demoSandbox.ts, without that data */

const freshTour = (lang: Lang): Tour => ({ ...demoSeed(lang), v: DEMO_SEED_VERSION, lang });

/** Starts the tour with fresh made-up data, in the given language. */
export const startDemo = (lang: Lang) => writeTour(freshTour(lang));

/** Writes the tour's data again in another language (the visitor switched language). Edits made in the tour are dropped. */
export function reseedDemo(lang: Lang) {
  writeTour(freshTour(lang));
  tourWritten();
}

/** Called before a merchant's page reads its data. Does nothing unless the tour is running. */
export const installDemoIfActive = () => installTour(freshTour);
