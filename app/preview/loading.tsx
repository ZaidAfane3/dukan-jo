import { StorePreviewLoading } from "../store/StorePreview";

/* Shown while the preview opens: its bar on top as it will be (so nothing moves when the store comes), and nothing in place
   of his store, whose design is only in his browser (no made-up store shape) */
export default function Loading() {
  return <StorePreviewLoading />;
}
