/* The product kinds' icons (safeOrder.ts PRODUCT_KINDS), one per kind card: a parcel (a usual product), a shirt
   (clothing), a shoe (shoes), a download (digital), a calendar with a tick (services and bookings). Two-tone (the icon
   rule): `line` is the dark outline, `tint` the one pale closed shape under it. Used by the product form's kind cards
   (components/Products.tsx) and the setup's first product (components/Onboarding.tsx). */
import type { ProductKind } from "./safeOrder";

export type KindIcon = { line: string; tint: string };

const boxTint = "M12.9075 2.2178L20.9075 6.2914C21.5779 6.6328 22 7.3214 22 8.0737L22 15.9263C22 16.6786 21.5779 17.3672 20.9075 17.7086L12.9075 21.7822C12.3373 22.0726 11.6627 22.0726 11.0925 21.7822L3.0925 17.7086C2.4221 17.3672 2 16.6786 2 15.9263L2 8.0737C2 7.3214 2.4221 6.6328 3.0925 6.2914L11.0925 2.2178C11.6627 1.9274 12.3373 1.9274 12.9075 2.2178Z";
const shirt = "M9 3.5L4 6L2.5 10.5L5.5 12L6.5 10.5V20.5H17.5V10.5L18.5 12L21.5 10.5L20 6L15 3.5C15 5.1569 13.6569 6.5 12 6.5C10.3431 6.5 9 5.1569 9 3.5Z";
const shoe = "M2.5 17V7.5C2.5 6.9477 2.9477 6.5 3.5 6.5H7C7.5 9 9.3 10.5 12 10.8L17.6 12.2C19.6 12.7 21 14.5 21 16.5V17Z";

export const KIND_ICONS: Record<ProductKind, KindIcon> = {
  standard: { tint: boxTint, line: `M2.3084 7.0066L12 12M12 12L21.6916 7.0066M12 12L12 22M7 4.3017L17 9.4239${boxTint}` },
  clothing: { tint: shirt, line: `${shirt}M6.5 10.5V7.5M17.5 10.5V7.5` },
  shoes: { tint: shoe, line: `${shoe}M2.5 17V19.5H21V17M10.5 10.6L11.7 8.6M13.8 11.3L15 9.3` },
  digital: { tint: "M4 15.5H20V18C20 19.1046 19.1046 20 18 20H6C4.8954 20 4 19.1046 4 18Z", line: "M12 3.5V14.5M7.5 10L12 14.5L16.5 10M4 15.5V18C4 19.1046 4.8954 20 6 20H18C19.1046 20 20 19.1046 20 18V15.5" },
  service: { tint: "M3.5 7C3.5 5.8954 4.3954 5 5.5 5H18.5C19.6046 5 20.5 5.8954 20.5 7V10H3.5Z", line: "M5.5 5H18.5C19.6046 5 20.5 5.8954 20.5 7V18C20.5 19.1046 19.6046 20 18.5 20H5.5C4.3954 20 3.5 19.1046 3.5 18V7C3.5 5.8954 4.3954 5 5.5 5ZM3.5 10H20.5M8 3V7M16 3V7M9 15L11 17L15 13" },
};
