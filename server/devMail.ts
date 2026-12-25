/* Where email is not set up, only the developer's server goes on: it writes in its console what would have been sent. */

export const isDev = () => process.env.NODE_ENV !== "production";

/** What the development console shows of an address: enough to tell tries apart */
export const masked = (to: string) => `${to.split("@")[0]?.slice(0, 1) ?? ""}…@${to.split("@")[1] ?? ""}`;
