import type { Config } from "tailwindcss";

const channel = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;
/* The storefront's colors are hex codes in CSS variables, so they fade with color-mix (text-sf-text/45) */
const mix = (name: string) => `color-mix(in srgb, var(--${name}) calc(<alpha-value> * 100%), transparent)`;

const config: Config = {
  /* Dukkan has no dark mode (owner, 13 Dec 2026): every page is light. This stays on a selector nothing sets, because
     without it Tailwind's default would make any dark: class follow the device's dark setting */
  darkMode: ["selector", "[data-no-dark-mode]"],
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        fg: channel("fg"),
        ink: channel("ink"),
        muted: channel("muted"),
        primary: channel("primary"),
        deep: channel("deep"),
        soft: channel("soft"),
        card: channel("card"),
        page: channel("page"),
        bar: channel("bar"),
        onink: channel("on-ink"),
        brand: channel("brand"),
        "brand-2": channel("brand-2"),
        "brand-deep": channel("brand-deep"),
        "brand-light": channel("brand-light"),
        "brand-pale": channel("brand-pale"),
        "brand-mist": channel("brand-mist"),
        "brand-ink": channel("brand-ink"),
        "brand-dark": channel("brand-dark"),
        /* the merchant dashboard's espresso set (app/globals.css, redesign mock-up 13 Dec 2026) */
        "dk-ink": channel("dk-ink"),
        "dk-ink-2": channel("dk-ink-2"),
        /* the main dark buttons (globals.css --dk-btn-ink): bg-btn-ink, and hover:bg-btn-ink-hover */
        "btn-ink": channel("dk-btn-ink"),
        "btn-ink-hover": channel("dk-btn-ink-hover"),
        "dk-muted": channel("dk-muted"),
        "dk-line": channel("dk-line"),
        "dk-soft": channel("dk-soft"),
        /* the row under the mouse or the arrow keys in a dropdown (globals.css --dk-hover) */
        "dk-hover": channel("dk-hover"),
        "dk-cream": channel("dk-cream"),
        "dk-tint": channel("dk-tint"),
        "dk-brand-ink": channel("dk-brand-ink"),
        "dk-good": channel("dk-good"),
        "dk-good-tint": channel("dk-good-tint"),
        "dk-bad": channel("dk-bad"),
        "dk-bad-tint": channel("dk-bad-tint"),
        "dk-warn": channel("dk-warn"),
        "dk-warn-tint": channel("dk-warn-tint"),
        "sf-text": mix("sf-text"),
        "sf-primary": mix("sf-primary"),
      },
      /* the dashboard's two faces (mock-up html:17-19): Readex Pro for titles and buttons, IBM Plex Sans Arabic for text */
      fontFamily: {
        display: ["var(--font-sans)", "var(--font-plex)", "system-ui", "sans-serif"],
        body: ["var(--font-plex)", "var(--font-sans)", "system-ui", "sans-serif"],
      },
      /* "transition" also carries `scale`, so the press in globals.css eases on every button that already has a
         transition, without touching its hover lift (scale and transform add up) */
      transitionProperty: {
        DEFAULT: "color, background-color, border-color, text-decoration-color, fill, stroke, opacity, box-shadow, transform, filter, -webkit-backdrop-filter, backdrop-filter, scale",
      },
      keyframes: {
        pop: { from: { opacity: "0", transform: "scale(0.6)" }, to: { opacity: "1", transform: "scale(1)" } },
        fadeIn: { from: { opacity: "0", transform: "translateY(8px)" }, to: { opacity: "1", transform: "none" } },
        /* the mock-up's entrance (.reveal): a card rises 14px into place while it fades in */
        rise: { from: { opacity: "0", transform: "translateY(14px)" }, to: { opacity: "1", transform: "none" } },
      },
    },
  },
  plugins: [],
};
export default config;
