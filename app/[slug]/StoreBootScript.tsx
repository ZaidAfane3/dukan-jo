"use client";

import { useRef } from "react";
import { useServerInsertedHTML } from "next/navigation";

/** A small script for the store's first page load (app/[slug]/page.tsx: show a page drawn in English, or a store in Arabic
    only, as soon as it arrives). It goes into the page's HTML as the server sends it, ahead of the store, so it runs before
    the first paint, as before; it is not part of the React tree, so the browser's React never draws a <script> of its own
    (React warned on every English store page that a script drawn in the browser never runs). Sent once. */
export function StoreBootScript({ code }: { code: string }) {
  const sent = useRef(false);
  useServerInsertedHTML(() => {
    if (sent.current) return null;
    sent.current = true;
    return <script dangerouslySetInnerHTML={{ __html: code }} />;
  });
  return null;
}
