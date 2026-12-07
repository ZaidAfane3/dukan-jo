"use client";

import type { ReactNode } from "react";
import type { PublicSettings } from "./diwan/platformSettings";
import { SupportSeedContext } from "./platformPublic";

/** Hands the page the support contact the server read (components/HomePage.tsx), for useSupportContact */
export function SupportSeed({ value, children }: { value: PublicSettings["support_contact"] | null; children: ReactNode }) {
  return <SupportSeedContext.Provider value={value}>{children}</SupportSeedContext.Provider>;
}
