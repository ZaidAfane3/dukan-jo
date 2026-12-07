"use client";

import { bi, PageCta, PageHero } from "./parts";


export function AboutPage() {
  return (
    <>
      <PageHero crumbs={[{ label: bi("About", "من نحن") }]} eyebrow={bi("About", "من نحن")} title={{ before: bi("Test", "تجربة"), highlight: bi("page", "صفحة"), after: bi(".", ".") }} lead={bi("Lead.", "نص.")} />
      <PageCta />
    </>
  );
}
