export type SolarTelemetry = {
  /** Battery state of charge, in percent. */
  batterySoc: number;
  /** Positive means the battery is discharging; negative means charging. */
  batteryPower: number;
  /** Current PV harvest, in kW. */
  generationPower: number;
  /** Current home load, in kW. */
  loadPower: number;
};

export type VoiceAlertId =
  | "batteryNotEnoughForLoads"
  | "harvestLow"
  | "prepareCloseLoads"
  | "closeLoadsNow";

export type VoiceAlert = {
  id: VoiceAlertId;
  message: string;
  urgent: boolean;
};

const LOW_HARVEST_KW = 1;
const WEAK_HARVEST_KW = 2;
const MODERATE_LOAD_KW = 0.7;
const HEAVY_LOAD_KW = 1.5;
const DISCHARGING_SOC = 95;
/** The low-harvest announcement is useful only during daylight hours. */
const HARVEST_ALERT_START_HOUR = 7; // 7:00 AM
const HARVEST_ALERT_END_HOUR = 17; // exclusive, so 4:59 PM is the last valid minute
const BATTERY_ALERT_START_HOUR = 7; // warnings come back at 7:00 AM

/**
 * At night the battery is expected to carry the home, so a zero harvest should
 * not trigger a discharge warning. Warnings resume at 7 AM local time.
 */
function isBatteryAlertQuietPeriod(
  telemetry: SolarTelemetry,
  localHour: number,
): boolean {
  return (
    telemetry.generationPower <= 0 &&
    (localHour < BATTERY_ALERT_START_HOUR ||
      localHour >= HARVEST_ALERT_END_HOUR)
  );
}

function needsLoadShutdownSoon(telemetry: SolarTelemetry): boolean {
  return (
    telemetry.batterySoc < DISCHARGING_SOC &&
    telemetry.batteryPower > 0 &&
    telemetry.generationPower < LOW_HARVEST_KW &&
    telemetry.loadPower > HEAVY_LOAD_KW
  );
}

/**
 * Rules that run on the 2-minute and 10-minute cadences.
 * Only one announcement is returned per check so warnings never overlap.
 */
export function evaluatePeriodicAlerts(
  telemetry: SolarTelemetry,
  cadence: "2m" | "10m",
  localHour: number,
): VoiceAlert | null {
  if (isBatteryAlertQuietPeriod(telemetry, localHour)) return null;

  if (cadence === "10m") {
    if (!needsLoadShutdownSoon(telemetry)) return null;
    return {
      id: "prepareCloseLoads",
      message:
        "Prepare to close heavy loads. The battery is discharging below ninety-five percent and solar harvest is below one kilowatt.",
      urgent: false,
    };
  }

  // The 10-minute shutdown warning takes priority over the softer 2-minute
  // warnings while its condition is active.
  if (needsLoadShutdownSoon(telemetry)) return null;

  if (
    telemetry.batterySoc < 100 &&
    telemetry.generationPower < WEAK_HARVEST_KW &&
    telemetry.loadPower >= MODERATE_LOAD_KW
  ) {
    return {
      id: "batteryNotEnoughForLoads",
      message:
        "Battery is not yet enough for heavy loads. Solar harvest is below two kilowatts.",
      urgent: false,
    };
  }

  if (
    telemetry.generationPower < LOW_HARVEST_KW &&
    localHour >= HARVEST_ALERT_START_HOUR &&
    localHour < HARVEST_ALERT_END_HOUR
  ) {
    return {
      id: "harvestLow",
      message: "We're not harvesting enough. Solar generation is below one kilowatt.",
      urgent: false,
    };
  }

  return null;
}

/** The once-a-day 3 PM check. */
export function evaluateThreePmAlert(
  telemetry: SolarTelemetry,
): VoiceAlert | null {
  if (telemetry.generationPower >= LOW_HARVEST_KW) return null;
  return {
    id: "closeLoadsNow",
    message:
      "Close the heavy loads immediately. Solar harvest is below one kilowatt.",
    urgent: true,
  };
}
