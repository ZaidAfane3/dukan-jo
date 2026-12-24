/* Shown only while the page itself is put together: which store it shows is not known yet, so nothing is drawn (no
   made-up store shape). The page's first HTML is the store's own loading screen when the address names one
   (StorePreview). */
export default function Loading() {
  return <div role="status" aria-label="Loading" className="min-h-screen bg-white" />;
}
