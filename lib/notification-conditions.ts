export type CompareOperator = "=" | "<" | ">";

export type ConditionField = {
  enabled: boolean;
  operator: CompareOperator;
  value: number;
};

export type TimeConditionField = {
  enabled: boolean;
  /** "HH:MM" 24h local device time */
  start: string;
  /** "HH:MM" 24h local device time */
  end: string;
  /**
   * Legacy single-time fields kept for backward compatibility with older saved
   * conditions. When present (and start/end are missing), matching falls back
   * to the old operator+value behavior.
   */
  operator?: CompareOperator;
  value?: string;
};

export type NotificationCondition = {
  id: string;
  name: string;
  enabled: boolean;
  pv: ConditionField;
  batterySoc: ConditionField;
  load: ConditionField;
  grid: ConditionField;
  time: TimeConditionField;
  message: string;
  /** Minimum minutes between repeated announcements of the same condition. */
  cooldownMinutes: number;
  createdAt: number;
  updatedAt: number;
};

export type ConditionTelemetry = {
  generationPower: number;
  batterySoc: number;
  loadPower: number;
  batteryPower: number;
  gridPower: number;
  /** Local device hour 0-23 */
  localHour: number;
  /** Local device minute 0-59 */
  localMinute: number;
};

const DB_NAME = "helio-notifications";
const DB_VERSION = 1;
const STORE = "conditions";
const LS_KEY = "helio-notification-conditions";
const PRESET_SEEDED_KEY = "helio-notification-presets-seeded";

/** Ready-made notifications given to first-time users. */
export const STARTER_PRESET_META = [
  { id: "preset-battery-capacity", name: "Battery capacity update" },
  { id: "preset-load-consumption", name: "Latest load consumption" },
  { id: "preset-battery-25", name: "Battery reaches 25%" },
] as const;

function hasIndexedDb(): boolean {
  return typeof window !== "undefined" && typeof window.indexedDB !== "undefined";
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB open failed"));
  });
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed"));
  });
}

function readLocalFallback(): NotificationCondition[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(LS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as NotificationCondition[]) : [];
  } catch {
    return [];
  }
}

function writeLocalFallback(conditions: NotificationCondition[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LS_KEY, JSON.stringify(conditions));
  } catch {
    // ignore
  }
}

function normalizeCondition(raw: NotificationCondition): NotificationCondition {
  // Migrate legacy single-time conditions (operator+value) to start/end window.
  const time = raw.time as TimeConditionField & { operator?: CompareOperator; value?: string };
  const hasWindow = typeof time?.start === "string" && typeof time?.end === "string";
  const legacyValue = typeof time?.value === "string" ? time.value : "12:00";
  const normalizedTime: TimeConditionField = hasWindow
    ? { enabled: !!time.enabled, start: time.start, end: time.end }
    : {
        enabled: !!time?.enabled,
        start: legacyValue,
        end: legacyValue,
        operator: time?.operator,
        value: time?.value,
      };

  return {
    ...defaultCondition(),
    ...raw,
    grid: raw.grid ?? { enabled: false, operator: ">", value: 0 },
    time: normalizedTime,
  };
}

export async function loadConditions(): Promise<NotificationCondition[]> {
  const normalizeList = (items: unknown[]): NotificationCondition[] =>
    (Array.isArray(items) ? items : [])
      .filter((item): item is NotificationCondition => !!item && typeof item === "object")
      .map((item) => normalizeCondition(item as NotificationCondition))
      .sort((a, b) => a.createdAt - b.createdAt);

  if (!hasIndexedDb()) return normalizeList(readLocalFallback());
  try {
    const db = await openDb();
    const tx = db.transaction(STORE, "readonly");
    const store = tx.objectStore(STORE);
    const items = await requestToPromise(store.getAll() as IDBRequest<NotificationCondition[]>);
    db.close();
    const list = normalizeList(items as unknown[]);
    // Keep localStorage mirror for environments where IDB is flaky.
    writeLocalFallback(list);
    return list;
  } catch {
    return normalizeList(readLocalFallback());
  }
}

