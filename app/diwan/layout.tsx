import type { Metadata } from "next";

/* Diwan's own tab icons and home-screen app (the owner's Diwan logo, 18 Dec 2026: public/diwan/, the files kept as they
   came). Named here so every Diwan page, its sign-in included, shows Diwan's icon instead of Bastah's (app/layout.tsx):
   the SVG icon, the 32px PNG for browsers that can't draw it, the 180px one for an iPhone's home screen, and Diwan's own
   web app manifest (public/diwan/manifest.webmanifest: the 192 and 512 PNGs, opening on /diwan). The merchant's
   dashboard and the stores keep Bastah's. */
export const metadata: Metadata = {
  icons: {
    icon: [
      { url: "/diwan/svg/diwan-icon.svg", type: "image/svg+xml" },
      { url: "/diwan/png/diwan-icon-32.png", sizes: "32x32", type: "image/png" },
    ],
    apple: [{ url: "/diwan/png/diwan-icon-180.png", sizes: "180x180" }],
  },
  manifest: "/diwan/manifest.webmanifest",
};

export default function DiwanRootLayout({ children }: { children: React.ReactNode }) {
  return children;
}
