"use client";

import { useParams } from "next/navigation";
import { useSiteLang } from "@/components/useSiteContent";
import type { Bi } from "./words";

/** Words of a loading screen (components/site/SiteSkeleton.tsx) in the language on screen, like the page's own: they are
    never seen (they turn into bars), but they give each bar the length of the real line */
export function W({ t }: { t: Bi }) {
  return <>{t[useSiteLang()]}</>;
}

/** The loading screen of /industries/<slug>: a loading screen gets no address, so the one of the industry being opened
    is picked here from the ones drawn on the server (app/industries/[slug]/loading.tsx) */
export function BySlug({ views }: { views: Record<string, React.ReactNode> }) {
  const slug = useParams<{ slug?: string }>()?.slug ?? "";
  return <>{views[slug] ?? Object.values(views)[0]}</>;
}
