import type { ReactNode } from "react";
import { AdSenseLoader, AdSlot } from "@/components/adsense";
import {
  BatteryIcon,
  BoltIcon,
  ChartIcon,
  CheckIcon,
  ChevronDownIcon,
  ClockIcon,
  GridIcon,
  HomeIcon,
  LeafIcon,
  LocationIcon,
  SunIcon,
} from "@/components/icons";
import {
  fieldDisplay,
  fieldUnit,
  fieldValue,
  telemetryRows,
} from "@/lib/dashboard";
import { dateOnly, dateTime, num, timeOnly } from "@/lib/format";
import type { DashboardData, TelemetryField } from "@/lib/solar-types";
import { AutoRefresh } from "./auto-refresh";
import { logoutAction } from "./actions";
import { EarningsSummary, EnergyRateRow } from "./energy-rate";
import { EnergyFlow } from "./energy-flow";
import { LogoutButton } from "./logout-button";
import { NavMenu } from "./nav-menu";
import { OnboardingModal } from "./onboarding-modal";
import { VoiceAlerts } from "./voice-alerts";

type Tone = "gold" | "mint" | "cyan" | "violet";

const toneStyles: Record<Tone, { icon: string; ring: string; bar: string; text: string }> = {
  gold: {
    icon: "bg-solar-gold/12 text-solar-gold",
    ring: "border-solar-gold/20",
    bar: "from-solar-gold to-solar-amber",
    text: "text-solar-gold",
  },
  mint: {
    icon: "bg-solar-mint/12 text-solar-mint",
    ring: "border-solar-mint/20",
    bar: "from-solar-mint to-solar-cyan",
    text: "text-solar-mint",
  },
  cyan: {
    icon: "bg-solar-cyan/12 text-solar-cyan",
    ring: "border-solar-cyan/20",
    bar: "from-solar-cyan to-solar-mint",
    text: "text-solar-cyan",
  },
  violet: {
    icon: "bg-violet-400/12 text-violet-300",
    ring: "border-violet-400/20",
    bar: "from-violet-400 to-solar-cyan",
    text: "text-violet-300",
  },
};

