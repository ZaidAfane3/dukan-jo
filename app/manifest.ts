import type { MetadataRoute } from "next";

/* The web app manifest (/manifest.webmanifest): lets a merchant add Dukkan's dashboard to a phone's home screen, where it
   opens on its own like an app, with Dukkan's name, icon and colour. Icons: public/icon-192.png and icon-512.png, drawn
   from app/icon.svg. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "دكان | لوحة متجرك",
    short_name: "دكان",
    description: "أدِر متجرك الإلكتروني من هاتفك: الطلبات والمنتجات والتصميم والتوصيل.",
    id: "/dashboard",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    dir: "rtl",
    lang: "ar",
    theme_color: "#e67726",
    background_color: "#f8f5ef",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
    ],
  };
}
