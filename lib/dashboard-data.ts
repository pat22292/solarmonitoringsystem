import { cacheLife, cacheTag } from "next/cache";
import {
  getDevices,
  getLatestState,
  getMonthlyBatteryDischarge,
  getMonthlyEnergySummary,
  getStations,
  SolarApiError,
} from "@/lib/solar-api";
import type { DashboardData, DeviceState } from "@/lib/solar-types";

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

  const [devices, summary, dashboardBatteryDischarge] = await Promise.all([
    getDevices(accessToken, station.id),
    // Optional estimate inputs: an upstream failure must never hide live data.
    getMonthlyEnergySummary(accessToken, station.id).catch(() => undefined),
    getMonthlyBatteryDischarge(accessToken).catch(() => undefined),
  ]);

  const monthlySummary =
    summary || dashboardBatteryDischarge !== undefined
      ? {
          ...summary,
          batteryDischarge:
            summary?.batteryDischarge ?? dashboardBatteryDischarge,
        }
      : undefined;

  const device = devices[0];
  if (!device) {
    throw new SolarApiError("No device was found for this station.");
  }

  // The upstream API can return a null state (for example while a device is
  // offline). Normalize it so rendering never crashes on a missing payload.
  const latest = await getLatestState(accessToken, device.id);
  const state: DeviceState =
    latest && typeof latest === "object"
      ? {
          ...latest,
          fields:
            latest.fields && typeof latest.fields === "object"
              ? latest.fields
              : {},
        }
      : { fields: {} };

  return {
    station,
    device,
    state,
    monthlySummary,
    fetchedAt: new Date().toISOString(),
  };
}