export function DashboardView({
  data,
  account,
  promptVoice = false,
}: {
  data: DashboardData;
  account: string;
  promptVoice?: boolean;
}) {
  const { station, device, state, monthlySummary, fetchedAt } = data;
  const generation = fieldValue(state, "generationPower");
  const batteryPower = fieldValue(state, "batteryPower");
  const batterySoc = fieldValue(state, "batterySoc");
  const loadPower = fieldValue(state, "loadPower");
  const gridPower = fieldValue(state, "gridPower");
  const installed = station.installedCapacity || device.ratedPower || 6;
  const capacityPercent = Math.min(
    100,
    Math.max(0, (generation / installed) * 100),
  );

  const daily =
    fieldValue(state, "dailyGeneration") ||
    Number(station.summaryProperty?.dailyProducedQuantity ?? 0) ||
    Number(device.dailyProducedQuantity ?? 0);
  const monthly =
    fieldValue(state, "monthlyGeneration") ||
    Number(station.summaryProperty?.monthlyProducedQuantity ?? 0) ||
    Number(monthlySummary?.pvGenerated ?? 0);
  // Live telemetry can report 0 for counters the portal does not track, so
  // take the larger of telemetry and the monthly summary instead of letting a
  // zero hide the summary value.
  const monthlyGridImport =
    Math.max(
      fieldValue(state, "monthlyGridImport"),
      Number(monthlySummary?.gridImport ?? 0),
    ) || undefined;
  const monthlyGridExport =
    Math.max(
      fieldValue(state, "monthlyGridExport"),
      Number(monthlySummary?.gridExport ?? 0),
    ) || undefined;
  const monthlyBatteryDischarge =
    Math.max(
      fieldValue(state, "monthlyBatteryDischarge"),
      Number(monthlySummary?.batteryDischarge ?? 0),
    ) || undefined;
  const yearly =
    fieldValue(state, "yearlyGeneration") ||
    Number(station.summaryProperty?.yearlyProducedQuantity ?? 0);
  const total =
    fieldValue(state, "totalGeneration") ||
    Number(station.summaryProperty?.totalProducedQuantity ?? 0);
  const lifetimeEarnings = Number(
    station.totalEarnings ?? station.summaryProperty?.totalIncome ?? 0,
  );
  const installedAt = station.installedAt || station.createdAt;
  const energyRate = Number(station.energyIncomePrice ?? 0);
  const co2 = Number(
    station.summaryProperty?.co2EmissionReduction ??
    station.summaryProperty?.savingStandardCarbon ??
    0,
  );

  const isOnline = device.isOnline ?? device.state === 0;
  const workingState = fieldDisplay(state, "workingState", "Unknown");

  // Curated highlights from the raw inverter telemetry. These fill the space
  // under the generation totals with the readings worth watching day to day.
  const liveSignals = [
    { label: "PV1 power", value: fieldDisplay(state, "pv1Power", ""), unit: fieldUnit(state, "pv1Power") || "kW" },
    { label: "PV2 power", value: fieldDisplay(state, "pv2Power", ""), unit: fieldUnit(state, "pv2Power") || "kW" },
    { label: "Battery voltage", value: fieldDisplay(state, "batteryVoltage", ""), unit: fieldUnit(state, "batteryVoltage") || "V" },
    { label: "Charge current", value: fieldDisplay(state, "batteryChargeCurrent", ""), unit: fieldUnit(state, "batteryChargeCurrent") || "A" },
    { label: "Discharge current", value: fieldDisplay(state, "batteryDischargeCurrent", ""), unit: fieldUnit(state, "batteryDischargeCurrent") || "A" },
    { label: "Inverter temp", value: fieldDisplay(state, "temperature", ""), unit: fieldUnit(state, "temperature") || "°C" },
    { label: "AC frequency", value: fieldDisplay(state, "acFrequency", ""), unit: fieldUnit(state, "acFrequency") || "Hz" },
    { label: "Charging stage", value: fieldDisplay(state, "chargeStep", ""), unit: "" },
    { label: "Grid status", value: fieldDisplay(state, "mainsStatus", ""), unit: "" },
  ].filter((item) => item.value && item.value !== "—" && item.value !== "Null");

  return (
    <div className="grid-backdrop min-h-screen">
      <AdSenseLoader />
      <header className="sticky top-0 z-20 border-b border-white/[0.06] bg-[#060f1a]/85 backdrop-blur-xl">
        <div className="flex w-full items-center gap-2 px-3 py-2.5 sm:gap-4 sm:px-6 xl:px-8 2xl:px-10">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-solar-gold to-solar-amber text-solar-ink shadow-lg">
              <SunIcon className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm leading-tight font-bold tracking-[0.16em] text-white">
                HELIO
              </p>
              <p className="max-w-[180px] truncate text-[11px] text-solar-muted sm:max-w-[320px] 2xl:max-w-[420px]">
                Watch your sun
              </p>
              <p
                className="hidden max-w-[180px] truncate text-[10px] text-solar-muted/70 xl:block xl:max-w-[320px]"
                title={station.name}
              >
                {station.name || "Solar plant"}
              </p>
            </div>
            <span
              className={`hidden shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold md:inline-flex ${isOnline
                  ? "border-solar-mint/25 bg-solar-mint/10 text-solar-mint"
                  : "border-red-400/25 bg-red-400/10 text-red-300"
                }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${isOnline ? "live-dot bg-solar-mint" : "bg-red-400"
                  }`}
              />
              {isOnline ? "Online" : "Offline"}
            </span>
          </div>

          <div className="ml-auto flex min-w-0 items-center justify-end">
            <NavMenu account={account}>
              <OnboardingModal promptWelcome={promptVoice} />
              <VoiceAlerts
                batterySoc={batterySoc}
                batteryPower={batteryPower}
                generationPower={generation}
                loadPower={loadPower}
                gridPower={gridPower}
                timeZone={process.env.SOLAR_TIME_ZONE ?? "Asia/Manila"}
              />
              <AutoRefresh lastUpdated={timeOnly(fetchedAt)} />
              <form action={logoutAction} className="md:contents">
                <LogoutButton />
              </form>
            </NavMenu>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl space-y-5 px-5 py-6 sm:px-8 sm:py-8">
        <section className="grid gap-5 lg:grid-cols-[1.12fr_0.88fr]">
          <div className="panel glow-gold relative flex flex-col overflow-hidden p-6 sm:p-8">
            <div className="pointer-events-none absolute -top-28 -right-20 h-72 w-72 rounded-full bg-solar-gold/10 blur-3xl" />
            <div className="relative flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold tracking-[0.16em] text-solar-gold uppercase">
                  <BoltIcon className="h-4 w-4" />
                  Current generation
                </div>
                <div className="mt-3 flex items-baseline gap-2">
                  <span className="text-6xl font-bold tracking-tight text-white tabular-nums sm:text-7xl">
                    {num(generation)}
                  </span>
                  <span className="text-xl font-medium text-solar-muted">kW</span>
                </div>
                <p className="mt-2 text-sm text-solar-muted">
                  {num(capacityPercent, 0)}% of {num(installed)} kW installed capacity
                  · {workingState}
                </p>
              </div>
              <SunGraphic />
            </div>

            <div className="relative mt-7">
              <div className="h-2 overflow-hidden rounded-full bg-white/[0.07]">
                <div
                  className="bar-fill h-full rounded-full bg-gradient-to-r from-solar-gold via-solar-amber to-solar-mint"
                  style={{ width: `${capacityPercent}%` }}
                />
              </div>
            </div>

            <div className="relative mt-7 grid grid-cols-3 gap-3">
              <HeroStat label="Today" value={num(daily, 1)} unit="kWh" />
              <HeroStat label="This month" value={num(monthly, 0)} unit="kWh" />
              <HeroStat label="Lifetime" value={num(total, 0)} unit="kWh" />
            </div>

            {liveSignals.length > 0 ? (
              <div className="relative mt-auto pt-7">
                <div className="flex items-center justify-between gap-3 border-t border-white/[0.07] pt-5">
                  <p className="text-xs font-semibold tracking-[0.16em] text-solar-muted uppercase">
                    Live system details
                  </p>
                  <p className="text-[10px] text-solar-muted/70">from inverter telemetry</p>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-x-5 gap-y-4 sm:grid-cols-3">
                  {liveSignals.map((item) => (
                    <LiveSignal
                      key={item.label}
                      label={item.label}
                      value={item.value}
                      unit={item.unit}
                    />
                  ))}
                </div>
              </div>
            ) : null}
          </div>

          <div className="panel flex flex-col justify-between p-6 sm:p-7">
            <div>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold tracking-[0.16em] text-solar-muted uppercase">
                    Plant overview
                  </p>
                  <h2 className="mt-2 text-2xl font-bold tracking-tight text-white">
                    {station.name || "Solar plant"}
                  </h2>
                </div>
                <span className="pill border-solar-mint/20 bg-solar-mint/10 text-solar-mint">
                  <CheckIcon className="h-3.5 w-3.5" />
                  {station.stateDict || "Normal"}
                </span>
              </div>

              <div className="mt-6 space-y-3.5">
                <InfoRow
                  icon={<LocationIcon className="h-4 w-4" />}
                  label="Location"
                  value={[station.area, station.city, station.country]
                    .filter(Boolean)
                    .join(", ") || station.address || "—"}
                />
                <InfoRow
                  icon={<ClockIcon className="h-4 w-4" />}
                  label="Last telemetry"
                  value={dateTime(state.time || device.lastDataAt)}
                />
                <InfoRow
                  icon={<ClockIcon className="h-4 w-4" />}
                  label="Installed"
                  value={dateOnly(installedAt)}
                />
                <EnergyRateRow
                  stationId={station.id}
                  defaultRate={energyRate}
                  currencyCode={station.currencyCode}
                />
              </div>
            </div>

            <EarningsSummary
              stationId={station.id}
              defaultRate={energyRate}
              currencyCode={station.currencyCode}
              monthlyKwh={monthly}
              monthlyGridImport={monthlyGridImport}
              monthlyGridExport={monthlyGridExport}
              monthlyBatteryDischarge={monthlyBatteryDischarge}
              totalKwh={total}
              lifetimeEarnings={lifetimeEarnings}
              co2={co2}
              installedAt={installedAt}
            />
          </div>
        </section>

        <EnergyFlow
          generation={generation}
          batteryPower={batteryPower}
          batterySoc={batterySoc}
          loadPower={loadPower}
          gridPower={gridPower}
          model={device.model}
          state={state}
        />

        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <MetricCard
            tone="gold"
            icon={<SunIcon className="h-5 w-5" />}
            label="PV generation"
            value={num(fieldValue(state, "generationPower") || generation)}
            unit={fieldUnit(state, "generationPower") || "kW"}
            detail={`PV1 ${num(fieldValue(state, "pv1Voltage"), 0)} V · PV2 ${num(
              fieldValue(state, "pv2Voltage"),
              0,
            )} V`}
          />
          <BatteryCard
            soc={batterySoc}
            power={Math.abs(batteryPower)}
            unit={fieldUnit(state, "batteryPower") || "kW"}
            status={fieldDisplay(state, "batteryStatus", "—")}
          />
          <MetricCard
            tone="cyan"
            icon={<HomeIcon className="h-5 w-5" />}
            label="Home load"
            value={num(loadPower)}
            unit={fieldUnit(state, "loadPower") || "kW"}
            detail={`${num(fieldValue(state, "loadPercentage"), 0)}% of rated output`}
          />
          <MetricCard
            tone="violet"
            icon={<GridIcon className="h-5 w-5" />}
            label="Grid power"
            value={num(Math.abs(gridPower))}
            unit={fieldUnit(state, "gridPower") || "kW"}
            detail={
              Number(gridPower) > 0
                ? "Importing from grid"
                : Number(gridPower) < 0
                  ? "Exporting to grid"
                  : "No grid exchange"
            }
          />
          <MetricCard
            tone="cyan"
            icon={<BoltIcon className="h-5 w-5" />}
            label="AC output"
            value={num(fieldValue(state, "acVoltage"), 1)}
            unit={fieldUnit(state, "acVoltage") || "V"}
            detail={`${num(fieldValue(state, "acFrequency"), 0)} Hz · ${num(
              fieldValue(state, "temperature"),
              0,
            )} °C`}
          />
          <MetricCard
            tone="gold"
            icon={<LeafIcon className="h-5 w-5" />}
            label="Energy saved"
            value={num(
              Number(station.summaryProperty?.savingStandardCarbon ?? 0),
              0,
            )}
            unit="kg"
            detail="Standard carbon equivalent"
          />
        </section>

        <section className="grid gap-5 lg:grid-cols-[1.05fr_0.95fr]">
          <GenerationChart
            daily={daily}
            monthly={monthly}
            yearly={yearly}
            total={total}
          />
          <DeviceAndStatus device={device} state={state} />
        </section>

        <AdSlot slotKey="dashboard" />

        <TelemetryTable rows={telemetryRows(state)} time={state.time} />
      </main>
    </div>
  );
}

