import { cacheLife, cacheTag } from "next/cache";
import {
  getDevices,
  getLatestState,
  getStations,
  SolarApiError,
} from "@/lib/solar-api";
import type { DashboardData } from "@/lib/solar-types";

export const DASHBOARD_DATA_TAG = "dashboard-telemetry";

/**
 * Server-only. Kept separate from lib/dashboard.ts because that module also
 * exports pure helpers used by Client Components, and "use cache" functions
 * cannot live in a module imported from the client.
 */
export async function getDashboardData(
  accessToken: string,
): Promise<DashboardData> {
  "use cache";
  cacheTag(DASHBOARD_DATA_TAG);

  // Match the dashboard's 30s auto-refresh: serve the cached snapshot
  // immediately, refresh it in the background, and drop it after a minute.
  cacheLife({ stale: 30, revalidate: 30, expire: 60 });

  const stations = await getStations(accessToken);
  const station = stations[0];
  if (!station) {
    throw new SolarApiError("No solar station is linked to this account.");
  }

  const devices = await getDevices(accessToken, station.id);
  const device = devices[0];
  if (!device) {
    throw new SolarApiError("No device was found for this station.");
  }

  const state = await getLatestState(accessToken, device.id);
  return {
    station,
    device,
    state,
    fetchedAt: new Date().toISOString(),
  };
}
