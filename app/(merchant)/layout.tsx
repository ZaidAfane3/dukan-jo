import { MerchantPages } from "@/components/DemoBoot";

/* The merchant's own pages: his dashboard, the designer, signing in, the tour. They bring the merchant's part of every
   page with them (components/Boot.tsx), which the website and the public stores go without. The folder is not in their
   addresses. A page anyone opens belongs outside it; a new page of the dashboard goes here. */
export default function MerchantLayout({ children }: { children: React.ReactNode }) {
  return <MerchantPages>{children}</MerchantPages>;
}
