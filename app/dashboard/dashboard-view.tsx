import type { ReactNode } from "react";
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
import { dateTime, money, num, timeOnly } from "@/lib/format";
import type { DashboardData, TelemetryField } from "@/lib/solar-types";
import { AutoRefresh } from "./auto-refresh";
import { logoutAction } from "./actions";
import { LogoutButton } from "./logout-button";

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
}: {
  data: DashboardData;
  account: string;
}) {
  const { station, device, state, fetchedAt } = data;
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
    Number(station.summaryProperty?.monthlyProducedQuantity ?? 0);
  const yearly =
    fieldValue(state, "yearlyGeneration") ||
    Number(station.summaryProperty?.yearlyProducedQuantity ?? 0);
  const total =
    fieldValue(state, "totalGeneration") ||
    Number(station.summaryProperty?.totalProducedQuantity ?? 0);
  const earnings =
    Number(station.totalEarnings ?? station.summaryProperty?.totalIncome ?? 0);
  const co2 = Number(
    station.summaryProperty?.co2EmissionReduction ??
      station.summaryProperty?.savingStandardCarbon ??
      0,
  );

  const isOnline = device.isOnline ?? device.state === 0;
  const workingState = fieldDisplay(state, "workingState", "Unknown");

  return (
    <div className="grid-backdrop min-h-screen">
      <header className="sticky top-0 z-20 border-b border-white/[0.06] bg-[#060f1a]/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-3.5 sm:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-solar-gold to-solar-amber text-solar-ink shadow-lg">
              <SunIcon className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm leading-tight font-bold tracking-[0.16em] text-white">
                HELIO
              </p>
              <p className="truncate text-[11px] text-solar-muted">
                {station.name || "Solar plant"}
              </p>
            </div>
            <span
              className={`ml-2 hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold sm:inline-flex ${
                isOnline
                  ? "border-solar-mint/25 bg-solar-mint/10 text-solar-mint"
                  : "border-red-400/25 bg-red-400/10 text-red-300"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  isOnline ? "live-dot bg-solar-mint" : "bg-red-400"
                }`}
              />
              {isOnline ? "Online" : "Offline"}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <AutoRefresh lastUpdated={timeOnly(fetchedAt)} />
            <div className="hidden items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-xs text-solar-muted md:flex">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-solar-gold/15 text-[10px] font-bold text-solar-gold">
                {account.slice(0, 1).toUpperCase()}
              </span>
              {account}
            </div>
            <form action={logoutAction}>
              <LogoutButton />
            </form>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl space-y-5 px-5 py-6 sm:px-8 sm:py-8">
        <section className="grid gap-5 lg:grid-cols-[1.12fr_0.88fr]">
          <div className="panel glow-gold relative overflow-hidden p-6 sm:p-8">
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
                  icon={<ChartIcon className="h-4 w-4" />}
                  label="Energy rate"
                  value={`${money(station.energyIncomePrice, station.currencyCode)} / kWh`}
                />
              </div>
            </div>

            <div className="mt-7 grid grid-cols-2 gap-3 border-t border-white/[0.07] pt-5">
              <div className="panel-soft p-4">
                <p className="text-[11px] text-solar-muted">Lifetime earnings</p>
                <p className="mt-1.5 text-xl font-bold text-solar-mint tabular-nums">
                  {money(earnings, station.currencyCode)}
                </p>
              </div>
              <div className="panel-soft p-4">
                <p className="text-[11px] text-solar-muted">CO₂ offset</p>
                <p className="mt-1.5 text-xl font-bold text-solar-cyan tabular-nums">
                  {num(co2, 0)} <span className="text-xs font-medium">kg</span>
                </p>
              </div>
            </div>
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
            detail={Number(gridPower) > 0 ? "Exporting to grid" : "No grid exchange"}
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

function EnergyFlow({
  generation,
  batteryPower,
  batterySoc,
  loadPower,
  gridPower,
  model,
  state,
}: {
  generation: number;
  batteryPower: number;
  batterySoc: number;
  loadPower: number;
  gridPower: number;
  model?: string;
  state: DashboardData["state"];
}) {
  const hasPv = Math.abs(generation) > 0.01;
  const hasBattery = Math.abs(batteryPower) > 0.01;
  const hasLoad = Math.abs(loadPower) > 0.01;
  const hasGrid = Math.abs(gridPower) > 0.01;
  const batteryDirection = !hasBattery
    ? "Idle"
    : batteryPower > 0
      ? "Discharging"
      : "Charging";
  const gridDirection = !hasGrid
    ? "Idle"
    : gridPower > 0
      ? "Exporting"
      : "Importing";

  const pvNode = (
    <FlowNode
      tone="gold"
      icon={<SunIcon className="h-5 w-5" />}
      label="Solar array"
      value={`${num(generation)} kW`}
      detail={fieldDisplay(state, "pvStatus", "PV status unavailable")}
    />
  );
  const batteryNode = (
    <FlowNode
      tone="mint"
      icon={<BatteryIcon className="h-5 w-5" />}
      label="Battery bank"
      value={`${num(batterySoc, 0)}%`}
      detail={`${num(Math.abs(batteryPower))} kW · ${batteryDirection}`}
    />
  );
  const inverterNode = <InverterNode model={model} state={state} />;
  const loadNode = (
    <FlowNode
      tone="cyan"
      icon={<HomeIcon className="h-5 w-5" />}
      label="Home load"
      value={`${num(loadPower)} kW`}
      detail={fieldDisplay(state, "loadStatus", "Load status unavailable")}
    />
  );
  const gridNode = (
    <FlowNode
      tone="violet"
      icon={<GridIcon className="h-5 w-5" />}
      label="Utility grid"
      value={`${num(Math.abs(gridPower))} kW`}
      detail={gridDirection}
    />
  );

  return (
    <section className="panel p-6 sm:p-7">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-white">Energy flow</h2>
          <p className="text-xs text-solar-muted">
            Each path animates only while power is moving
          </p>
        </div>
        <span className="pill border-solar-mint/20 bg-solar-mint/[0.07] text-solar-mint">
          <span className="live-dot h-1.5 w-1.5 rounded-full bg-solar-mint" />
          Real-time
        </span>
      </div>

      <div className="mx-auto hidden max-w-4xl lg:grid lg:h-[500px] lg:grid-cols-[176px_80px_224px_80px_176px] lg:grid-rows-[110px_60px_160px_60px_110px] lg:items-center lg:justify-items-center">
        <div className="col-start-3 row-start-1 w-44">{pvNode}</div>
        <FlowConnector
          active={hasPv}
          tone="gold"
          orientation="vertical"
          label={`${num(generation)} kW`}
          className="col-start-3 row-start-2 h-full w-7 justify-self-center"
        />

        <div className="col-start-1 row-start-3 w-44">{batteryNode}</div>
        <FlowConnector
          active={hasBattery}
          tone="mint"
          orientation="horizontal"
          reverse={batteryPower < 0}
          label={`${num(Math.abs(batteryPower))} kW`}
          className="col-start-2 row-start-3 h-7 w-full self-center"
        />

        <div className="col-start-3 row-start-3 w-56">{inverterNode}</div>

        <FlowConnector
          active={hasLoad}
          tone="cyan"
          orientation="horizontal"
          label={`${num(loadPower)} kW`}
          className="col-start-4 row-start-3 h-7 w-full self-center"
        />
        <div className="col-start-5 row-start-3 w-44">{loadNode}</div>

        <FlowConnector
          active={hasGrid}
          tone="violet"
          orientation="vertical"
          reverse={gridPower < 0}
          label={`${num(Math.abs(gridPower))} kW`}
          className="col-start-3 row-start-4 h-full w-7 justify-self-center"
        />
        <div className="col-start-3 row-start-5 w-44">{gridNode}</div>
      </div>

      <div className="grid grid-cols-2 items-center gap-x-4 gap-y-2 lg:hidden">
        <div className="col-start-1 row-start-1">{pvNode}</div>
        <div className="col-start-2 row-start-1">{batteryNode}</div>
        <FlowConnector
          active={hasPv}
          tone="gold"
          orientation="vertical"
          className="col-start-1 row-start-2 h-9 w-6 justify-self-center"
        />
        <FlowConnector
          active={hasBattery}
          tone="mint"
          orientation="vertical"
          reverse={batteryPower < 0}
          className="col-start-2 row-start-2 h-9 w-6 justify-self-center"
        />
        <div className="col-span-2 row-start-3 flex justify-center">{inverterNode}</div>
        <FlowConnector
          active={hasLoad}
          tone="cyan"
          orientation="vertical"
          className="col-start-1 row-start-4 h-9 w-6 justify-self-center"
        />
        <FlowConnector
          active={hasGrid}
          tone="violet"
          orientation="vertical"
          reverse={gridPower < 0}
          className="col-start-2 row-start-4 h-9 w-6 justify-self-center"
        />
        <div className="col-start-1 row-start-5">{loadNode}</div>
        <div className="col-start-2 row-start-5">{gridNode}</div>
      </div>
    </section>
  );
}

function InverterNode({
  model,
  state,
}: {
  model?: string;
  state: DashboardData["state"];
}) {
  return (
    <div className="panel-soft glow-gold relative flex h-full w-full flex-col items-center justify-center border-solar-gold/25 px-5 py-4 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-solar-gold/15 text-solar-gold">
        <BoltIcon className="h-6 w-6" />
      </div>
      <p className="mt-3 text-sm font-bold text-white">Hybrid inverter</p>
      <p className="mt-1 text-[11px] text-solar-muted">
        {fieldDisplay(state, "machineType", model || "Inverter")}
      </p>
      <p className="mt-2 text-xs font-semibold text-solar-gold">
        {fieldDisplay(state, "workingState", "—")}
      </p>
    </div>
  );
}

function FlowConnector({
  active,
  tone,
  orientation,
  reverse = false,
  label,
  className = "",
}: {
  active: boolean;
  tone: Tone;
  orientation: "horizontal" | "vertical";
  reverse?: boolean;
  label?: string;
  className?: string;
}) {
  const style = toneStyles[tone];
  const lineClass = !active
    ? "bg-white/10"
    : orientation === "vertical"
      ? `bg-gradient-to-b ${style.bar}`
      : `bg-gradient-to-r ${style.bar}`;
  const animationName = orientation === "vertical"
    ? reverse ? "flow-y-reverse" : "flow-y-forward"
    : reverse ? "flow-x-reverse" : "flow-x-forward";

  return (
    <div className={`relative flex items-center justify-center ${className}`} aria-hidden="true">
      <div
        className={`${orientation === "vertical" ? "h-full w-px" : "h-px w-full"} ${lineClass}`}
      />
      {active ? (
        <span
          className={`flow-dot ${orientation === "vertical" ? "flow-dot-vertical" : "flow-dot-horizontal"} ${style.text} bg-current`}
          style={{ animationName }}
        />
      ) : null}
      {label ? (
        <span
          className={`absolute text-[10px] font-semibold tabular-nums ${
            orientation === "vertical"
              ? "top-1/2 left-full ml-2 -translate-y-1/2"
              : "-top-5 left-1/2 -translate-x-1/2"
          } ${active ? style.text : "text-solar-muted"}`}
        >
          {label}
        </span>
      ) : null}
    </div>
  );
}

function FlowNode({
  tone,
  icon,
  label,
  value,
  detail,
}: {
  tone: Tone;
  icon: ReactNode;
  label: string;
  value: string;
  detail: string;
}) {
  const style = toneStyles[tone];
  return (
    <div className={`panel-soft h-full p-3.5 ${style.ring}`}>
      <div className={`flex h-8 w-8 items-center justify-center rounded-xl ${style.icon}`}>
        {icon}
      </div>
      <p className="mt-2 text-[11px] text-solar-muted">{label}</p>
      <p className="mt-0.5 text-lg font-bold text-white tabular-nums">{value}</p>
      <p className="mt-0.5 line-clamp-1 text-[10px] text-solar-muted/80" title={detail}>
        {detail}
      </p>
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
      <p className="mt-4 text-xs text-solar-muted">Battery level</p>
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