function SunGraphic() {
  return (
    <svg viewBox="0 0 160 160" className="h-24 w-24 shrink-0 sm:h-32 sm:w-32" aria-hidden="true">
      <defs>
        <radialGradient id="sunGradient" cx="50%" cy="45%" r="55%">
          <stop offset="0%" stopColor="#ffe6a4" />
          <stop offset="55%" stopColor="#ffc247" />
          <stop offset="100%" stopColor="#ff8a2b" />
        </radialGradient>
      </defs>
      <g className="sun-rays" stroke="#ffc247" strokeWidth="3" strokeLinecap="round" opacity="0.65">
        {Array.from({ length: 12 }).map((_, index) => {
          const angle = (index * Math.PI) / 6;
          const x1 = 80 + Math.cos(angle) * 48;
          const y1 = 80 + Math.sin(angle) * 48;
          const x2 = 80 + Math.cos(angle) * 60;
          const y2 = 80 + Math.sin(angle) * 60;
          return <line key={index} x1={x1} y1={y1} x2={x2} y2={y2} />;
        })}
      </g>
      <circle className="sun-core" cx="80" cy="80" r="38" fill="url(#sunGradient)" />
      <circle cx="70" cy="68" r="13" fill="#fff" opacity="0.22" />
      <circle cx="80" cy="80" r="50" fill="none" stroke="#ffc247" strokeWidth="1" opacity="0.22" />
    </svg>
  );
}

