import { StorePreviewLoading } from "../store/StorePreview";

/* Shown while the preview opens: a spinner that says so (QA: about 5 seconds with no sign that it was loading); nothing in
   place of his store, whose design is only in his browser (no made-up store shape) */
export default function Loading() {
  return <StorePreviewLoading />;
}
