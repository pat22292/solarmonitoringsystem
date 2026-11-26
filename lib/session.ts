import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

export const SESSION_COOKIE = "solar_session";

const SESSION_SECRET =
  process.env.SESSION_SECRET ??
  "solar-monitoring-local-development-secret-change-me";
const TWO_HOURS_MS = 2 * 60 * 60 * 1000;

export type SessionData = {
  accessToken: string;
  tokenExpiresAt: string;
  userId: string;
  account: string;
  refreshToken?: string;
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
    if (new Date(session.tokenExpiresAt).getTime() <= Date.now()) return null;
    return session;
  } catch {
    return null;
  }
}

export async function getSession(): Promise<SessionData | null> {
  const store = await cookies();
  return decode(store.get(SESSION_COOKIE)?.value);
}

export async function setSession(session: SessionData): Promise<void> {
  const store = await cookies();
  const expiresAt =
    new Date(session.tokenExpiresAt).getTime() || Date.now() + TWO_HOURS_MS;
  store.set(SESSION_COOKIE, encode(session), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: new Date(expiresAt),
  });
}

export async function clearSession(): Promise<void> {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
}
