"use client";

import {
  useCallback,
  useEffect,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";
import { ChartIcon, CheckIcon, CloseIcon, PencilIcon } from "@/components/icons";
import {
  ENERGY_RATE_EVENT,
  energyRateStorageKey,
  loadStoredEnergyRate,
  parseEnergyRate,
  storeEnergyRate,
  type EnergyRateEventDetail,
} from "@/lib/energy-rate";
import { dateOnly, money, num } from "@/lib/format";

function parseAnchorDay(installedAt?: string): number | null {
  if (!installedAt) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(installedAt);
  if (match) {
    const day = Number(match[3]);
    return day >= 1 && day <= 31 ? day : null;
  }
  const date = new Date(installedAt);
  const day = date.getDate();
  return Number.isFinite(day) ? day : null;
}

function daysInMonth(year: number, monthIndex: number): number {
  return new Date(year, monthIndex + 1, 0).getDate();
}

// DU-style billing cycle anchored to the install day (e.g. installed Jul 8 ->
// cycles run 8th-to-8th). Returns the number of days in the current cycle so
// the monthly projection follows real billing periods (28-31) instead of a
// fixed 30-day month.
function billingCycleDays(installedAt: string | undefined, now = new Date()): number {
  const anchorDay = parseAnchorDay(installedAt);
  const year = now.getFullYear();
  const month = now.getMonth();
  if (!anchorDay) return daysInMonth(year, month);

  const thisMonthAnchor = Math.min(anchorDay, daysInMonth(year, month));
  let startYear = year;
  let startMonth = month;
  if (now.getDate() < thisMonthAnchor) {
    startMonth -= 1;
    if (startMonth < 0) {
      startMonth = 11;
      startYear -= 1;
    }
  }

  const startDay = Math.min(anchorDay, daysInMonth(startYear, startMonth));
  const start = new Date(startYear, startMonth, startDay);

  let nextYear = startYear;
  let nextMonth = startMonth + 1;
  if (nextMonth > 11) {
    nextMonth = 0;
    nextYear += 1;
  }
  const nextDay = Math.min(anchorDay, daysInMonth(nextYear, nextMonth));
  const next = new Date(nextYear, nextMonth, nextDay);

  const diff = Math.round((next.getTime() - start.getTime()) / 86400000);
  return diff > 0 ? diff : daysInMonth(year, month);
}

function daysSinceInstalled(installedAt?: string, now = new Date()): number | null {
  if (!installedAt) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(installedAt);
  let installed: Date;
  if (match) {
    installed = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  } else {
    installed = new Date(installedAt);
  }
  if (!Number.isFinite(installed.getTime())) return null;
  const diff = Math.floor((now.getTime() - installed.getTime()) / 86400000);
  return diff > 0 ? diff : null;
}

function subscribeToEnergyRate(
  stationId: string,
  onChange: () => void,
): () => void {
  const onRateChange = (event: Event) => {
    const detail = (event as CustomEvent<EnergyRateEventDetail>).detail;
    if (detail?.stationId === stationId) onChange();
  };
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === energyRateStorageKey(stationId)) {
      onChange();
    }
  };

  window.addEventListener(ENERGY_RATE_EVENT, onRateChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(ENERGY_RATE_EVENT, onRateChange);
    window.removeEventListener("storage", onStorage);
  };
}

function useEnergyRate(stationId: string, defaultRate: number) {
  const subscribe = useCallback(
    (onChange: () => void) => subscribeToEnergyRate(stationId, onChange),
    [stationId],
  );
  const rate = useSyncExternalStore(
    subscribe,
    () => loadStoredEnergyRate(stationId) ?? defaultRate,
    () => defaultRate,
  );

  // First login: snapshot the plant's configured rate so later edits are
  // local-only and the API value stays the baseline default.
  useEffect(() => {
    if (loadStoredEnergyRate(stationId) === null && defaultRate > 0) {
      storeEnergyRate(stationId, defaultRate);
    }
  }, [stationId, defaultRate]);

  function save(next: number | null) {
    storeEnergyRate(stationId, next === null ? null : parseEnergyRate(next));
  }

  return { rate, save };
}

