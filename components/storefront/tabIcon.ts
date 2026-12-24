import { useEffect } from "react";
import { safeStoredImage } from "../safe";

/** The store's own tab icon in place of Bastah's while its page is open (only picture data or the site's own file, never
    another site's or a javascript: address) */
export function useTabIcon(favicon: string | undefined) {
  useEffect(() => {
    const icon = safeStoredImage(favicon);
    if (!icon) return;
    const old = Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel~="icon"]'));
    old.forEach((l) => l.remove());
    const link = document.createElement("link");
    link.rel = "icon";
    link.href = icon;
    document.head.appendChild(link);
    return () => {
      link.remove();
      old.forEach((l) => document.head.appendChild(l));
    };
  }, [favicon]);
}
