"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { merchantCall, onServer } from "./merchantApi";
import { demoActive } from "./demoSandbox";
import { tourVisitStats } from "./demoData";
import type { VisitStats } from "./visitStats";

/* The merchant's pages read his store's visitor numbers here (components/visitStats.ts has what they mean). The public store
   tells the server about each page a visitor opens: sendVisit.ts */

/** The signed-in merchant's visitor numbers, read again every minute while the page is open and in view. null while
    they load, or when there is nothing to read (signed out, the tour, the server not reachable). `on`: the store is a
    signed-in one, so its visitors are counted. */
export function useStoreVisits(): { stats: VisitStats | null; on: boolean; loaded: boolean; reload: () => Promise<void> } {
  const [stats, setStats] = useState<VisitStats | null>(null);
  const [on, setOn] = useState(false);
  const [loaded, setLoaded] = useState(false);
  /* one read at a time: the minute timer and coming back to the tab never pile reads up behind a slow server */
  const busy = useRef(false);
  const reload = useCallback(async () => {
    if (!onServer() || busy.current) return;
    busy.current = true;
    try {
      const r = await merchantCall("/api/visits", "GET");
      if (r?.status === 200 && r.data.result === "ok" && r.data.stats) setStats(r.data.stats as VisitStats);
    } finally {
      busy.current = false;
      setLoaded(true);
    }
  }, []);
  useEffect(() => {
    /* the platform tour: its made-up store's visitors (demoData.ts), read once like its orders */
    if (demoActive()) {
      setStats(tourVisitStats());
      setOn(true);
      setLoaded(true);
      return;
    }
    if (!onServer()) return;
    setOn(true);
    void reload();
    const inView = () => document.visibilityState === "visible" && void reload();
    const timer = window.setInterval(inView, 60_000);
    document.addEventListener("visibilitychange", inView);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", inView);
    };
  }, [reload]);
  return { stats, on, loaded, reload };
}