export function EnergyRateRow({
  stationId,
  defaultRate,
  currencyCode,
}: {
  stationId: string;
  defaultRate: number;
  currencyCode?: string;
}) {
  const { rate, save } = useEnergyRate(stationId, defaultRate);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const currency = currencyCode || "PHP";
  const overridden = rate !== defaultRate;

  function startEditing() {
    setDraft(rate > 0 ? String(rate) : "");
    setError("");
    setEditing(true);
  }

  function cancelEditing() {
    setEditing(false);
    setError("");
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (parseEnergyRate(draft) === null) {
      setError("Enter a rate above zero.");
      return;
    }
    save(Number(draft));
    setEditing(false);
    setError("");
  }

  function resetRate() {
    save(null);
    setEditing(false);
    setError("");
  }

  return (
    <div className="flex items-start gap-3">
      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/[0.04] text-solar-muted">
        <ChartIcon className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] text-solar-muted">Energy rate</p>
          {editing ? null : (
            <button
              type="button"
              onClick={startEditing}
              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold text-solar-gold transition-colors hover:bg-solar-gold/10"
            >
              <PencilIcon className="h-3 w-3" />
              Edit
            </button>
          )}
        </div>

        {editing ? (
          <form onSubmit={submit} className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <div className="flex items-center gap-1.5 rounded-lg border border-solar-gold/30 bg-solar-ink/70 px-2 py-1">
              <span className="text-[10px] font-semibold text-solar-muted">
                {currency}
              </span>
              <input
                autoFocus
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0.01"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                aria-label="Energy rate per kWh"
                className="w-20 bg-transparent text-sm font-semibold text-white tabular-nums outline-none"
              />
              <span className="text-[10px] text-solar-muted">/ kWh</span>
            </div>
            <button
              type="submit"
              aria-label="Save energy rate"
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-solar-mint/15 text-solar-mint transition-colors hover:bg-solar-mint/25"
            >
              <CheckIcon className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={cancelEditing}
              aria-label="Cancel energy rate edit"
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-white/[0.05] text-solar-muted transition-colors hover:text-white"
            >
              <CloseIcon className="h-3.5 w-3.5" />
            </button>
          </form>
        ) : (
          <p className="truncate text-sm font-medium text-slate-100">
            {money(rate, currency)} / kWh
          </p>
        )}

        {error ? (
          <p role="alert" className="mt-1 text-[10px] text-red-300">
            {error}
          </p>
        ) : null}

        <p className="mt-1 text-[10px] text-solar-muted/70">
          {overridden ? (
            <>
              Saved on this device · default {money(defaultRate, currency)}
              <button
                type="button"
                onClick={resetRate}
                className="ml-1 text-solar-gold underline decoration-dotted underline-offset-2 hover:text-white"
              >
                reset
              </button>
            </>
          ) : (
            "Default rate from your plant"
          )}
        </p>
      </div>
    </div>
  );
}

