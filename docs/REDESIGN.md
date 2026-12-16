# Redesign: the new Bastah look

Reference: the proposed preview at https://dukkan-preview.pages.dev/en/ (Arabic: https://dukkan-preview.pages.dev/).
It is a static Astro mock-up. We rebuild its **style** inside our Next.js app, with live data and working pages. We do not copy its HTML. We take only the look and apply it to every page.

## What is different from our current design

| | Now (main) | Preview (target) |
|---|---|---|
| Main colour | Orange `#b85c17` fills buttons, panels and the sidebar | Near-black ink `#0e0e0c` for text, dark sections and buttons. Orange `#e67726` is an **accent only** (one word in a heading, links, check icons, one feature card) |
| Page background | Warm off-white `#f8f5ef`, pale orange `#f6e8db` | Pure white `#ffffff`, with bands of soft grey `#f5f5f2`. Lines are `#e7e7e3`, muted text `#62625d`, success `#1f7a4d` |
| Orange shades | many (`--brand-light/pale/mist`) | `--brand #e67726`, `--brand-deep #c4621c` (hover), `--brand-ink #8f4512` (text on tint), `--brand-tint #fdebdc` (pills) |
| Fonts | Readex Pro for everything | Headings in **Readex Pro 600-700**, tight line height and slightly negative letter spacing. Body in **IBM Plex Sans Arabic**. One highlighted word per heading in an **italic serif** in orange (Amiri for Latin, Aref Ruqaa for Arabic) |
| Corners | mixed | `--r-sm 10px` (inputs, small chips), `--r 18px` (cards), `--r-lg 28px` (big panels, bento cards) |
| Shadows | flat or single | two layers: `0 1px 2px rgba(14,14,12,.06), 0 12px 40px -12px rgba(14,14,12,.18)`; large: `0 2px 4px …, 0 40px 80px -24px rgba(14,14,12,.28)` |
| Motion | the Salla-style language switch | the same easing everywhere: `cubic-bezier(.22,1,.36,1)`, plus a small spring `cubic-bezier(.34,1.56,.64,1)` for floating cards and toasts. Respect reduced motion |
| Width | various | content inside a `1240px` wrap |
| Buttons | filled orange buttons | the main call to action is a **text link with an arrow** in orange ("Create your store for free →"). The second one is a black text link. Filled black pill buttons are kept for forms and dashboard actions |
| Section labels | none | a small **pill eyebrow** above every heading: tint background, orange dot and text ("● Checkout") |
| Lists | plain | check-lists with an outlined orange circle check |

The site's colours are the Espresso palette (app/globals.css), not the preview's neutral ink.

## Patterns to reuse on every page

1. **Header:** white and sticky with a hairline bottom border. Logo on the start side. Menus with a mega dropdown (an icon, a title and a one-line description). On the end side: language switch (globe icon), "Log in", and "Start free" in orange.
2. **Hero:** a centred eyebrow pill, a very large display heading with one orange italic-serif word, a muted subtitle (max ~560px), two text-link CTAs, and a trust line with a shield icon. Below it a product shot: a browser frame around the **real** dashboard, a phone with the **real** store, and 1-2 floating cards that move in with the spring easing ("Paid with CliQ", "Bastah Ship").
3. **Logo strip:** payment methods in grey (Visa, Apple Pay, CliQ, cash on delivery).
4. **Bento grid:** soft-grey cards with a 28px radius, an icon tile, a title, two lines of text and a "More on … →" link. One card is black ("Design") and one is orange ("Payments"). Big cards hold a live mini screenshot.
5. **Split sections:** on a soft-grey band, alternating sides. Eyebrow, big heading, a check-list, and an "Explore … →" link. On the other side, an illustration card: a phone mock-up with a floating card, or an order timeline card (Confirmed, Preparing, Shipped, Delivered with orange checks).
6. **Dark section:** `#0e0e0c` with a faint repeating icon-grid pattern and white text. Theme cards carry a dark glass label at the bottom (name, one line, arrow).
7. **FAQ, final CTA and footer:** the footer is dark with the same pattern and 4 columns (Solutions, Industries, Resources, Your account).
8. **Dark mode:** removed (owner, 13 Dec 2026): Bastah is always light. Earlier plan: the preview has none, but ours stays. The same tokens map to dark values: page `#0e0e0c`, cards `#181816`, lines `#2b2b28`, the same orange.

## The prompt (paste to the agent building it)

```
Redesign Bastah in the style of https://dukkan-preview.pages.dev/en/ (and its Arabic version at /). Open both and study
them first: screenshot them at 1440px and 390px wide. That site is a static mock-up. Do NOT copy its HTML, its Astro
code, its text or its numbers. Rebuild its LOOK inside our Next.js app, on our real data and working pages, and carry
the same style to every page it doesn't show.

Read docs/REDESIGN.md first: the "What is different" table and the "Patterns" list are the spec.

Rules:
1. Tokens first. Put every colour, radius, shadow, easing, width and font in app/globals.css (and tailwind.config.ts)
   as CSS variables. Light values as in the table, and a dark-mode set for each. Components use the tokens only, no
   hard-coded hex values. Keep the variable names our components already use where possible (map --primary, --ink,
   --page, --soft, --card, --muted to the new values), so pages change by token before anything is rewritten.
2. Fonts: add IBM Plex Sans Arabic as the body font, keep Readex Pro for headings, and add the italic-serif accent
   (Amiri for Latin, Aref Ruqaa for Arabic). Load them with next/font, as app/layout.tsx does already.
3. Build shared parts once in components/ui (Eyebrow, Display heading with an <Accent> word, TextLinkCTA, CheckList,
   BentoCard, SplitSection, DarkPatternSection, FloatingCard, BrowserFrame, PhoneFrame). Then use them on the home
   page (/ and /en), sign-up and log-in, /your-store, /privacy, /terms and the 404 page.
4. Dashboard and Diwan get the same tokens, radii, shadows and fonts: a white page with soft-grey panels, black primary
   buttons, and orange only for accents and the active item. Keep their layout and every feature exactly as they are.
5. Store themes (the customer-facing stores) are NOT part of this. Leave components/storefront alone.
6. Everything in Arabic (RTL) and English (LTR). Every new text goes in both languages in our content files. Use
   logical CSS properties (start/end, ms/me, ps/pe), so the layout mirrors correctly in RTL. Arabic headings use the
   Arabic accent font for the highlighted word.
7. Product shots must be live, not pictures: render the real dashboard and store components (sample data, read-only)
   inside BrowserFrame/PhoneFrame, or use screenshots we generate from our own app. Never use the preview's images.
8. Keep everything that works now: every link, form, the language switch and its animation, the
   sign-in gate, the SEO tags, JSON-LD, the FAQ data and the analytics. No change to the database, the API, the
   Dockerfile or the pipeline.
9. Every claim on the page (registration number, prices, delivery price, counters) comes from our own code and
   settings. Never take it from the preview.
10. Motion: the easings from the tokens; floating cards spring in once when scrolled into view; nothing moves with
    prefers-reduced-motion.
11. Check at 1440, 1024 and 390 px, in Arabic and English, light and dark. Screenshot each page next to the preview,
    and fix anything that doesn't match before saying it is done.

Work page by page in this order: tokens and fonts → shared parts → home (/ and /en) → sign-up/log-in → small public
pages → dashboard → Diwan. Commit after each step on the Redesign branch.
```
