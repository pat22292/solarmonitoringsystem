import {
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
} from "node:crypto";
import type {
  ApiEnvelope,
  Device,
  DeviceState,
  LoginData,
  MonthlyEnergySummary,
  Paginated,
  Station,
} from "@/lib/solar-types";

const API_BASE =
  process.env.SOLAR_API_BASE?.replace(/\/$/, "") ??
  "https://solar.siseli.com/apis";
const APP_ID = process.env.SOLAR_APP_ID ?? "rBrTRfAPXz";
const ENCRYPTED_SECRET =
  process.env.SOLAR_APP_SECRET_ENCRYPTED ??
  "I4D0KRr2339z3pQ/at91V9BpFAOe54DaTafwSm6suIQ=";
const TIME_ZONE = process.env.SOLAR_TIME_ZONE ?? "Asia/Manila";
const REQUEST_TIMEOUT_MS = 20_000;

let cachedAppSecret: string | undefined;

export class SolarApiError extends Error {
  constructor(
    message: string,
    readonly code?: number,
    readonly status?: number,
  ) {
    super(message);
    this.name = "SolarApiError";
  }
}

export function isAuthError(error: unknown): boolean {
  if (!(error instanceof SolarApiError)) return false;
  if (error.status === 401 || error.status === 403) return true;
  return /token|login|expire|unauthor|forbidden|session/i.test(error.message);
}

/** Mirrors the Postman pre-request script in the API documentation. */
function getAppSecret(): string {
  if (cachedAppSecret) return cachedAppSecret;

  const idMd5 = createHash("md5").update(APP_ID).digest("hex");
  const key = Buffer.from(idMd5.slice(0, 16), "utf8");
  const iv = Buffer.from(idMd5.slice(16), "utf8");
  const decipher = createDecipheriv("aes-128-cbc", key, iv);
  decipher.setAutoPadding(false);

  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(ENCRYPTED_SECRET, "base64")),
    decipher.final(),
  ])
    .toString("utf8")
    .replace(/\0+$/g, "")
    .trim();

  if (!decrypted) {
    throw new SolarApiError("Unable to derive the Solar API application secret.");
  }

  cachedAppSecret = decrypted;
  return decrypted;
}

function createOpenHeaders(
  rawBody: string,
  query: Record<string, string | number | undefined> = {},
) {
  const nonce = randomBytes(16).toString("hex");
  const bodyHash = rawBody
    ? createHash("sha256").update(rawBody, "utf8").digest("hex")
    : "";

  const signParams: Record<string, string> = {};
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== "") signParams[key] = String(value);
  }
  signParams["IOT-Open-Body-Hash"] = bodyHash;
  signParams["IOT-Open-AppID"] = APP_ID;
  signParams["IOT-Open-Nonce"] = nonce;

  const sortedQuery = Object.keys(signParams)
    .sort()
    .map((key) => `${key}=${signParams[key]}`)
    .join("&");
  const base64Payload = Buffer.from(sortedQuery, "utf8").toString("base64");
  const hmac = createHmac("sha256", getAppSecret())
    .update(base64Payload, "utf8")
    .digest();
  const sign = createHash("md5").update(hmac).digest("hex");

  return {
    "IOT-Open-AppID": APP_ID,
    "IOT-Open-Nonce": nonce,
    "IOT-Open-Sign": sign,
  };
}

