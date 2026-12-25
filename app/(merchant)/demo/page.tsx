"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { DemoSkeleton } from "./DemoSkeleton";
import { isGuest } from "@/components/guest";
import { timeoutSignal } from "@/components/timeoutSignal";
import { startDemo } from "@/components/tourStart";
import { usePrefs } from "@/components/Prefs";

/* The tour is for signed-in merchants and guests: anyone else is sent to log in first. A visitor with neither a session
   cookie nor the guest mark never gets here (middleware.ts sends him to sign in). This tab knows of a sign-in made in it
   (the mark SignupForm.tsx sets); in another tab the server says whether the cookie is still good. */
async function mayTour(): Promise<boolean> {
  try {
    if (sessionStorage.getItem("seen-signed-in") === "1") return true;
  } catch {
    /* storage unavailable */
  }
  if (isGuest()) return true;
  try {
    const r = await fetch("/api/auth/me", { credentials: "same-origin", cache: "no-store", signal: timeoutSignal(10_000) });
    return r.ok || r.status >= 500;
  } catch {
    /* no answer: nothing of the tour is his or is saved */
    return true;
  }
}

/* The platform tour starts in the dashboard of a made-up perfume store, so a visitor sees how a
   merchant manages a store. The tour's data is separate from anything saved in this browser. */
export default function DemoPage() {
  const router = useRouter();
  const { lang } = usePrefs();
  useEffect(() => {
    let left = false;
    void mayTour().then((yes) => {
      if (left) return;
      if (!yes) return window.location.replace("/signup?next=demo");
      startDemo(lang);
      /* A full load, so every page starts from the tour's data */
      window.location.replace("/dashboard");
    });
    return () => {
      left = true;
    };
  }, [lang, router]);
  return <DemoSkeleton />;
}
