/* The Settings form against the server's profile (safeAccount.ts): what a save sends, and what a late answer may replace */
import { expect, it } from "vitest";
import { profileChanges, profileFollows, type Profile } from "./safeAccount";

/* a tab just signed in: only the name, email and mobile are known */
const tab: Profile = { name: "Sara", email: "sara@example.test", phone: "790000000", dob: "", gender: "", city: "" };
const saved: Profile = { ...tab, dob: "1990-01-02", gender: "female", city: "Amman" };

it("sends only what he changed, so details that never loaded are not sent empty", () => {
  expect(profileChanges({ ...tab, name: "Sara Omar" }, tab)).toEqual({ name: "Sara Omar" });
  expect(profileChanges(tab, tab)).toEqual({});
  expect(profileChanges({ ...saved, city: "" }, saved)).toEqual({ city: "" });
  expect(profileChanges({ ...tab, phone: "791111111" }, tab, { ...tab, phone: "+962791111111" })).toEqual({ phone: "+962791111111" });
});
it("typed before the profile arrived: that field stays, the others fill in", () => {
  const now = profileFollows({ ...tab, name: "Sara Omar" }, tab, saved);
  expect(now).toEqual({ ...saved, name: "Sara Omar" });
  expect(profileChanges(now, saved)).toEqual({ name: "Sara Omar" });
});
it("typed while a save ran: it stays and is still unsaved", () => {
  const sent = { ...saved, name: "Sara Omar" };
  const now = profileFollows({ ...sent, city: "Irbid" }, sent, sent);
  expect(profileChanges(now, sent)).toEqual({ city: "Irbid" });
});
