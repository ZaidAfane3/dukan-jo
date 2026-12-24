"use client";

import { useEffect, useState } from "react";
import { DashboardBar } from "./DashboardBar";
import { usePrefs } from "./Prefs";
import { SectionReports } from "./OldReports";
import { ReportsOverview } from "./ReportsOverview";
import "./reports.css";

/** /reports: the Reports page. The older section reports (/reports?section=…, which nothing links to any more)
    keep the page that was here before (OldReports.tsx), until the owner decides whether to delete them. The platform
    tour shows the new page too, with the made-up store's orders (owner, 18 Dec 2026: "why is Reports the old one"). */
export function Reports() {
  const { lang } = usePrefs();
  /* null until the browser has read the address and whether the tour is on */
  const [view, setView] = useState<"new" | "old" | null>(null);
  useEffect(() => setView(new URLSearchParams(window.location.search).has("section") ? "old" : "new"), []);
  if (view === "old") return <SectionReports />;
  return (
    <div className="dash min-h-screen bg-page">
      {/* one side-menu entry, «التقارير», with no tabs under it (the mock-up) */}
      <DashboardBar active="reports" subtabs={[]} activeSub={0} />
      <main data-lang-fade className="mx-auto max-w-[1720px] px-5 py-8 md:px-10">
        {view && <ReportsOverview lang={lang} />}
      </main>
    </div>
  );
}
