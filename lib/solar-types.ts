export type ApiEnvelope<T> = {
  code: number;
  message: string;
  localMessage?: string;
  data: T;
};

export type LoginData = {
  accessToken: string;
  accessTokenWillExpiredAt: string;
  refreshToken?: string;
  refreshTokenWillExpiredAt?: string;
  authId?: string;
  account: string;
  userId: string;
  userType?: number;
  isAdmin?: boolean;
};

export type StationSummary = {
  totalIncome?: number;
  totalEarnings?: number;
  totalGeneratedEnergy?: number;
  totalProducedQuantity?: number;
  dailyProducedQuantity?: number;
  monthlyProducedQuantity?: number;
  yearlyProducedQuantity?: number;
  monthlyIncome?: number;
  yearlyIncome?: number;
  savingStandardCarbon?: number;
  co2EmissionReduction?: number;
};

export type Station = {
  id: string;
  name: string;
  timezone?: string;
  country?: string;
  province?: string;
  city?: string;
  area?: string;
  address?: string;
  installedCapacity?: number;
  installedAt?: string;
  createdAt?: string;
  totalEarnings?: number;
  energyIncomePrice?: number;
  currencyCode?: string;
  state?: number;
  stateDict?: string;
  updateAt?: string;
  deviceTotal?: string | number;
  summaryProperty?: StationSummary;
};

export type Device = {
  id: string;
  name: string;
  serialNumber?: string;
  stationId?: string;
  stationName?: string;
  model?: string;
  softwareVersion?: string;
  ratedPower?: number;
  state?: number;
  stateDict?: string;
  isOnline?: boolean;
  isAlarmed?: boolean;
  lastDataAt?: string;
  lastOnlineAt?: string;
  dailyProducedQuantity?: number;
  totalProducedQuantity?: number;
  summaryProperty?: {
    totalIncome?: number;
    totalGeneratedEnergy?: number;
  };
};

export type TelemetryField = {
  key: string;
  name: string;
  nameDisplay?: string;
  value: number | string;
  valueDisplay: string;
  unit: string;
  valueType?: number;
  orderNumber?: number;
};

export type DeviceState = {
  time?: string;
  deviceId?: string;
  stationId?: string;
  dtuID?: string;
  fields: Record<string, TelemetryField>;
};

export type Paginated<T> = {
  page: number;
  count: number;
  total: number;
  list: T[];
};

export type MonthlyEnergySummary = {
  /** PV generated this month (kWh). */
  pvGenerated?: number;
  /** Total home consumption this month (kWh). */
  consumption?: number;
  /** Energy imported from the grid this month (kWh). */
  gridImport?: number;
  /** Energy exported to the grid this month (kWh). */
  gridExport?: number;
  /** Energy put into the battery this month (kWh). */
  batteryCharge?: number;
  /** Energy taken out of the battery this month (kWh). */
  batteryDischarge?: number;
};

export type DashboardData = {
  station: Station;
  device: Device;
  state: DeviceState;
  monthlySummary?: MonthlyEnergySummary;
  fetchedAt: string;
};
