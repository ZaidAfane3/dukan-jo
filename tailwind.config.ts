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
        "sf-text": mix("sf-text"),
        "sf-primary": mix("sf-primary"),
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
