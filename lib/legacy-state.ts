import { getDashboardData } from "@/lib/dashboard-data";
import {
  fieldDisplay,
  fieldUnit,
  fieldValue,
  telemetryRows,
} from "@/lib/dashboard";
import { num, dateTime } from "@/lib/format";
import {
  clearSession,
  getSession,
  refreshSessionIfNeeded,
} from "@/lib/session";
import { isAuthError, SolarApiError } from "@/lib/solar-api";

const TIME_ZONE = process.env.SOLAR_TIME_ZONE ?? "Asia/Manila";

export type LegacyState = {
  ok: true;
  account: string;
  stationName: string;
  deviceName: string;
  updatedDisplay: string;
  telemetryTime: string;
  timeZone: string;
  localDate: string;
  localHour: number;
  localMinute: number;
  metrics: {
    generationPower: number;
    batterySoc: number;
    batteryPower: number;
    loadPower: number;
    gridPower: number;
  };
  labels: {
    pvStatus: string;
    gridLabel: string;
    batteryLabel: string;
    loadStatus: string;
    machineType: string;
    workingState: string;
  };
  displays: {
    harvest: string;
    harvestUnit: string;
    batterySoc: string;
    batteryPower: string;
    batteryPowerUnit: string;
    loadPower: string;
    loadUnit: string;
    gridPower: string;
    gridUnit: string;
    gridDirection: string;
    dailyGeneration: string;
    dailyUnit: string;
    acVoltage: string;
    acUnit: string;
  };
  status: Array<{ label: string; value: string }>;
  telemetry: Array<{ name: string; value: string }>;
};

type LegacyStateResult = {
  status: number;
  body: LegacyState | { ok: false; error: string };
};

function zonedParts(date: Date): {
  year: string;
  month: string;
  day: string;
  hour: number;
  minute: number;
} {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: TIME_ZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(date);
    const part = (type: string) =>
      parts.find((item) => item.type === type)?.value ?? "";
    return {
      year: part("year"),
      month: part("month"),
      day: part("day"),
      hour: Number(part("hour")),
      minute: Number(part("minute")),
    };
  } catch {
    return {
      year: String(date.getFullYear()),
      month: String(date.getMonth() + 1).padStart(2, "0"),
      day: String(date.getDate()).padStart(2, "0"),
      hour: date.getHours(),
      minute: date.getMinutes(),
    };
  }
}

function withUnit(display: string, unit: string): string {
  return unit && display.indexOf(unit) === -1
    ? display + " " + unit
    : display;
}

export async function loadLegacyState(): Promise<LegacyStateResult> {
  const session = await refreshSessionIfNeeded(await getSession());
  if (!session) return { status: 401, body: { ok: false, error: "Not signed in." } };

  try {
    const data = await getDashboardData(session.accessToken);
    const { station, device, state, fetchedAt } = data;
    const now = new Date();
    const local = zonedParts(now);

    const harvestUnit = fieldUnit(state, "generationPower") || "kW";
    const batteryPowerUnit = fieldUnit(state, "batteryPower") || "kW";
    const loadUnit = fieldUnit(state, "loadPower") || "kW";
    const dailyUnit = fieldUnit(state, "dailyGeneration") || "kWh";
    const acUnit = fieldUnit(state, "acVoltage") || "V";
    const gridUnit = fieldUnit(state, "gridPower") || "kW";
    const gridPower = fieldValue(state, "gridPower");
    // Siseli's GridPower field is positive when importing from the grid and
    // negative when exporting to it.
    const gridDirection =
      gridPower > 0.05 ? "Importing" : gridPower < -0.05 ? "Exporting" : "Idle";
    const batteryPower = fieldValue(state, "batteryPower");
    const labels = {
      pvStatus: fieldDisplay(state, "pvStatus", "PV status unavailable"),
      gridLabel:
        Math.abs(gridPower) <= 0.05 ? "Grid" : "Grid · " + gridDirection,
      batteryLabel:
        Math.abs(batteryPower) <= 0.05
          ? "Battery"
          : batteryPower > 0
            ? "Battery · Discharging"
            : "Battery · Charging",
      loadStatus: fieldDisplay(state, "loadStatus", "Load status unavailable"),
      machineType: fieldDisplay(state, "machineType", device.model || "Hybrid inverter"),
      workingState: fieldDisplay(state, "workingState", "—"),
    };

    const status: Array<{ label: string; value: string }> = [
      { label: "Station", value: station.name || "—" },
      { label: "Device", value: device.name || device.serialNumber || "—" },
      { label: "Device state", value: device.stateDict || fieldDisplay(state, "workingState", "—") },
      { label: "Connection", value: device.isOnline ? "Online" : "Offline" },
      { label: "Last telemetry", value: dateTime(state.time || device.lastDataAt) },
      { label: "Battery", value: fieldDisplay(state, "batteryStatus", "—") },
      { label: "Battery mode", value: fieldDisplay(state, "chargeStep", "—") },
      { label: "Load", value: fieldDisplay(state, "loadStatus", "—") },
      { label: "Solar", value: fieldDisplay(state, "pvStatus", "—") },
      { label: "Grid", value: fieldDisplay(state, "mainsStatus", "—") },
      { label: "Machine mode", value: fieldDisplay(state, "machineMode", "—") },
    ];

    const telemetry = telemetryRows(state)
      .slice(0, 40)
      .map((item) => ({
        name: item.nameDisplay || item.name || item.key,
        value: withUnit(item.valueDisplay, item.unit || ""),
      }));

    return {
      status: 200,
      body: {
        ok: true,
        account: session.account,
        stationName: station.name || "Solar station",
        deviceName: device.name || device.serialNumber || device.id,
        updatedDisplay: dateTime(fetchedAt),
        telemetryTime: dateTime(state.time || device.lastDataAt),
        timeZone: TIME_ZONE,
        localDate: local.year + "-" + local.month + "-" + local.day,
        localHour: local.hour,
        localMinute: local.minute,
        metrics: {
          generationPower: fieldValue(state, "generationPower"),
          batterySoc: fieldValue(state, "batterySoc"),
          batteryPower,
          loadPower: fieldValue(state, "loadPower"),
          gridPower,
        },
        labels,
        displays: {
          harvest: num(fieldValue(state, "generationPower")),
          harvestUnit,
          batterySoc: num(fieldValue(state, "batterySoc"), 0),
          batteryPower: num(Math.abs(fieldValue(state, "batteryPower"))),
          batteryPowerUnit,
          loadPower: num(fieldValue(state, "loadPower")),
          loadUnit,
          gridPower: num(Math.abs(gridPower)),
          gridUnit,
          gridDirection,
          dailyGeneration: num(fieldValue(state, "dailyGeneration")),
          dailyUnit,
          acVoltage: num(fieldValue(state, "acVoltage"), 1),
          acUnit,
        },
        status,
        telemetry,
      },
    };
  } catch (error) {
    if (isAuthError(error)) {
      await clearSession();
      return { status: 401, body: { ok: false, error: "Session expired. Please sign in again." } };
    }
    const message =
      error instanceof SolarApiError
        ? error.message
        : "Unable to load solar data right now.";
    return { status: 502, body: { ok: false, error: message } };
  }
}
