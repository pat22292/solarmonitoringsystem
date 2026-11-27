"use client";

import { useActionState, useState } from "react";
import {
  AlertIcon,
  ArrowRightIcon,
  EyeIcon,
  EyeOffIcon,
  LockIcon,
  ShieldIcon,
  UserIcon,
} from "@/components/icons";
import { loginAction, type LoginState } from "./actions";

const initialState: LoginState = {};

export function LoginForm() {
  const [state, action, pending] = useActionState(loginAction, initialState);
  const [showPassword, setShowPassword] = useState(false);

  return (
    <form action={action} className="space-y-5">
      {state.error ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-red-400/25 bg-red-400/10 px-4 py-3 text-sm text-red-200 rise-in"
        >
          <AlertIcon className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{state.error}</span>
        </div>
      ) : null}

      <div>
        <label className="field-label" htmlFor="account">
          Account
        </label>
        <div className="relative">
          <UserIcon className="pointer-events-none absolute top-1/2 left-3.5 h-4.5 w-4.5 -translate-y-1/2 text-solar-muted" />
          <input
            id="account"
            name="account"
            autoComplete="username"
            required
            defaultValue={state.account}
            placeholder="email or username"
            className="field-input"
            style={{ paddingLeft: "3.25rem", paddingRight: "3.25rem" }}
          />
        </div>
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <label className="field-label mb-0" htmlFor="password">
            Password
          </label>
          <span className="text-[11px] text-solar-muted/70">MD5-secured</span>
        </div>
        <div className="relative">
          <LockIcon className="pointer-events-none absolute top-1/2 left-3.5 h-4.5 w-4.5 -translate-y-1/2 text-solar-muted" />
          <input
            id="password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            required
            placeholder="Enter your password"
            className="field-input"
            style={{ paddingLeft: "3.25rem", paddingRight: "3.25rem" }}
          />
          <button
            type="button"
            onClick={() => setShowPassword((value) => !value)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            className="absolute top-1/2 right-3 -translate-y-1/2 rounded-md p-1 text-solar-muted transition-colors hover:text-solar-gold"
          >
            {showPassword ? (
              <EyeOffIcon className="h-4.5 w-4.5" />
            ) : (
              <EyeIcon className="h-4.5 w-4.5" />
            )}
          </button>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-solar-muted/80">
          The Solar API expects an MD5 password digest. A raw password is hashed
          automatically; a 32-character hash is sent as-is.
        </p>
      </div>

      <button
        type="submit"
        disabled={pending}
        className="primary-button h-12 w-full text-sm"
      >
        {pending ? (
          <>
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#231502]/30 border-t-[#231502]" />
            Signing in…
          </>
        ) : (
          <>
            Sign in to dashboard
            <ArrowRightIcon className="h-4 w-4" />
          </>
        )}
      </button>

      <div className="flex items-center justify-center gap-2 pt-1 text-[11px] text-solar-muted/70">
        <ShieldIcon className="h-3.5 w-3.5" />
        Credentials are sent only to your Solar API through this server.
      </div>
    </form>
  );
}
