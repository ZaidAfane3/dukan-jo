import { readCookie } from "@/components/legacyNames";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { safeNext } from "@/components/diwan/safeNext";
import { STAFF_COOKIE, staffFromToken } from "@/server/staff";
import { LoginForm } from "./LoginForm";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  /* Arabic first, ending in Diwan's name; LoginForm sets it again in the staff's language */
  title: "تسجيل الدخول · ديوان",
  robots: { index: false, follow: false },
};

/* Staff sign-in, outside the console's frame. Someone already signed in (with the 2-step code) goes straight in, to the
   page they were sent here from (?next=, a Diwan page only: components/diwan/safeNext.ts). */
export default async function DiwanLoginPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const s = await staffFromToken(readCookie(await cookies(), STAFF_COOKIE)).catch(() => null);
  const next = (await searchParams).next;
  if (s?.verified) redirect(safeNext(typeof next === "string" ? next : null));
  return <LoginForm />;
}