export async function saveAllConditions(conditions: NotificationCondition[]): Promise<void> {
  writeLocalFallback(conditions);
  if (!hasIndexedDb()) return;
  try {
    const db = await openDb();
    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    store.clear();
    for (const condition of conditions) {
      store.put(condition);
    }
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("IndexedDB write failed"));
      tx.onabort = () => reject(tx.error ?? new Error("IndexedDB write aborted"));
    });
    db.close();
  } catch {
    // localStorage fallback already written
  }
}

export async function saveCondition(condition: NotificationCondition): Promise<NotificationCondition[]> {
  const all = await loadConditions();
  const idx = all.findIndex((c) => c.id === condition.id);
  const next = idx >= 0
    ? all.map((c) => (c.id === condition.id ? condition : c))
    : [...all, condition].sort((a, b) => a.createdAt - b.createdAt);
  await saveAllConditions(next);
  return next;
}

export async function deleteCondition(id: string): Promise<NotificationCondition[]> {
  const all = await loadConditions();
  const next = all.filter((c) => c.id !== id);
  await saveAllConditions(next);
  return next;
}

export function createConditionId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "cond_" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

export function defaultCondition(): NotificationCondition {
  const now = Date.now();
  return {
    id: createConditionId(),
    name: "",
    enabled: true,
    pv: { enabled: true, operator: ">", value: 2.5 },
    batterySoc: { enabled: true, operator: "<", value: 100 },
    load: { enabled: false, operator: ">", value: 0 },
    grid: { enabled: false, operator: ">", value: 0 },
    time: { enabled: false, start: "06:00", end: "18:00" },
    message:
      "Solar harvest is high but the battery is not full yet. Avoid heavy loads for now.",
    cooldownMinutes: 10,
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Examples that teach the live-value placeholders by using them in real alerts.
 * They are copied (never reused) so editing one never changes a preset template.
 */
const STARTER_PRESET_TEMPLATES: NotificationCondition[] = [
  {
    id: "preset-battery-capacity",
    name: "Battery capacity update",
    enabled: true,
    pv: { enabled: false, operator: ">", value: 0 },
    batterySoc: { enabled: true, operator: "<", value: 100 },
    load: { enabled: false, operator: ">", value: 0 },
    grid: { enabled: false, operator: ">", value: 0 },
    time: { enabled: true, start: "07:00", end: "19:00" },
    message:
      "Battery capacity is at {batterySoc}. Solar harvest is {pvKw} right now.",
    cooldownMinutes: 720,
    createdAt: 1,
    updatedAt: 1,
  },
  {
    id: "preset-load-consumption",
    name: "Latest load consumption",
    enabled: true,
    pv: { enabled: false, operator: ">", value: 0 },
    batterySoc: { enabled: false, operator: "<", value: 100 },
    load: { enabled: true, operator: ">", value: 0.1 },
    grid: { enabled: false, operator: ">", value: 0 },
    time: { enabled: true, start: "07:00", end: "22:00" },
    message:
      "Latest load consumption is {loadKw}. The battery is at {batterySoc} and is {batteryStatus}. Solar harvest is {pvKw}.",
    cooldownMinutes: 240,
    createdAt: 2,
    updatedAt: 2,
  },
  {
    id: "preset-battery-25",
    name: "Battery reaches 25%",
    enabled: true,
    pv: { enabled: false, operator: ">", value: 0 },
    batterySoc: { enabled: true, operator: "<", value: 25 },
    load: { enabled: false, operator: ">", value: 0 },
    grid: { enabled: false, operator: ">", value: 0 },
    time: { enabled: false, start: "00:00", end: "23:59" },
    message:
      "Battery has reached {batterySoc} and is {batteryStatus}. The grid is {gridStatus}. Please avoid heavy loads until solar harvest recovers.",
    cooldownMinutes: 30,
    createdAt: 3,
    updatedAt: 3,
  },
];

function clonePreset(template: NotificationCondition, id = template.id): NotificationCondition {
  const now = Date.now();
  return {
    ...template,
    id,
    pv: { ...template.pv },
    batterySoc: { ...template.batterySoc },
    load: { ...template.load },
    grid: { ...template.grid },
    time: { ...template.time },
    createdAt: now,
    updatedAt: now,
  };
}

/** Create a fresh, editable notification from one of the starter presets. */
export function createPresetCondition(presetId: string): NotificationCondition | null {
  const template = STARTER_PRESET_TEMPLATES.find((item) => item.id === presetId);
  if (!template) return null;
  return clonePreset(template, createConditionId());
}

/** Only deduplicates an in-flight seed; never caches the condition list. */
let presetSeeding: Promise<void> | null = null;

/**
 * Seed the starter presets once, only for users who have no saved conditions.
 * Deleting every condition afterwards is respected: presets are not re-added.
 * Always reads the latest saved conditions so changes appear immediately
 * without a full page reload.
 */
export async function ensurePresetConditions(): Promise<NotificationCondition[]> {
  if (typeof window === "undefined") return [];
  let alreadySeeded = false;
  try {
    alreadySeeded = window.localStorage.getItem(PRESET_SEEDED_KEY) === "1";
  } catch {
    // ignore
  }

  if (!alreadySeeded && !presetSeeding) {
    presetSeeding = (async () => {
      const existing = await loadConditions();
      if (existing.length > 0) {
        // Existing users have already chosen their own alerts; don't seed later.
        try {
          window.localStorage.setItem(PRESET_SEEDED_KEY, "1");
        } catch {
          // ignore
        }
        return;
      }

      const now = Date.now();
      const starters = STARTER_PRESET_TEMPLATES.map((template, index) => ({
        ...clonePreset(template),
        createdAt: now + index,
        updatedAt: now + index,
      }));
      await saveAllConditions(starters);
      try {
        window.localStorage.setItem(PRESET_SEEDED_KEY, "1");
      } catch {
        // ignore
      }
    })().finally(() => {
      presetSeeding = null;
    });
  }

  if (presetSeeding) await presetSeeding;
  return loadConditions();
}

function compareNumber(actual: number, operator: CompareOperator, target: number): boolean {
  switch (operator) {
    case "=":
      return Math.abs(actual - target) < 0.05;
    case "<":
      return actual < target;
    case ">":
      return actual > target;
    default:
      return false;
  }
}

function parseTimeToMinutes(value: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!m) return null;
  const hour = Number(m[1]);
  const minute = Number(m[2]);
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;
  return hour * 60 + minute;
}

function compareTimeWindow(
  localHour: number,
  localMinute: number,
  field: TimeConditionField,
): boolean {
  const startMinutes = parseTimeToMinutes(field.start);
  const endMinutes = parseTimeToMinutes(field.end);

  // Backward compatibility for older saved conditions using operator+value.
  if (startMinutes === null || endMinutes === null) {
    const legacyValue = field.value ?? "";
    const legacyOperator = field.operator ?? "=";
    const targetMinutes = parseTimeToMinutes(legacyValue);
    if (targetMinutes === null) return false;
    const actualMinutes = localHour * 60 + localMinute;
    switch (legacyOperator) {
      case "=":
        return actualMinutes === targetMinutes;
      case "<":
        return actualMinutes < targetMinutes;
      case ">":
        return actualMinutes > targetMinutes;
      default:
        return false;
    }
  }

  const actualMinutes = localHour * 60 + localMinute;
  // Normal same-day window (e.g. 06:00-18:00). End is inclusive.
  if (startMinutes <= endMinutes) {
    return actualMinutes >= startMinutes && actualMinutes <= endMinutes;
  }
  // Overnight window (e.g. 22:00-05:00).
  return actualMinutes >= startMinutes || actualMinutes <= endMinutes;
}

export function matchesCondition(
  condition: NotificationCondition,
  telemetry: ConditionTelemetry,
): boolean {
  if (!condition.enabled) return false;
  if (condition.pv.enabled && !compareNumber(telemetry.generationPower, condition.pv.operator, condition.pv.value)) {
    return false;
  }
  if (
    condition.batterySoc.enabled &&
    !compareNumber(telemetry.batterySoc, condition.batterySoc.operator, condition.batterySoc.value)
  ) {
    return false;
  }
  if (condition.load.enabled && !compareNumber(telemetry.loadPower, condition.load.operator, condition.load.value)) {
    return false;
  }
  if (
    condition.grid.enabled &&
    !compareNumber(Math.abs(telemetry.gridPower), condition.grid.operator, condition.grid.value)
  ) {
    return false;
  }
  if (
    condition.time.enabled &&
    !compareTimeWindow(telemetry.localHour, telemetry.localMinute, condition.time)
  ) {
    return false;
  }
  // Avoid firing empty conditions with no message.
  if (!condition.message.trim()) return false;
  // At least one field must be enabled.
  if (
    !condition.pv.enabled &&
    !condition.batterySoc.enabled &&
    !condition.load.enabled &&
    !condition.grid.enabled &&
    !condition.time.enabled
  ) {
    return false;
  }
  return true;
}

function formatTimeWindow(field: TimeConditionField): string {
  const start = parseTimeToMinutes(field.start);
  const end = parseTimeToMinutes(field.end);
  if (start !== null && end !== null) return `Time ${field.start}–${field.end}`;
  // Legacy fallback
  if (field.value) return `Time ${field.operator ?? "="} ${field.value}`;
  return "Time (not set)";
}

export function formatConditionSummary(condition: NotificationCondition): string {
  const parts: string[] = [];
  if (condition.pv.enabled) parts.push(`PV ${condition.pv.operator} ${condition.pv.value} kW`);
  if (condition.batterySoc.enabled) parts.push(`Battery ${condition.batterySoc.operator} ${condition.batterySoc.value}%`);
  if (condition.load.enabled) parts.push(`Load ${condition.load.operator} ${condition.load.value} kW`);
  if (condition.grid.enabled) parts.push(`Grid ${condition.grid.operator} ${condition.grid.value} kW`);
  if (condition.time.enabled) parts.push(formatTimeWindow(condition.time));
  return parts.length > 0 ? parts.join(" · ") : "No active rules";
}

export function conditionStorageLabel(): string {
  return hasIndexedDb() ? "Stored locally in IndexedDB on this device" : "Stored locally on this device";
}

function formatTemplateNumber(value: number, digits = 1): string {
  if (!Number.isFinite(value)) return "0";
  const fixed = value.toFixed(digits);
  return fixed.replace(/\.0+$|(?<=\.\d*[1-9])0+$/, "").replace(/\.$/, "");
}

export type ConditionMessageToken = {
  token: string;
  label: string;
  description: string;
  /** Spoken unit appended automatically after the live value. */
  unit?: string;
  /** Example of the spoken value, shown in the in-app tutorial. */
  example: string;
};

/** Live values users can insert into a notification message. */
export const CONDITION_MESSAGE_TOKENS: ConditionMessageToken[] = [
  {
    token: "{pvKw}",
    label: "PV kW",
    description: "Current solar generation",
    unit: "kilowatts",
    example: "4.2 kilowatts",
  },
  {
    token: "{batterySoc}",
    label: "Battery %",
    description: "Battery capacity / state of charge",
    unit: "percent",
    example: "78 percent",
  },
  {
    token: "{batteryPowerKw}",
    label: "Battery kW",
    description: "Battery charge / discharge power",
    unit: "kilowatts",
    example: "1.5 kilowatts",
  },
  {
    token: "{batteryStatus}",
    label: "Battery status",
    description: "Whether the battery is charging or discharging",
    example: "discharging",
  },
  {
    token: "{loadKw}",
    label: "Load kW",
    description: "Latest home load consumption",
    unit: "kilowatts",
    example: "1.3 kilowatts",
  },
  {
    token: "{gridKw}",
    label: "Grid kW",
    description: "Grid import / export power",
    unit: "kilowatts",
    example: "0.8 kilowatts",
  },
  {
    token: "{gridStatus}",
    label: "Grid status",
    description: "Whether the grid is importing or exporting",
    example: "importing from grid",
  },
  {
    token: "{time}",
    label: "Time",
    description: "Current time on this device (24-hour)",
    example: "14:35",
  },
];

/** Tokens from older saved messages, kept working without extra typing. */
const TOKEN_ALIASES: Record<string, string> = {
  "{pv}": "{pvKw}",
  "{batteryPercent}": "{batterySoc}",
  "{batteryPower}": "{batteryPowerKw}",
  "{loadPowerKw}": "{loadKw}",
  "{load}": "{loadKw}",
  "{gridPowerKw}": "{gridKw}",
  "{grid}": "{gridKw}",
};

/**
 * Units are spoken for the user, so remove any unit they typed next to a token
 * in an older message. Otherwise "Battery is {batterySoc}%" would become
 * "Battery is 78 percent%".
 */
function stripTypedUnits(template: string): string {
  let out = template;
  const unitTokens = [
    ...CONDITION_MESSAGE_TOKENS.filter((item) => item.unit).map((item) => item.token),
    ...Object.keys(TOKEN_ALIASES),
  ];
  for (const token of unitTokens) {
    const escaped = token.replace(/[{}]/g, "\\$&");
    out = out.replace(
      new RegExp(`${escaped}\\s*(?:%|percent\\b|kilowatts?\\b|kw\\b)`, "gi"),
      token,
    );
  }
  return out;
}

export function renderConditionMessage(
  template: string,
  telemetry: ConditionTelemetry,
): string {
  const gridAbs = Math.abs(telemetry.gridPower);
  const batteryAbs = Math.abs(telemetry.batteryPower);
  const gridStatus =
    telemetry.gridPower > 0.05
      ? "importing from grid"
      : telemetry.gridPower < -0.05
        ? "exporting to grid"
        : "not using grid";

  const rawValues: Record<string, string> = {
    "{pvKw}": formatTemplateNumber(telemetry.generationPower, 2),
    "{batterySoc}": formatTemplateNumber(telemetry.batterySoc, 0),
    "{batteryPowerKw}": formatTemplateNumber(batteryAbs, 2),
    "{batteryStatus}":
      telemetry.batteryPower > 0.05
        ? "discharging"
        : telemetry.batteryPower < -0.05
          ? "charging"
          : "idle",
    "{loadKw}": formatTemplateNumber(telemetry.loadPower, 2),
    "{gridKw}": formatTemplateNumber(gridAbs, 2),
    "{gridStatus}": gridStatus,
    "{time}": `${String(telemetry.localHour).padStart(2, "0")}:${String(telemetry.localMinute).padStart(2, "0")}`,
  };

  // Add the unit here so nobody has to type "%" or "kilowatts" after a token.
  const replacements: Record<string, string> = { ...rawValues };
  for (const item of CONDITION_MESSAGE_TOKENS) {
    if (item.unit) replacements[item.token] = `${rawValues[item.token]} ${item.unit}`;
  }
  for (const [alias, canonical] of Object.entries(TOKEN_ALIASES)) {
    replacements[alias] = replacements[canonical];
  }

  let out = stripTypedUnits(template);
  for (const [token, value] of Object.entries(replacements)) {
    out = out.split(token).join(value);
  }
  return out;
}