export function EarningsSummary({
  stationId,
  defaultRate,
  currencyCode,
  dailyKwh,
  monthlyKwh,
  monthlyGridImport,
  monthlyGridExport,
  monthlyBatteryDischarge,
  totalKwh,
  lifetimeEarnings,
  co2,
  installedAt,
}: {
  stationId: string;
  defaultRate: number;
  currencyCode?: string;
  dailyKwh: number;
  monthlyKwh: number;
  monthlyConsumption?: number;
  monthlyGridImport?: number;
  monthlyGridExport?: number;
  monthlyBatteryDischarge?: number;
  monthlyBatteryCharge?: number;
  totalKwh: number;
  lifetimeEarnings: number;
  co2: number;
  installedAt?: string;
}) {
  const { rate } = useEnergyRate(stationId, defaultRate);
  const pvKwh = Math.max(0, monthlyKwh);
  const reportedBatteryKwh = Math.max(0, monthlyBatteryDischarge ?? 0);
  const gridExportKwh = Math.max(0, monthlyGridExport ?? 0);
  const gridImportKwh = Math.max(0, monthlyGridImport ?? 0);

  // Solar share: generation that stayed at the site (exports earn their own
  // income, so they are not counted as home savings).
  const solarShareKwh = Math.max(0, pvKwh - gridExportKwh);

  // Estimate monthly savings from daily PV generation projected over a full
  // billing cycle, plus this month's PV generation, then keep 90% as a
  // conservative figure (accounts for losses/variability and avoids over-counting).
  // The cycle is anchored to the install date (DU-style monthly billing, e.g.
  // installed Jul 8 -> 8th-to-8th), so the day count is dynamic (28-31) instead
  // of a fixed 30.
  const cycleDays = billingCycleDays(installedAt);
  const SAVINGS_FACTOR = 0.9;
  const projectedDailyKwh = Math.max(0, dailyKwh) * cycleDays;
  const monthlyBaseKwh = projectedDailyKwh + pvKwh;
  const monthlySelfConsumedKwh = monthlyBaseKwh * SAVINGS_FACTOR;

  const monthlySavings = monthlySelfConsumedKwh * rate;

  // Lifetime: mirror this month's savings method — project daily PV generation
  // over the days since install, plus the reported lifetime PV total, then apply
  // the same conservative factor. This avoids under-counting when the inverter's
  // lifetime counter is low.
  const installedDays = daysSinceInstalled(installedAt);
  const lifetimeProjectedKwh =
    installedDays && dailyKwh > 0 ? Math.max(0, dailyKwh) * installedDays : 0;
  const lifetimeBaseKwh = lifetimeProjectedKwh + Math.max(0, totalKwh);
  const lifetimeFromProjection =
    lifetimeBaseKwh > 0 ? lifetimeBaseKwh * SAVINGS_FACTOR : 0;
  const lifetimeFromTotalKwh = totalKwh > 0 ? totalKwh * SAVINGS_FACTOR : 0;
  const lifetimeEstimatedKwh =
    lifetimeFromProjection > 0 ? lifetimeFromProjection : lifetimeFromTotalKwh;
  const lifetimeSavings =
    lifetimeEstimatedKwh > 0 ? lifetimeEstimatedKwh * rate : lifetimeEarnings;
  const lifetimeIsEstimated = lifetimeEstimatedKwh > 0;

  const installedLabel = dateOnly(installedAt);
  const hasBattery = reportedBatteryKwh > 0;
  const showSplit = hasBattery || (pvKwh > 0 && gridExportKwh > 0);

  return (
    <div className="mt-7 border-t border-white/[0.07] pt-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-2">
        <div className="panel-soft p-4">
          <p className="text-[11px] text-solar-muted">This month&apos;s savings*</p>
          <p className="mt-1.5 text-lg font-bold text-solar-gold tabular-nums">
            {money(monthlySavings, currencyCode)}
          </p>
          <p className="mt-1 text-[10px] leading-relaxed text-solar-muted/70">
            ~{num(monthlySelfConsumedKwh, 0)} kWh est. this month
          </p>
          <p className="mt-0.5 text-[10px] leading-relaxed text-solar-muted/50">
            ({num(dailyKwh, 1)} kWh/day × {cycleDays}d + {num(pvKwh, 0)} kWh PV) × {Math.round(SAVINGS_FACTOR * 100)}%
          </p>
          {showSplit ? (
            <p className="mt-0.5 text-[10px] leading-relaxed text-solar-muted/50">
              {num(solarShareKwh, 1)} kWh solar kept on-site
              {hasBattery ? ` · ${num(reportedBatteryKwh, 1)} kWh battery discharge` : ""}
              {gridExportKwh > 0 ? ` · ${num(gridExportKwh, 1)} kWh exported` : ""}
              {gridImportKwh > 0 ? ` · ${num(gridImportKwh, 1)} kWh grid import` : ""}
            </p>
          ) : null}
        </div>
        <div className="panel-soft p-4">
          <p className="text-[11px] text-solar-muted">Lifetime earnings*</p>
          <p className="mt-1.5 text-lg font-bold text-solar-mint tabular-nums">
            {money(lifetimeSavings, currencyCode)}
          </p>
          <p className="mt-1 text-[10px] leading-relaxed text-solar-muted/70">
            {lifetimeIsEstimated ? "~" : ""}
            {num(lifetimeIsEstimated ? lifetimeEstimatedKwh : totalKwh, 0)} kWh
            {installedLabel !== "—" ? ` since ${installedLabel}` : ""}
          </p>
          {lifetimeIsEstimated ? (
            <p className="mt-0.5 text-[10px] leading-relaxed text-solar-muted/50">
              {lifetimeFromProjection > 0
                ? `(${num(dailyKwh, 1)} kWh/day × ${installedDays ?? 0}d + ${num(totalKwh, 0)} kWh PV) × ${Math.round(SAVINGS_FACTOR * 100)}%`
                : `${num(totalKwh, 0)} kWh lifetime PV × ${Math.round(SAVINGS_FACTOR * 100)}%`}
            </p>
          ) : null}
        </div>
        {/* <div className="panel-soft col-span-2 p-4 sm:col-span-1">
          <p className="text-[11px] text-solar-muted">CO₂ offset</p>
          <p className="mt-1.5 text-lg font-bold text-solar-cyan tabular-nums">
            {num(co2, 0)} <span className="text-xs font-medium">kg</span>
          </p>
          <p className="mt-1 text-[10px] leading-relaxed text-solar-muted/70">
            Carbon equivalent
          </p>
        </div> */}
      </div>
      <p className="mt-2.5 text-[10px] leading-relaxed text-solar-muted/60">
        * Estimates only. This month: today&apos;s PV generation projected over a{" "}
        {cycleDays}-day billing cycle (anchored to the install date) plus this
        month&apos;s PV generation, × {Math.round(SAVINGS_FACTOR * 100)}%.
        Lifetime: (today&apos;s PV generation × days since install + lifetime PV
        generation) × {Math.round(SAVINGS_FACTOR * 100)}%. Actual savings vary
        with weather, usage, and grid/battery behavior.
      </p>
    </div>
  );
}