function HeroStat({ label, value, unit }: { label: string; value: string; unit: string }) {
  return (
    <div className="panel-soft p-3.5 sm:p-4">
      <p className="text-[11px] text-solar-muted">{label}</p>
      <p className="mt-1 text-lg font-bold text-white tabular-nums sm:text-xl">
        {value} <span className="text-xs font-medium text-solar-muted">{unit}</span>
      </p>
    </div>
  );
}

function LiveSignal({
  label,
  value,
  unit,
}: {
  label: string;
  value: string;
  unit: string;
}) {
  const display = unit ? `${value} ${unit}`.trim() : value;
  return (
    <div className="min-w-0">
      <p className="text-[10px] tracking-wide text-solar-muted uppercase">{label}</p>
      <p
        className="mt-1 truncate text-sm font-semibold text-slate-100 tabular-nums"
        title={display}
      >
        {value}{" "}
        {unit ? <span className="text-[11px] font-medium text-solar-muted">{unit}</span> : null}
      </p>
    </div>
  );
}

function InfoRow({
  icon,
  label,
  value,
}: {
  icon: ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-start gap-3">
      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/[0.04] text-solar-muted">
        {icon}
      </span>
      <div className="min-w-0">
        <p className="text-[11px] text-solar-muted">{label}</p>
        <p className="truncate text-sm font-medium text-slate-100">{value}</p>
      </div>
    </div>
  );
}