async function request<T>(
  path: string,
  options: {
    method?: "GET" | "POST";
    token?: string;
    body?: Record<string, unknown>;
    query?: Record<string, string | number | undefined>;
  } = {},
): Promise<T> {
  const { method = "GET", token, body, query } = options;
  const rawBody = body ? JSON.stringify(body) : "";
  const url = new URL(`${API_BASE}${path}`);
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== "") {
      url.searchParams.set(key, String(value));
    }
  }

  const headers = new Headers({
    "IOT-Time-Zone": TIME_ZONE,
    Accept: "application/json",
  });

  if (token) {
    headers.set("IOT-Token", token);
    if (method === "POST") headers.set("Content-Type", "application/json");
  } else {
    headers.set("Content-Type", "application/json");
    for (const [key, value] of Object.entries(
      createOpenHeaders(rawBody, query),
    )) {
      headers.set(key, value);
    }
  }

  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers,
      body: method === "POST" ? rawBody : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") {
      throw new SolarApiError("The Solar API took too long to respond.");
    }
    throw new SolarApiError(
      "Could not reach the Solar API. Check your internet connection and try again.",
    );
  }

  const payload = (await response.json().catch(() => null)) as
    | ApiEnvelope<T>
    | null;

  if (!payload) {
    throw new SolarApiError(
      `Solar API returned an invalid response (HTTP ${response.status}).`,
      undefined,
      response.status,
    );
  }

  if (!response.ok || payload.code !== 0) {
    throw new SolarApiError(
      payload.localMessage || payload.message || `Request failed (HTTP ${response.status}).`,
      payload.code,
      response.status,
    );
  }

  return payload.data;
}

/**
 * The Solar API expects the password as an MD5 digest. Accept either a raw
 * password (hashed here) or an already-hashed 32-character digest.
 */
function normalizePassword(password: string): string {
  const value = password.trim();
  return /^[a-fA-F0-9]{32}$/.test(value)
    ? value.toLowerCase()
    : createHash("md5").update(value).digest("hex");
}

export async function login(
  account: string,
  password: string,
): Promise<LoginData> {
  return request<LoginData>("/login/account", {
    method: "POST",
    body: { account, password: normalizePassword(password) },
  });
}

/** Exchange a still-valid refresh token for a fresh access token. */
export async function refreshAccessToken(
  accessToken: string,
  refreshToken: string,
): Promise<LoginData> {
  return request<LoginData>("/login/refresh/access/token", {
    method: "POST",
    body: { accessToken, refreshToken },
  });
}

export async function logout(
  accessToken: string,
  userId: string,
): Promise<void> {
  try {
    await request<unknown>("/login/logout", {
      method: "POST",
      token: accessToken,
      body: { userId, accessToken },
    });
  } catch {
    // Local sign-out should always succeed even if the remote call fails.
  }
}

export async function getStations(token: string): Promise<Station[]> {
  const result = await request<Paginated<Station>>("/station/list", {
    method: "POST",
    token,
    body: { page: 1, count: 20 },
  });
  return result.list ?? [];
}

export async function getDevices(
  token: string,
  stationId: string,
): Promise<Device[]> {
  const result = await request<Paginated<Device>>("/device/list", {
    method: "POST",
    token,
    body: { page: 1, count: 20, stationId },
  });
  return result.list ?? [];
}

export async function getLatestState(
  token: string,
  deviceId: string,
): Promise<DeviceState> {
  return request<DeviceState>("/remote/device/state/latest", {
    token,
    query: { deviceId, dataSource: 1 },
  });
}

type SummaryProperty = {
  property?: {
    key?: string;
    name?: string;
    description?: string;
    unit?: string;
  };
  timePoints?: Array<{
    time?: string;
    value?: number;
    isRealValue?: boolean;
  }>;
};

type SummaryResponse = {
  properties?: SummaryProperty[];
};

/**
 * Different inverter families publish the same monthly quantity under
 * different keys, so fall back to the property's display name/description.
 * The metric keys are not guaranteed to be stable across models.
 */
