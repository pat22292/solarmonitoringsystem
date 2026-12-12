export const ENERGY_RATE_EVENT = "helio-energy-rate-change";

export type EnergyRateEventDetail = {
  stationId: string;
  rate: number | null;
};

/** Rates are stored per station so multiple plants never share an override. */
export function energyRateStorageKey(stationId: string): string {
  return `helio-energy-rate:${stationId}`;
}

export function parseEnergyRate(value: unknown): number | null {
  const numeric =
    typeof value === "number"
      ? value
      : typeof value === "string"
        ? Number(value)
        : Number.NaN;
  return Number.isFinite(numeric) && numeric > 0 ? numeric : null;
}

export function loadStoredEnergyRate(stationId: string): number | null {
  if (typeof window === "undefined") return null;
  try {
    return parseEnergyRate(
      window.localStorage.getItem(energyRateStorageKey(stationId)),
    );
  } catch {
    return null;
  }
}

/**
 * Persist a rate (or remove the override with `null`) and notify every
 * dashboard island listening for the change.
 */
export function storeEnergyRate(stationId: string, rate: number | null): void {
  if (typeof window === "undefined") return;

  try {
    const key = energyRateStorageKey(stationId);
    if (rate === null) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, String(rate));
    }
  } catch {
    // Private browsing or a full storage quota: keep the in-memory rate.
  }

  window.dispatchEvent(
    new CustomEvent<EnergyRateEventDetail>(ENERGY_RATE_EVENT, {
      detail: { stationId, rate },
    }),
  );
}
