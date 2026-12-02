"use client";

import { useEffect } from "react";
import { AlertIcon, RefreshIcon } from "@/components/icons";

const AUTO_RETRY_MS = 15_000;

export default function DashboardError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error("Dashboard render failed", error);
  }, [error]);

  // Recover automatically from transient upstream/server failures so the
  // dashboard can be left open unattended.
  useEffect(() => {
    const timer = window.setInterval(() => retry(), AUTO_RETRY_MS);
    return () => window.clearInterval(timer);
  }, [retry]);

  return (
    <main className="grid-backdrop flex min-h-screen items-center justify-center px-5 py-10">
      <div className="panel w-full max-w-lg p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-400/10 text-red-300">
          <AlertIcon className="h-6 w-6" />
        </div>
        <h1 className="mt-5 text-xl font-bold text-white">
          Dashboard had a problem
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-solar-muted">
          This view will retry automatically. You can also try again now or
          reload the page.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => retry()}
            className="primary-button h-10 px-5 text-sm"
          >
            <RefreshIcon className="h-4 w-4" />
            Try again
          </button>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="pill h-10 px-5 transition-colors hover:border-solar-gold/40 hover:text-solar-gold"
          >
            Reload dashboard
          </button>
        </div>
      </div>
    </main>
  );
}