function classifySummaryProperty(
  key: string,
  name: string,
  description: string,
): keyof MonthlyEnergySummary | undefined {
  const lowerKey = key.toLowerCase();
  const label = `${name} ${description}`.toLowerCase();

  if (
    lowerKey.includes("battery") ||
    label.includes("battery") ||
    label.includes("电池")
  ) {
    if (/discharg|放电/.test(`${lowerKey} ${label}`)) return "batteryDischarge";
    if (/charg|充电/.test(`${lowerKey} ${label}`)) return "batteryCharge";
  }

  if (
    /export|sell|togrid/.test(lowerKey) ||
    /export|sell|to grid|上网|卖电/.test(label)
  ) {
    return "gridExport";
  }

  if (
    lowerKey.includes("buy") ||
    lowerKey.includes("gridimport") ||
    /grid import|购电|买电/.test(label)
  ) {
    return "gridImport";
  }

  if (
    /consume|consumption|load/.test(lowerKey) ||
    /consum|load|用电|负荷/.test(label)
  ) {
    return "consumption";
  }

  if (
    /pvgenerat|generatedenergy/.test(lowerKey) ||
    /pv|solar|generat|发电/.test(label)
  ) {
    return "pvGenerated";
  }

  return undefined;
}

function currentSummaryPeriod(now = new Date()): {
  year: string;
  monthKey: string;
} {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: TIME_ZONE,
      year: "numeric",
      month: "2-digit",
    }).formatToParts(now);
    const part = (type: string) =>
      parts.find((item) => item.type === type)?.value ?? "";
    const year = part("year");
    const month = part("month");
    return { year, monthKey: `${year}-${month}` };
  } catch {
    const year = String(now.getUTCFullYear());
    const month = String(now.getUTCMonth() + 1).padStart(2, "0");
    return { year, monthKey: `${year}-${month}` };
  }
}

/**
 * Fetch the station's current-month energy totals. The same response carries
 * PV generation, total consumption, and grid import, which lets the dashboard
 * estimate how much home load was served by solar/battery instead of the grid.
 */
export async function getMonthlyEnergySummary(
  token: string,
  stationId: string,
): Promise<MonthlyEnergySummary | undefined> {
  const { year, monthKey } = currentSummaryPeriod();
  const data = await request<SummaryResponse>(
    "/stationOverView/stateAttributeSummary/category/yearly",
    {
      method: "POST",
      token,
      query: {
        stationId,
        summaryCategoryKey: "pvInverterElectricityQuantityClass",
      },
      body: { time: year },
    },
  );

  const result: MonthlyEnergySummary = {};
  for (const item of data.properties ?? []) {
    const property = item.property;
    const key = property?.key;
    if (!key) continue;

    const point = item.timePoints?.find(
      (entry) => entry.time === monthKey && entry.isRealValue !== false,
    );
    const value = Number(point?.value);
    if (!Number.isFinite(value)) continue;

    const field = classifySummaryProperty(
      key,
      property?.name ?? "",
      property?.description ?? "",
    );
    if (field) result[field] = value;
  }

  return Object.keys(result).length > 0 ? result : undefined;
}

type DashboardEnergyPoint = {
  time?: string;
  value?: number;
  isRealValue?: boolean;
  batteryPackDisChargeQuantity?: number;
  batteryPackChargeQuantity?: number;
  generatedEnergy?: number;
};

function sumRealDashboardPoints(
  points: DashboardEnergyPoint[] | undefined,
  field: keyof DashboardEnergyPoint,
): number | undefined {
  if (!Array.isArray(points)) return undefined;

  let total = 0;
  let seen = false;
  for (const point of points) {
    if (!point || point.isRealValue === false) continue;
    const numeric = Number(point[field] ?? point.value);
    if (!Number.isFinite(numeric)) continue;
    total += numeric;
    seen = true;
  }
  return seen ? total : undefined;
}

/**
 * The station-summary endpoint does not always publish battery discharge, so
 * read the dedicated dashboard series as a second source. It is account-scoped
 * (no stationId), which is fine for the single-station dashboard and is only
 * used when the per-station summary has no discharge value.
 */
export async function getMonthlyBatteryDischarge(
  token: string,
): Promise<number | undefined> {
  const points = await request<DashboardEnergyPoint[]>(
    "/dashboard/summary/station/batteryPack/disCharge/monthly",
    { method: "POST", token, body: {} },
  );
  return sumRealDashboardPoints(points, "batteryPackDisChargeQuantity");
}
