"use client";

import { useEffect } from "react";
import { RefreshIcon } from "@/components/icons";

/**
 * Fallback shown when a client-side refresh reaches an expiring session.
 *
 * Redirecting the RSC response straight to the token-refresh Route Handler
 * makes the router perform a full document navigation, which suspends the
 * whole React tree (a blank page) while the token exchange runs. Letting the
 * browser navigate deliberately keeps this recovery UI visible instead.
 */
export function SessionRefresh({ next }: { next: string }) {
  const target = `/api/session/refresh?next=${encodeURIComponent(next)}`;

  useEffect(() => {
    window.location.replace(target);
  }, [target]);

  return (
    <main className="grid-backdrop flex min-h-screen items-center justify-center px-5 py-10">
      <div className="panel w-full max-w-md p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-solar-gold/10 text-solar-gold">
          <RefreshIcon className="h-6 w-6 animate-spin" />
        </div>
        <h1 className="mt-5 text-xl font-bold text-white">
          Refreshing your session
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-solar-muted">
          Your secure session is being renewed. This only takes a moment.
        </p>
        <a
          href={target}
          className="primary-button mt-6 inline-flex h-10 px-5 text-sm"
        >
          Continue
        </a>
      </div>
    </main>
  );
}
