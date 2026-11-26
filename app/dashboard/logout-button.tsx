"use client";

import { useFormStatus } from "react-dom";
import { LogoutIcon } from "@/components/icons";

export function LogoutButton() {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      className="pill transition-colors hover:border-red-400/40 hover:text-red-300 disabled:opacity-60"
    >
      <LogoutIcon className="h-3.5 w-3.5" />
      <span className="hidden sm:inline">{pending ? "Signing out…" : "Sign out"}</span>
    </button>
  );
}