function BatteryCard({
  soc,
  power,
  unit,
  status,
}: {
  soc: number;
  power: number;
  unit: string;
  status: string;
}) {
  const clamped = Math.min(100, Math.max(0, soc));
  return (
    <div className="panel relative overflow-hidden border-solar-mint/20 p-5">
      <div className="flex items-start justify-between">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-solar-mint/12 text-solar-mint">
          <BatteryIcon className="h-5 w-5" />
        </div>
        <span className="pill border-solar-mint/20 bg-solar-mint/10 py-1 text-[10px] text-solar-mint">
          {status}
        </span>
      </div>
      <p className="mt-4 text-xl text-solar-muted">Battery level</p>
      <p className="mt-0.5 text-4xl leading-tight font-bold text-white tabular-nums">
        {num(soc, 0)}<span className="ml-1 text-xl font-medium text-solar-mint">%</span>
      </p>
      <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-white/[0.07]">
        <div
          className="bar-fill h-full rounded-full bg-gradient-to-r from-solar-mint to-solar-cyan"
          style={{ width: `${clamped}%` }}
        />
      </div>
      <p className="mt-2.5 text-[11px] text-solar-muted">
        Power <span className="font-semibold text-slate-100 tabular-nums">{num(power)} {unit}</span>
      </p>
    </div>
  );
}

