/* The colour of the monthly goal's bar on the merchant home page (components/Dashboard.tsx). He types a hex code; left
   empty, the bar is espresso brown. A "seen-" key, so it is kept on the server with the rest of his store, which keeps it
   only while Diwan lets merchants choose one (platform setting home_options.goalColor: app/api/store). */

export const GOAL_COLOR_KEY = "seen-goal-color";

/** A typed code is a hex colour: 3 or 6 hex digits, with or without "#" */
export const goalHexOk = (v: string) => /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v.trim());

/** A typed code as it is kept: "#" and 6 lower-case digits (a 3-digit code doubled), or "" for none */
export function goalHexNorm(v: string): string {
  let t = v.trim().replace(/^#/, "").toLowerCase();
  if (t.length === 3) t = t.replace(/./g, "$&$&");
  return `#${t}`;
}

/** A saved value as it may be kept: a hex code made whole, or "" (espresso brown) for anything else */
export function cleanGoalColor(v: unknown): string {
  return typeof v === "string" && goalHexOk(v) ? goalHexNorm(v) : "";
}
