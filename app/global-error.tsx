"use client";

import { useEffect } from "react";
import "./globals.css";

export default function GlobalError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error("Application render failed", error);
  }, [error]);

  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full">
        <main className="grid-backdrop flex min-h-screen items-center justify-center px-5 py-10">
          <div className="panel w-full max-w-lg p-8 text-center">
            <h1 className="text-xl font-bold text-white">
              Something went wrong
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-solar-muted">
              The dashboard could not be rendered. Retry, or reload the page to
              start over.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => retry()}
                className="primary-button h-10 px-5 text-sm"
              >
                Try again
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="pill h-10 px-5 transition-colors hover:border-solar-gold/40 hover:text-solar-gold"
              >
                Reload page
              </button>
            </div>
          </div>
        </main>
      </body>
    </html>
  );
}
