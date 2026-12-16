import type { MetadataRoute } from "next";

/* The web app manifest (/manifest.webmanifest): lets a merchant add Bastah's dashboard to a phone's home screen, where it
   opens on its own like an app, with Bastah's name, icon and colour. The icon is always the Lavender app icon
   (public/brand/bastah-app-icon-lavender.svg, also app/icon.svg): public/icon-192.png and icon-512.png drawn from it, and
   public/icon-maskable-512.png with square corners (the phone cuts its own shape; the mark already sits in the safe area).
   Theme Lavender, splash background Dark (brand kit). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "بسطة | لوحة متجرك",
    short_name: "بسطة",
    description: "أدِر متجرك الإلكتروني من هاتفك: الطلبات والمنتجات والتصميم والتوصيل.",
    id: "/dashboard",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    dir: "rtl",
    lang: "ar",
    theme_color: "#ae72ff",
    background_color: "#1f0433",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
