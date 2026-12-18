# Dukkan: notes for Claude

## Search engine and AI files: keep them in step with the website

Whenever a public page of the website is added, removed, renamed or moved (the landing page, `components/site/` pages,
privacy/terms, or any other page anyone can open without signing in), update all three in the same change:

- `app/sitemap.ts`: the page's address (and its `/en` twin), with its language alternates. Website pages come from
  `components/site/sitePages.ts` (`SITE_PAGES`): add the page there and the sitemap follows.
- `app/robots.ts`: public pages stay open; a new private top-level page (dashboard, Diwan, anything signed-in) goes in
  `PAGES` so crawlers stay out. Keep its comment's list of open pages accurate.
- `public/llms.txt`: the "Key links" list (and the facts above it if what Dukkan offers changed).

A new top-level address also goes in `components/safe.ts` (`PAGES_ADDED_LATER` and `APP_PAGES`) so no store can take
that name.

## README: keep it up to date

Whenever a change adds, removes, renames or moves something the README describes, update `README.md` in the same pull
request: features and pages, commands, environment variables, the project structure, the store design / themes /
tour notes, deploying (Node version, Dockerfile, pipeline), and the logos table (a logo added, removed or replaced gets
its row changed). The README describes what is true on `main` today; no plans or history.

## Brand colours (Bastah, 16 Dec 2026)

The product is Bastah («بسطة», feminine in Arabic). Its colours are purple; the old orange/espresso Dukkan palette is gone.
Every colour comes from a token in `app/globals.css` (`:root`, RGB channel triples) exposed in `tailwind.config.ts`;
never add a hard-coded hex in a component (exceptions with a comment: emails, PDFs/print pages, QR/canvas code, saved
store colours, which can't read CSS variables).

| Name | Hex | Role |
|---|---|---|
| Lavender | `#AE72FF` | primary fills: buttons, active/selected, chart highlight (`bg-ink`, `bg-brand`) |
| Royal | `#3C1C54` | deep purple surfaces (`royal`) |
| Dark | `#1F0433` | main text, darkest surfaces, dark buttons (`fg`, `dk-ink`) |
| Silver | `#E8E4EB` | card borders, chips, quiet fills (`silver`, `dk-line`) |
| Neutral | `#F5F4F6` | page background (`bg-page`) |
| White | `#FFFFFF` | cards, inputs, dialogs |
| Emerald | `#9EEC98` | success fill with Dark text, accent on dark (`success-fill`) |

Supporting shades: Purple text `#6D33D6` (`primary`: links, coloured text, focus rings), Muted text `#6A5C78`,
Lavender hover `#9F5FF5` (`deep`), Lavender tint `#DCC6FF`, Lavender wash `#F3ECFF`, Emerald tint `#DAF8D8`,
Success text `#1B6E37`, Line `#D9D2DF` (`divider`), Control border `#8E7FA0` (`control`).

Rules:
- Lavender and Emerald are never text or thin icons on light surfaces: use Purple text / Success text there.
- Text on a Lavender fill is Dark, never white: primary button = `bg-ink text-onink hover:bg-deep`.
- Inputs, checkboxes, radios and switch edges use `border-control`; Silver/Line are only for decorative lines.
- Focus rings: 2px Purple text on light, Lavender on Dark/Royal.
- Switches ON: Lavender track, white knob.
- Two-tone icons: `var(--icon-line)` (Dark) stroke + one `var(--icon-tint)` (Lavender tint) shape, no tiles.
- Error/warning reds and ambers are separate and stay as they are; an orange "pending"/objection status pill is a status
  colour, not the brand.
- Merchant store theme colours (`--sf-*`, sold themes, colours merchants pick) are theirs; only the default offered to a
  new store is Lavender `#ae72ff`.
