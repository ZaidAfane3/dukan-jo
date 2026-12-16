/* Shown only for the moment before the store's own rows are read (app/[slug]/page.tsx): nothing is known of the store yet,
   so nothing is drawn (no made-up store shape that the real one would then replace). As soon as the rows are in, the page
   sends the store's own loading screen, drawn from its design (StorefrontTheme `skeleton`). */
export default function Loading() {
  return <div role="status" aria-label="Loading" className="min-h-screen" />;
}
