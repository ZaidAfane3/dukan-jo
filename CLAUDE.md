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
