/**
 * Optional Google AdSense configuration.
 *
 * Nothing is loaded or rendered until NEXT_PUBLIC_ADSENSE_CLIENT_ID is set at
 * build time. Public variables are inlined into the browser bundle, so a new
 * build is required after changing them.
 */

export type AdSlotKey = "dashboard" | "legacy";

function normalizeClientId(value: string | undefined): string {
  const raw = (value ?? "").trim();
  if (!raw) return "";
  const client = raw.startsWith("ca-pub-") ? raw : `ca-pub-${raw}`;
  return /^ca-pub-\d+$/.test(client) ? client : "";
}

export function adsenseClientId(): string {
  return normalizeClientId(process.env.NEXT_PUBLIC_ADSENSE_CLIENT_ID);
}

export function adsenseScriptSrc(): string | null {
  const client = adsenseClientId();
  if (!client) return null;
  return `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${client}`;
}

const SLOT_ENV: Record<AdSlotKey, string | undefined> = {
  dashboard: process.env.NEXT_PUBLIC_ADSENSE_DASHBOARD_SLOT,
  legacy: process.env.NEXT_PUBLIC_ADSENSE_LEGACY_SLOT,
};

export function adsenseSlot(key: AdSlotKey): string {
  return (SLOT_ENV[key] ?? "").trim();
}
