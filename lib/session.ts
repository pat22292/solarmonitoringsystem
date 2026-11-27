import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { refreshAccessToken } from "@/lib/solar-api";

export const SESSION_COOKIE = "solar_session";

const SESSION_SECRET =
  process.env.SESSION_SECRET ??
  "solar-monitoring-local-development-secret-change-me";
const TWO_HOURS_MS = 2 * 60 * 60 * 1000;
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
const REFRESH_WINDOW_MS = 2 * 60 * 1000;

export type SessionData = {
  accessToken: string;
  tokenExpiresAt: string;
  refreshToken?: string;
  refreshTokenExpiresAt?: string;
  userId: string;
  account: string;
  stationId?: string;
  deviceId?: string;
};

function sign(value: string): string {
  return createHmac("sha256", SESSION_SECRET).update(value).digest("base64url");
}

function encode(session: SessionData): string {
  const payload = Buffer.from(JSON.stringify(session), "utf8").toString("base64url");
  return `${payload}.${sign(payload)}`;
}

function decode(value: string | undefined): SessionData | null {
  if (!value) return null;
  const [payload, signature] = value.split(".");
  if (!payload || !signature) return null;

  const expected = Buffer.from(sign(payload), "utf8");
  const actual = Buffer.from(signature, "utf8");
  if (
    expected.length !== actual.length ||
    !timingSafeEqual(expected, actual)
  ) {
    return null;
  }

  try {
    const session = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8"),
    ) as SessionData;
    if (!session.accessToken || !session.userId) return null;
    return session;
  } catch {
    return null;
  }
}

function validTime(value: string | undefined): number | null {
  const time = Date.parse(value ?? "");
  return Number.isFinite(time) ? time : null;
}

/** Refresh shortly before expiry so a page load never uses a stale token. */
export function needsTokenRefresh(session: SessionData): boolean {
  if (!session.refreshToken) return false;
  const expiresAt = validTime(session.tokenExpiresAt);
  return expiresAt === null || expiresAt - Date.now() <= REFRESH_WINDOW_MS;
}

function cookieLifetimeMs(session: SessionData): number {
  const now = Date.now();
  if (!session.refreshToken) {
    const accessExpires = validTime(session.tokenExpiresAt) ?? now + TWO_HOURS_MS;
    return Math.max(0, accessExpires - now);
  }
  const refreshExpires =
    validTime(session.refreshTokenExpiresAt) ?? now + THIRTY_DAYS_MS;
  return Math.max(0, refreshExpires - now);
}

export async function getSession(): Promise<SessionData | null> {
  const store = await cookies();
  return decode(store.get(SESSION_COOKIE)?.value);
}

export async function setSession(session: SessionData): Promise<void> {
  const store = await cookies();
  const maxAge = Math.floor(cookieLifetimeMs(session) / 1000);
  store.set(SESSION_COOKIE, encode(session), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge,
    expires: new Date(Date.now() + maxAge * 1000),
  });
}

export async function clearSession(): Promise<void> {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
}

/**
 * Refresh the access token when needed. Call this only from a Route Handler or
 * Server Function, since it writes the updated session cookie.
 */
export async function refreshSessionIfNeeded(
  session: SessionData | null,
): Promise<SessionData | null> {
  if (!session) return null;
  if (!needsTokenRefresh(session)) return session;
  if (!session.refreshToken) {
    await clearSession();
    return null;
  }

  try {
    const result = await refreshAccessToken(
      session.accessToken,
      session.refreshToken,
    );
    const refreshed: SessionData = {
      ...session,
      accessToken: result.accessToken,
      tokenExpiresAt: result.accessTokenWillExpiredAt,
      refreshToken: result.refreshToken || session.refreshToken,
      refreshTokenExpiresAt:
        result.refreshTokenWillExpiredAt ?? session.refreshTokenExpiresAt,
      userId: result.userId || session.userId,
      account: result.account || session.account,
    };
    await setSession(refreshed);
    return refreshed;
  } catch {
    await clearSession();
    return null;
  }
}