function MetricCard({
  tone,
  icon,
  label,
  value,
  unit,
  detail,
}: {
  tone: Tone;
  icon: ReactNode;
  label: string;
  value: string;
  unit: string;
  detail: string;
}) {
  const style = toneStyles[tone];
  return (
    <div className={`panel relative overflow-hidden p-5 ${style.ring}`}>
      <div className="flex items-start justify-between">
        <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${style.icon}`}>
          {icon}
        </div>
        <span className={`h-1.5 w-1.5 rounded-full ${style.text} bg-current`} />
      </div>
      <p className="mt-4 text-xs text-solar-muted">{label}</p>
      <p className="mt-1 text-2xl font-bold text-white tabular-nums">
        {value} <span className="text-sm font-medium text-solar-muted">{unit}</span>
      </p>
      <p className="mt-1.5 truncate text-[11px] text-solar-muted/80" title={detail}>
        {detail}
      </p>
    </div>
  );
}

function GenerationChart({
  daily,
  monthly,
  yearly,
  total,
}: {
  daily: number;
  monthly: number;
  yearly: number;
  total: number;
}) {
  const bars = [
    { label: "Today", value: daily, tone: "gold" as Tone },
    { label: "This month", value: monthly, tone: "cyan" as Tone },
    { label: "This year", value: yearly, tone: "mint" as Tone },
    { label: "Lifetime", value: total, tone: "violet" as Tone },
  ];
  const max = Math.max(...bars.map((bar) => bar.value), 1);

  return (
    <section className="panel p-6 sm:p-7">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-white">
            Generation summary
          </h2>
          <p className="text-xs text-solar-muted">Energy produced by period</p>
        </div>
        <ChartIcon className="h-5 w-5 text-solar-gold" />
      </div>
      <div className="space-y-5">
        {bars.map((bar) => (
          <div key={bar.label}>
            <div className="mb-2 flex items-baseline justify-between gap-3">
              <span className="text-sm text-slate-200">{bar.label}</span>
              <span className="text-sm font-semibold text-white tabular-nums">
                {num(bar.value, bar.value < 100 ? 1 : 0)}{" "}
                <span className="text-[11px] font-normal text-solar-muted">kWh</span>
              </span>
            </div>
            <div className="h-2.5 overflow-hidden rounded-full bg-white/[0.06]">
              <div
                className={`bar-fill h-full rounded-full bg-gradient-to-r ${toneStyles[bar.tone].bar}`}
                style={{ width: `${Math.max((bar.value / max) * 100, bar.value > 0 ? 3 : 0)}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function DeviceAndStatus({
  device,
  state,
}: {
  device: DashboardData["device"];
  state: DashboardData["state"];
}) {
  const statuses: Array<{ label: string; value: string; key: string }> = [
    { label: "Working mode", value: fieldDisplay(state, "workingState", "—"), key: "working" },
    { label: "Battery", value: fieldDisplay(state, "batteryStatus", "—"), key: "battery" },
    { label: "Load", value: fieldDisplay(state, "loadStatus", "—"), key: "load" },
    { label: "Mains", value: fieldDisplay(state, "mainsStatus", "—"), key: "mains" },
    { label: "PV input", value: fieldDisplay(state, "pvStatus", "—"), key: "pv" },
    { label: "Charging", value: fieldDisplay(state, "chargeStep", "—"), key: "charge" },
  ];

  return (
    <section className="panel p-6 sm:p-7">
      <div className="mb-5 flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-white">
            Device &amp; system status
          </h2>
          <p className="text-xs text-solar-muted">Inverter health at a glance</p>
        </div>
        <span className="pill border-white/10 text-solar-muted">
          {device.stateDict || (device.isOnline ? "Normal" : "Offline")}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        {statuses.map((item) => (
          <div
            key={item.key}
            className="rounded-xl border border-white/[0.07] bg-white/[0.025] px-3.5 py-3"
          >
            <p className="text-[10px] tracking-wide text-solar-muted uppercase">
              {item.label}
            </p>
            <p className="mt-1 line-clamp-2 text-xs leading-snug font-semibold text-slate-100" title={item.value}>
              {item.value}
            </p>
          </div>
        ))}
      </div>

      <div className="mt-5 space-y-2 border-t border-white/[0.07] pt-5 text-xs">
        <DetailLine label="Device" value={device.name} />
        <DetailLine label="Serial" value={device.serialNumber || "—"} />
        <DetailLine
          label="Rated power"
          value={`${num(device.ratedPower ?? 0, 1)} kW`}
        />
        <DetailLine label="Firmware" value={device.softwareVersion || "—"} />
        <DetailLine label="Updated" value={dateTime(state.time || device.lastDataAt)} />
      </div>
    </section>
  );
}

function DetailLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="text-solar-muted">{label}</span>
      <span className="truncate font-medium text-slate-200">{value}</span>
    </div>
  );
}

function TelemetryTable({
  rows,
  time,
}: {
  rows: TelemetryField[];
  time?: string;
}) {
  return (
    <details className="panel group p-0">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 p-6 sm:p-7">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-white">
            Raw telemetry
          </h2>
          <p className="text-xs text-solar-muted">
            {rows.length} live data points · captured {timeOnly(time)}
          </p>
        </div>
        <ChevronDownIcon className="h-5 w-5 text-solar-muted transition-transform group-open:rotate-180" />
      </summary>
      <div className="max-h-[32rem] overflow-auto border-t border-white/[0.07]">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="sticky top-0 bg-[#0d1b2b] text-[11px] tracking-wider text-solar-muted uppercase">
            <tr>
              <th className="px-6 py-3 font-semibold">Signal</th>
              <th className="px-6 py-3 font-semibold">Key</th>
              <th className="px-6 py-3 text-right font-semibold">Value</th>
              <th className="px-6 py-3 font-semibold">Unit</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.05]">
            {rows.map((row) => (
              <tr key={row.key} className="hover:bg-white/[0.025]">
                <td className="px-6 py-2.5 text-slate-200">
                  {row.nameDisplay || row.name}
                </td>
                <td className="px-6 py-2.5 font-mono text-[11px] text-solar-muted">
                  {row.key}
                </td>
                <td className="px-6 py-2.5 text-right font-medium text-white tabular-nums">
                  {row.valueDisplay}
                </td>
                <td className="px-6 py-2.5 text-xs text-solar-muted">
                  {row.unit || "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
