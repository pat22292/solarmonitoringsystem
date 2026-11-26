"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { RefreshIcon } from "@/components/icons";

const INTERVAL_SECONDS = 30;

export function AutoRefresh({ lastUpdated }: { lastUpdated: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [seconds, setSeconds] = useState(INTERVAL_SECONDS);

  useEffect(() => {
    if (pending) return;
    const timer = window.setInterval(() => {
      setSeconds((value) => Math.max(1, value - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [pending]);

  useEffect(() => {
    if (pending) return;
    const timer = window.setTimeout(() => {
      startTransition(() => router.refresh());
      setSeconds(INTERVAL_SECONDS);
    }, seconds * 1000);
    return () => window.clearTimeout(timer);
  }, [seconds, pending, router]);

  function refreshNow() {
    setSeconds(INTERVAL_SECONDS);
    startTransition(() => router.refresh());
  }

  return (
    <div className="flex items-center gap-2">
      <span className="hidden text-xs text-solar-muted sm:inline">
        {pending ? "Updating…" : `Next sync in ${seconds}s`}
      </span>
      <button
        type="button"
        onClick={refreshNow}
        disabled={pending}
        className="pill transition-colors hover:border-solar-gold/40 hover:text-solar-gold disabled:opacity-60"
        aria-label="Refresh dashboard data"
      >
        <RefreshIcon className={`h-3.5 w-3.5 ${pending ? "animate-spin" : ""}`} />
        <span className="hidden sm:inline">Refresh</span>
      </button>
      <span className="hidden text-[11px] text-solar-muted/60 md:inline">
        {lastUpdated}
      </span>
    </div>
  );
}
