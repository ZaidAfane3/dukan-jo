import { JORDAN_TZ } from "@/components/jordanTime";

/* Jordan's days and months inside a query: the one place SQL names the time zone (sharedRules.test.ts), as
   components/jordanTime.ts is for the pages. `at`, `day`: a piece of SQL, never a value from outside. */

/** A moment as Jordan's clock shows it (a timestamp with no zone) */
export const jordanClock = (at: string) => `(${at} AT TIME ZONE '${JORDAN_TZ}')`;
/** The moment Jordan's clock shows a timestamp with no zone, or a date's midnight */
export const jordanMoment = (clock: string) => `((${clock})::timestamp AT TIME ZONE '${JORDAN_TZ}')`;
/** Jordan's date at a moment */
export const jordanDate = (at: string) => `${jordanClock(at)}::date`;
/** Today's date in Jordan */
export const JORDAN_TODAY = jordanDate("now()");
/** The first moment of Jordan's day or month that `at` is in */
export const jordanStart = (unit: "day" | "month", at = "now()") => jordanMoment(`date_trunc('${unit}', ${jordanClock(at)})`);
