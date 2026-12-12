import type { DeviceState, TelemetryField } from "@/lib/solar-types";

const FIELD_ALIASES: Record<string, string[]> = {
  generationPower: ["generationPower", "pvInputPower", "acOutputActivePower"],
  pv1Power: ["pvInputPower"],
  pv2Power: ["pv2InputPower"],
  pv3Power: ["pv3InputPower"],
  pv4Power: ["pv4InputPower"],
  pv1Voltage: ["pvInputVoltage"],
  pv2Voltage: ["pv2InputVoltage"],
  pv3Voltage: ["pv3InputVoltage"],
  pv4Voltage: ["pv4InputVoltage"],
  batteryPower: ["batteryPower"],
  batterySoc: ["batteryCapacity"],
  batteryVoltage: ["batteryVoltage"],
  batteryChargeCurrent: ["batteryChargingCurrent"],
  batteryDischargeCurrent: ["batteryDischargeCurrent"],
  loadPower: ["acOutputActivePower", "load_power"],
  loadPercentage: ["loadPercentage"],
  gridPower: ["GridPower", "grid_power"],
  acVoltage: ["outputVoltage", "acInputVoltage"],
  acFrequency: ["outputFrequency", "acInputFrequency"],
  temperature: ["ntcMAXTemperature1"],
  dailyGeneration: ["pvGeneratedEnergyOfDay"],
  monthlyGeneration: ["pvGeneratedEnergyThisMonth"],
  monthlyLoadConsumption: ["loadConsumedEnergyOfMonth"],
  monthlyGridImport: ["consumedEnergyFromGridOfThisMonth"],
  monthlyGridExport: ["generatedEnergyToGridOfThisMonth"],
  monthlyBatteryDischarge: ["batteryDischargeOfThisMonth"],
  monthlyBatteryCharge: ["batteryChargeOfThisMonth"],
  yearlyGeneration: ["yearPvPowerWh"],
  totalGeneration: ["totalPVGeneratedEnergy"],
  workingState: ["workingStates"],
  batteryStatus: ["batteryStatus"],
  loadStatus: ["loadStatus"],
  mainsStatus: ["mainsStatus"],
  pvStatus: ["pvStatus"],
  chargeStep: ["batteryChargeStep"],
  machineMode: ["machineWorkingMode"],
  machineType: ["machineType"],
};

export function field(
  state: DeviceState | undefined,
  name: keyof typeof FIELD_ALIASES,
): TelemetryField | undefined {
  if (!state?.fields) return undefined;
  for (const key of FIELD_ALIASES[name]) {
    const match = state.fields[key];
    if (match && match.valueDisplay !== undefined) return match;
  }
  return undefined;
}

export function fieldValue(
  state: DeviceState | undefined,
  name: keyof typeof FIELD_ALIASES,
): number {
  const found = field(state, name);
  if (!found) return 0;
  const numeric = Number(found.value);
  return Number.isFinite(numeric) ? numeric : 0;
}

export function fieldDisplay(
  state: DeviceState | undefined,
  name: keyof typeof FIELD_ALIASES,
  fallback = "—",
): string {
  return field(state, name)?.valueDisplay || fallback;
}

export function fieldUnit(
  state: DeviceState | undefined,
  name: keyof typeof FIELD_ALIASES,
): string {
  return field(state, name)?.unit ?? "";
}

export function telemetryRows(state: DeviceState | undefined): TelemetryField[] {
  if (!state?.fields) return [];
  return Object.values(state.fields)
    .filter((item) => item.valueDisplay && item.valueDisplay !== "Null")
    .sort((a, b) => (b.orderNumber ?? 0) - (a.orderNumber ?? 0));
}
