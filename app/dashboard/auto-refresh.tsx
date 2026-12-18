"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { RefreshIcon } from "@/components/icons";
import { syncDashboardSession } from "./actions";

const INTERVAL_SECONDS = 30;
// A refresh should normally settle well within this window. If it does not,
// reload once instead of leaving the dashboard frozen forever.
const STUCK_REFRESH_MS = 120_000;

export function AutoRefresh({ lastUpdated }: { lastUpdated: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [seconds, setSeconds] = useState(INTERVAL_SECONDS);
  const [failed, setFailed] = useState(false);
  const [mounted, setMounted] = useState(false);
  const refreshingRef = useRef(false);
  const secondsRef = useRef(INTERVAL_SECONDS);
  const nextRefreshAtRef = useRef<number>(0);

  const resetCountdown = useCallback(() => {
    secondsRef.current = INTERVAL_SECONDS;
    nextRefreshAtRef.current = Date.now() + INTERVAL_SECONDS * 1000;
    setSeconds(INTERVAL_SECONDS);
  }, []);

  const refresh = useCallback(() => {
    if (refreshingRef.current) return;

    // Avoid router.refresh() while offline: a failed RSC fetch makes the
    // router fall back to a full browser navigation, which shows a blank or
    // offline page until the user reloads manually.
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setFailed(true);
      resetCountdown();
      return;
    }

    refreshingRef.current = true;
    resetCountdown();

    startTransition(async () => {
      try {
        // Renew the session cookie in a Server Action before re-fetching the
        // page, so an expiring token never triggers the session-refresh
        // fallback during router.refresh().
        await syncDashboardSession();
        router.refresh();
        setFailed(false);
      } catch {
        setFailed(true);
      } finally {
        refreshingRef.current = false;
      }
    });
  }, [resetCountdown, router]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- client-only value to avoid hydration mismatch
    setMounted(true);
    if (nextRefreshAtRef.current === 0) {
      nextRefreshAtRef.current = Date.now() + INTERVAL_SECONDS * 1000;
    }
  }, []);

  useEffect(() => {
    if (pending) return;

    const syncCountdown = () => {
      if (nextRefreshAtRef.current === 0) {
        nextRefreshAtRef.current = Date.now() + INTERVAL_SECONDS * 1000;
      }
      const remaining = Math.max(0, Math.ceil((nextRefreshAtRef.current - Date.now()) / 1000));
      secondsRef.current = remaining;
      // Only update visible UI state when the tab is visible to avoid background rerenders.
      if (document.visibilityState !== "hidden") {
        setSeconds((prev) => (prev === remaining ? prev : remaining));
      }
      if (remaining <= 0) refresh();
    };

    // Run once to align state after visibility/pending changes.
    syncCountdown();

    const timer = window.setInterval(syncCountdown, 1000);
    return () => window.clearInterval(timer);
  }, [pending, refresh]);

  useEffect(() => {
    function onVisible() {
      if (document.visibilityState !== "visible") return;
      const remaining = Math.max(0, Math.ceil((nextRefreshAtRef.current - Date.now()) / 1000));
      secondsRef.current = remaining;
      setSeconds(remaining);
      if (remaining <= 0) refresh();
    }
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [refresh]);

  useEffect(() => {
    if (!pending) return;
    const timer = window.setTimeout(() => {
      window.location.reload();
    }, STUCK_REFRESH_MS);
    return () => window.clearTimeout(timer);
  }, [pending]);

  useEffect(() => {
    function onOnline() {
      refresh();
    }
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [refresh]);

  return (
    <div className="flex shrink-0 items-center gap-2">
      <span className="hidden text-xs text-solar-muted min-[1440px]:inline">
        {pending
          ? "Updating…"
          : failed
            ? "Sync failed · retrying…"
            : `Next sync in ${seconds}s`}
      </span>
      <button
        type="button"
        data-tour="refresh"
        onClick={refresh}
        disabled={pending}
        className="pill shrink-0 transition-colors hover:border-solar-gold/40 hover:text-solar-gold disabled:opacity-60"
        aria-label={pending ? "Refreshing dashboard data" : mounted ? `Refresh dashboard data. Updated ${lastUpdated}` : "Refresh dashboard data"}
        title={pending ? "Updating…" : mounted ? `Updated ${lastUpdated}` : "Refresh dashboard data"}
      >
        <RefreshIcon className={`h-3.5 w-3.5 ${pending ? "animate-spin" : ""}`} />
        <span>Refresh</span>
      </button>
      <span className="hidden text-[11px] text-solar-muted/60 min-[1440px]:inline" suppressHydrationWarning>
        {mounted ? lastUpdated : ""}
      </span>
    </div>
  );
}
