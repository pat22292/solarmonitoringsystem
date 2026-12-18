"use client";

import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";

export function NavMenu({
  account,
  children,
}: {
  account: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="relative shrink-0" ref={ref}>
      {/* Mobile hamburger (only <md) */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? "Close menu" : "Open menu"}
        aria-expanded={open}
        className="pill flex h-9 w-9 items-center justify-center p-0 transition-colors hover:border-solar-gold/40 hover:text-solar-gold md:!hidden"
      >
        {open ? <CloseIcon className="h-4 w-4" /> : <MenuIcon className="h-4 w-4" />}
      </button>

      {/* Content: dropdown on mobile, inline row on desktop. Rendered once. */}
      <div
        className={`${open ? "flex" : "hidden"} absolute right-0 top-full z-30 mt-2 w-[min(20rem,calc(100vw-1.5rem))] flex-col gap-2 rounded-2xl border border-white/10 bg-[#0d1b2b]/95 p-3 shadow-2xl backdrop-blur-xl md:static md:mt-0 md:flex md:w-auto md:flex-row md:items-center md:gap-2.5 md:border-0 md:bg-transparent md:p-0 md:shadow-none md:backdrop-blur-none xl:gap-3`}
        onClick={(e) => {
          const target = e.target as HTMLElement;
          if (target.closest("button, a")) setOpen(false);
        }}
      >
        <div className="flex items-center gap-2 rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-2 md:hidden">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-solar-gold/15 text-[11px] font-bold text-solar-gold">
            {account.slice(0, 1).toUpperCase()}
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-slate-100">{account}</p>
            <p className="text-[11px] text-solar-muted">Signed in</p>
          </div>
        </div>

        <div className="hidden md:flex lg:max-w-[180px] items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-xs text-solar-muted 2xl:max-w-[280px]" title={account}>
          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-solar-gold/15 text-[10px] font-bold text-solar-gold">
            {account.slice(0, 1).toUpperCase()}
          </span>
          <span className="truncate">{account}</span>
        </div>

        <div className="flex flex-col gap-2 md:flex-row md:items-center md:gap-2.5 xl:gap-3 [&_form]:w-full md:[&_form]:w-auto [&_button]:w-full md:[&_button]:w-auto [&_button]:justify-center">
          {children}
        </div>
      </div>
    </div>
  );
}

function MenuIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M4 7h16M4 12h16M4 17h16" />
    </svg>
  );
}

function CloseIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M6 6 18 18M18 6 6 18" />
    </svg>
  );
}
