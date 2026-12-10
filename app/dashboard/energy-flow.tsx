"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore, useTransition, type ReactNode } from "react";
import {
  BatteryLevelIcon,
  CloseIcon,
  ExpandIcon,
  GridTowerIcon,
  InverterUnitIcon,
  LoadHomeBulbIcon,
  PvPanelIcon,
  RefreshIcon,
} from "@/components/icons";
import { fieldDisplay } from "@/lib/dashboard";
import { num } from "@/lib/format";
import type { DashboardData } from "@/lib/solar-types";
import { refreshDashboardData } from "./actions";

type Point = { x: number; y: number };

type DiagramLayout = {
  width: number;
  height: number;
  nodeSize: number;
  inverterSize: number;
  gap: number;
  portOffset: number;
  radius: number;
  pv: Point;
  grid: Point;
  inverter: Point;
  battery: Point;
  load: Point;
};

const DESKTOP_LAYOUT: DiagramLayout = {
  width: 920,
  height: 580,
  nodeSize: 108,
  inverterSize: 124,
  gap: 12,
  portOffset: 26,
  radius: 22,
  pv: { x: 160, y: 74 },
  grid: { x: 760, y: 74 },
  inverter: { x: 460, y: 274 },
  battery: { x: 160, y: 448 },
  load: { x: 760, y: 448 },
};

const MOBILE_LAYOUT: DiagramLayout = {
  width: 360,
  height: 432,
  nodeSize: 68,
  inverterSize: 78,
  gap: 7,
  portOffset: 16,
  radius: 10,
  pv: { x: 60, y: 54 },
  grid: { x: 300, y: 54 },
  inverter: { x: 180, y: 204 },
  battery: { x: 60, y: 334 },
  load: { x: 300, y: 334 },
};

type ConnectorSpec = {
  id: string;
  path: string;
  active: boolean;
  dur: string;
};

function buildElbowPath(from: Point, to: Point, radius: number): string {
  const midX = (from.x + to.x) / 2;
  const sx = Math.sign(to.x - from.x) || 1;
  const sy = Math.sign(to.y - from.y) || 1;
  return [
    `M ${from.x} ${from.y}`,
    `H ${midX - sx * radius}`,
    `Q ${midX} ${from.y} ${midX} ${from.y + sy * radius}`,
    `V ${to.y - sy * radius}`,
    `Q ${midX} ${to.y} ${midX + sx * radius} ${to.y}`,
    `H ${to.x}`,
  ].join(" ");
}

function buildConnectors(
  layout: DiagramLayout,
  flags: {
    hasPv: boolean;
    hasGrid: boolean;
    gridImporting: boolean;
    hasBattery: boolean;
    batteryDischarging: boolean;
    hasLoad: boolean;
  },
): ConnectorSpec[] {
  const halfNode = layout.nodeSize / 2 + layout.gap;
  const halfInv = layout.inverterSize / 2 + layout.gap;

  const pvStart: Point = { x: layout.pv.x + halfNode, y: layout.pv.y };
  const pvEnd: Point = {
    x: layout.inverter.x - halfInv,
    y: layout.inverter.y - layout.portOffset,
  };

  const gridSide: Point = { x: layout.grid.x - halfNode, y: layout.grid.y };
  const invTopRight: Point = {
    x: layout.inverter.x + halfInv,
    y: layout.inverter.y - layout.portOffset,
  };

  const invBottomLeft: Point = {
    x: layout.inverter.x - halfInv,
    y: layout.inverter.y + layout.portOffset,
  };
  const batterySide: Point = { x: layout.battery.x + halfNode, y: layout.battery.y };

  const invBottomRight: Point = {
    x: layout.inverter.x + halfInv,
    y: layout.inverter.y + layout.portOffset,
  };
  const loadEnd: Point = { x: layout.load.x - halfNode, y: layout.load.y };

  return [
    {
      id: "pv",
      path: buildElbowPath(pvStart, pvEnd, layout.radius),
      active: flags.hasPv,
      dur: "2.3s",
    },
    {
      id: "grid",
      path: flags.gridImporting
        ? buildElbowPath(gridSide, invTopRight, layout.radius)
        : buildElbowPath(invTopRight, gridSide, layout.radius),
      active: flags.hasGrid,
      dur: "2.3s",
    },
    {
      id: "battery",
      path: flags.batteryDischarging
        ? buildElbowPath(batterySide, invBottomLeft, layout.radius)
        : buildElbowPath(invBottomLeft, batterySide, layout.radius),
      active: flags.hasBattery,
      dur: "2.1s",
    },
    {
      id: "load",
      path: buildElbowPath(invBottomRight, loadEnd, layout.radius),
      active: flags.hasLoad,
      dur: "2.1s",
    },
  ];
}

function subscribeCompactFlow(callback: () => void) {
  const media = window.matchMedia("(max-width: 639px)");
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}

function getCompactFlow() {
  return window.matchMedia("(max-width: 639px)").matches;
}

function getCompactFlowServer() {
  return false;
}

function subscribePageVisibility(callback: () => void) {
  document.addEventListener("visibilitychange", callback);
  return () => document.removeEventListener("visibilitychange", callback);
}

function getPageVisible() {
  return document.visibilityState !== "hidden";
}

function getPageVisibleServer() {
  return true;
}

export function EnergyFlow({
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
  const [fullscreen, setFullscreen] = useState(false);
  const [refreshing, startTransition] = useTransition();
  const router = useRouter();
  const compact = useSyncExternalStore(subscribeCompactFlow, getCompactFlow, getCompactFlowServer);
  const pageVisible = useSyncExternalStore(subscribePageVisibility, getPageVisible, getPageVisibleServer);

  useEffect(() => {
    if (!fullscreen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setFullscreen(false);
    }

    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [fullscreen]);

  function refreshFlow() {
    startTransition(async () => {
      await refreshDashboardData();
      router.refresh();
    });
  }

  const hasPv = Math.abs(generation) > 0.01;
  const hasBattery = Math.abs(batteryPower) > 0.01;
  const hasLoad = Math.abs(loadPower) > 0.01;
  const hasGrid = Math.abs(gridPower) > 0.01;

  const batteryDischarging = batteryPower > 0;
  // Siseli's GridPower field is positive when drawing from the grid and
  // negative when feeding surplus power back to it.
  const gridImporting = gridPower > 0;

  const pvStatus = fieldDisplay(state, "pvStatus", "PV status unavailable");
  const loadStatus = fieldDisplay(state, "loadStatus", "Load status unavailable");
  const machineType = fieldDisplay(state, "machineType", model || "Hybrid inverter");
  const workingState = fieldDisplay(state, "workingState", "—");

  const batteryLabel = !hasBattery
    ? "Battery"
    : batteryDischarging
      ? "Battery · Discharging"
      : "Battery · Charging";

  const gridLabel = !hasGrid
    ? "Grid"
    : gridImporting
      ? "Grid · Importing"
      : "Grid · Exporting";

  const sharedProps = {
    generation,
    batteryPower,
    batterySoc,
    loadPower,
    gridPower,
    hasPv,
    hasGrid,
    gridImporting,
    hasBattery,
    batteryDischarging,
    hasLoad,
    pvStatus,
    loadStatus,
    batteryLabel,
    gridLabel,
    machineType,
    workingState,
  };

  const layout = compact ? MOBILE_LAYOUT : DESKTOP_LAYOUT;
  const animate = pageVisible || fullscreen;

  return (
    <section
      className={fullscreen ? "energy-flow-fullscreen" : "panel relative overflow-hidden p-6 sm:p-8"}
      role={fullscreen ? "dialog" : undefined}
      aria-modal={fullscreen ? true : undefined}
      aria-label={fullscreen ? "Energy flow fullscreen view" : undefined}
    >
      {fullscreen ? (
        <div className="fixed top-4 right-4 z-10 flex items-center gap-2">
          <button
            type="button"
            onClick={refreshFlow}
            disabled={refreshing}
            className="pill h-12 border-white/20 bg-[#0d1b2b]/95 px-5 text-sm text-white shadow-lg transition-colors hover:border-solar-gold/50 hover:text-solar-gold disabled:opacity-60"
            aria-label="Refresh energy flow data"
          >
            <RefreshIcon
              className={refreshing ? "h-5 w-5 animate-spin" : "h-5 w-5"}
            />
            <span>{refreshing ? "Refreshing…" : "Refresh"}</span>
          </button>
          <button
            type="button"
            onClick={() => setFullscreen(false)}
            className="pill h-12 border-white/20 bg-[#0d1b2b]/95 px-5 text-sm text-white shadow-lg transition-colors hover:border-solar-cyan/50 hover:text-solar-cyan"
            aria-label="Exit fullscreen"
          >
            <CloseIcon className="h-5 w-5" />
            <span>Exit fullscreen</span>
          </button>
        </div>
      ) : (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold tracking-tight text-white">Energy flow</h2>
            <p className="text-xs text-solar-muted">
              Each path animates only while power is moving
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="pill border-solar-mint/20 bg-solar-mint/[0.07] text-solar-mint">
              <span className="live-dot h-1.5 w-1.5 rounded-full bg-solar-mint" />
              Real-time
            </span>
            <button
              type="button"
              onClick={() => setFullscreen(true)}
              className="pill h-10 px-4 text-sm transition-colors hover:border-solar-cyan/40 hover:text-solar-cyan"
              aria-label="View fullscreen"
            >
              <ExpandIcon className="h-4 w-4" />
              <span>Fullscreen</span>
            </button>
          </div>
        </div>
      )}

      <div className={fullscreen ? "flex h-full w-full flex-1 items-center justify-center" : "flex flex-1 w-full items-center justify-center"}>
        <FlowDiagram
          layout={layout}
          idPrefix={compact ? "flow-mobile" : "flow-desktop"}
          compact={compact}
          fullscreen={fullscreen}
          animate={animate}
          {...sharedProps}
        />
      </div>
    </section>
  );
}

function FlowDiagram({
  layout,
  idPrefix,
  compact,
  fullscreen,
  animate,
  generation,
  batteryPower,
  batterySoc,
  loadPower,
  gridPower,
  hasPv,
  hasGrid,
  gridImporting,
  hasBattery,
  batteryDischarging,
  hasLoad,
  pvStatus,
  loadStatus,
  batteryLabel,
  gridLabel,
  machineType,
  workingState,
}: {
  layout: DiagramLayout;
  idPrefix: string;
  compact: boolean;
  fullscreen: boolean;
  animate: boolean;
  generation: number;
  batteryPower: number;
  batterySoc: number;
  loadPower: number;
  gridPower: number;
  hasPv: boolean;
  hasGrid: boolean;
  gridImporting: boolean;
  hasBattery: boolean;
  batteryDischarging: boolean;
  hasLoad: boolean;
  pvStatus: string;
  loadStatus: string;
  batteryLabel: string;
  gridLabel: string;
  machineType: string;
  workingState: string;
}) {
  const connectors = buildConnectors(layout, {
    hasPv,
    hasGrid,
    gridImporting,
    hasBattery,
    batteryDischarging,
    hasLoad,
  });

  const pctX = (x: number) => `${(x / layout.width) * 100}%`;
  const pctY = (y: number) => `${(y / layout.height) * 100}%`;
  const halfNodePctY = ((layout.nodeSize / 2) / layout.height) * 100;
  const halfInvPctY = ((layout.inverterSize / 2) / layout.height) * 100;

  const tileStyle = {
    width: pctX(layout.nodeSize),
    height: pctY(layout.nodeSize),
  };
  const invStyle = {
    width: pctX(layout.inverterSize),
    height: pctY(layout.inverterSize),
  };

  const tileBoxClass = compact ? "rounded-2xl" : "rounded-[1.35rem]";
  const invBoxClass = compact ? "rounded-2xl" : "rounded-[1.6rem]";
  const iconClass = "h-[54%] w-[54%]";
  const invIconClass = "h-[54%] w-[54%]";
  const valueClass = fullscreen
    ? compact
      ? "text-2xl"
      : "text-4xl md:text-5xl xl:text-6xl"
    : compact
      ? "text-lg"
      : "text-2xl md:text-3xl";
  const unitClass = fullscreen
    ? compact
      ? "text-sm"
      : "text-xl md:text-2xl"
    : compact
      ? "text-xs"
      : "text-sm md:text-base";
  const labelClass = fullscreen
    ? compact
      ? "text-sm"
      : "text-lg"
    : compact
      ? "text-xs"
      : "text-sm";

  return (
    <div
      className="relative mx-auto w-full select-none"
      style={{
        maxWidth: fullscreen
          ? `min(100vw, calc((100dvh - 3rem) * ${layout.width} / ${layout.height}))`
          : compact
            ? "440px"
            : `${layout.width}px`,
        width: "100%",
        aspectRatio: `${layout.width} / ${layout.height}`,
      }}
    >
      <HouseWatermark />

      <svg
        viewBox={`0 0 ${layout.width} ${layout.height}`}
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-hidden="true"
      >
        <defs>
          <marker
            id={`${idPrefix}-arrow-active`}
            viewBox="0 0 10 10"
            refX="7"
            refY="5"
            markerWidth={compact ? "6.5" : "7.5"}
            markerHeight={compact ? "6.5" : "7.5"}
            orient="auto"
          >
            <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="#7dd3fc" />
          </marker>
          <marker
            id={`${idPrefix}-arrow-idle`}
            viewBox="0 0 10 10"
            refX="7"
            refY="5"
            markerWidth={compact ? "6" : "7"}
            markerHeight={compact ? "6" : "7"}
            orient="auto"
          >
            <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="rgba(140, 163, 183, 0.38)" />
          </marker>
          <filter id={`${idPrefix}-dot-glow`} x="-80%" y="-80%" width="260%" height="260%">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {connectors.map((connector) => (
          <g key={connector.id}>
            <path
              d={connector.path}
              fill="none"
              stroke={
                connector.active
                  ? "rgba(148, 163, 184, 0.62)"
                  : "rgba(140, 163, 183, 0.2)"
              }
              strokeWidth={compact ? 1.75 : 2.25}
              strokeLinecap="round"
              strokeLinejoin="round"
              markerEnd={
                connector.active
                  ? `url(#${idPrefix}-arrow-active)`
                  : `url(#${idPrefix}-arrow-idle)`
              }
            />
            {connector.active && animate ? (
              <g
                className="flow-dot-svg"
                filter={`url(#${idPrefix}-dot-glow)`}
              >
                <circle r={compact ? 6 : 9} fill="rgba(56, 189, 248, 0.3)" />
                <circle r={compact ? 3.8 : 5.4} fill="#38bdf8" />
                <animateMotion
                  dur={connector.dur}
                  repeatCount="indefinite"
                  path={connector.path}
                />
              </g>
            ) : null}
          </g>
        ))}
      </svg>

      <DiagramTile
        x={pctX(layout.pv.x)}
        y={pctY(layout.pv.y)}
        halfPctY={halfNodePctY}
        tileStyle={tileStyle}
        tileClass={tileBoxClass}
        active={hasPv}
        title={pvStatus}
        icon={<PvPanelIcon className={`${iconClass} text-slate-100`} />}
        footer={
          <NodeCaption
            value={num(generation)}
            label="PV"
            sublabel={compact ? undefined : pvStatus}
            valueClass={valueClass}
            unitClass={unitClass}
            labelClass={labelClass}
            fullscreen={fullscreen}
          />
        }
      />

      <DiagramTile
        x={pctX(layout.grid.x)}
        y={pctY(layout.grid.y)}
        halfPctY={halfNodePctY}
        tileStyle={tileStyle}
        tileClass={tileBoxClass}
        active={hasGrid}
        title={gridLabel}
        icon={<GridTowerIcon className={`${iconClass} text-slate-100`} />}
        footer={
          <NodeCaption
            value={num(Math.abs(gridPower))}
            label={gridLabel}
            valueClass={valueClass}
            unitClass={unitClass}
            labelClass={labelClass}
            fullscreen={fullscreen}
          />
        }
      />

      <div
        className={`absolute flex -translate-x-1/2 -translate-y-1/2 items-center justify-center border-2 border-sky-400/90 bg-[#0d1f33]/95 ring-4 ring-sky-400/18 shadow-[0_0_40px_-6px_rgba(56,189,248,0.55)] ${invBoxClass}`}
        style={{
          left: pctX(layout.inverter.x),
          top: pctY(layout.inverter.y),
          ...invStyle,
        }}
      >
        <InverterUnitIcon className={`${invIconClass} text-slate-100`} />
      </div>
      <div
        className="absolute -translate-x-1/2 text-center whitespace-nowrap"
        style={{
          left: pctX(layout.inverter.x),
          top: `${(layout.inverter.y / layout.height) * 100 + halfInvPctY + 2.2}%`,
        }}
      >
        <p className={`font-semibold text-slate-100 ${fullscreen ? (compact ? "text-base" : "text-xl") : compact ? "text-xs" : "text-base"}`}>
          Inverter
        </p>
        <p className={`mt-0.5 text-solar-muted ${fullscreen ? (compact ? "text-xs" : "text-sm") : compact ? "text-[10px]" : "text-xs"}`}>
          {machineType} · {workingState}
        </p>
      </div>

      <DiagramTile
        x={pctX(layout.battery.x)}
        y={pctY(layout.battery.y)}
        halfPctY={halfNodePctY}
        tileStyle={tileStyle}
        tileClass={tileBoxClass}
        active={hasBattery}
        title={batteryLabel}
        header={
          <span
            className={`font-bold tabular-nums text-sky-400 ${fullscreen ? (compact ? "text-lg" : "text-4xl md:text-5xl") : compact ? "text-sm" : "text-xl md:text-5xl"
              }`}
          >
            {num(batterySoc, 0)}%
          </span>
        }
        icon={
          <BatteryLevelIcon
            soc={batterySoc}
            fillColor="#38bdf8"
            className={`${iconClass} text-slate-100`}
          />
        }
        footer={
          <NodeCaption
            value={num(Math.abs(batteryPower))}
            label={batteryLabel}
            valueClass={valueClass}
            unitClass={unitClass}
            labelClass={labelClass}
            fullscreen={fullscreen}
          />
        }
      />

      <DiagramTile
        x={pctX(layout.load.x)}
        y={pctY(layout.load.y)}
        halfPctY={halfNodePctY}
        tileStyle={tileStyle}
        tileClass={tileBoxClass}
        active={hasLoad}
        title={loadStatus}
        icon={<LoadHomeBulbIcon className={`${iconClass} text-slate-100`} />}
        footer={
          <NodeCaption
            value={num(loadPower)}
            label="Load"
            sublabel={compact ? undefined : loadStatus}
            valueClass={valueClass}
            unitClass={unitClass}
            labelClass={labelClass}
            fullscreen={fullscreen}
          />
        }
      />
    </div>
  );
}

function DiagramTile({
  x,
  y,
  halfPctY,
  tileStyle,
  tileClass,
  active,
  title,
  header,
  icon,
  footer,
}: {
  x: string;
  y: string;
  halfPctY: number;
  tileStyle: { width: string; height: string };
  tileClass: string;
  active: boolean;
  title?: string;
  header?: ReactNode;
  icon: ReactNode;
  footer: ReactNode;
}) {
  const numericY = Number.parseFloat(y);
  return (
    <>
      {header ? (
        <div
          className="absolute -translate-x-1/2 -translate-y-full text-center whitespace-nowrap"
          style={{ left: x, top: `${numericY - halfPctY - 1.5}%` }}
        >
          {header}
        </div>
      ) : null}

      <div
        className={`absolute flex -translate-x-1/2 -translate-y-1/2 items-center justify-center border bg-[#0d1f33]/95 transition-colors ${tileClass} ${active
          ? "border-sky-400/35 shadow-[0_14px_30px_-10px_rgba(0,0,0,0.85),0_0_22px_-8px_rgba(56,189,248,0.28)]"
          : "border-white/[0.1] shadow-[0_12px_28px_-12px_rgba(0,0,0,0.85)]"
          }`}
        style={{ left: x, top: y, ...tileStyle }}
        title={title}
      >
        {icon}
      </div>

      <div
        className="absolute -translate-x-1/2 text-center whitespace-nowrap"
        style={{ left: x, top: `${numericY + halfPctY + 2}%` }}
      >
        {footer}
      </div>
    </>
  );
}

function NodeCaption({
  value,
  label,
  sublabel,
  valueClass,
  unitClass,
  labelClass,
  fullscreen,
}: {
  value: string;
  label: string;
  sublabel?: string;
  valueClass: string;
  unitClass: string;
  labelClass: string;
  fullscreen: boolean;
}) {
  return (
    <>
      <p className={`leading-none font-bold tracking-tight text-white tabular-nums ${valueClass}`}>
        {value}{" "}
        <span className={`font-semibold text-slate-300 ${unitClass}`}>kW</span>
      </p>
      <p className={`mt-1.5 font-medium text-slate-300 ${labelClass}`}>{label}</p>
      {sublabel ? (
        <p
          className={`mx-auto mt-0.5 truncate text-solar-muted/85 ${fullscreen ? "max-w-[320px] text-sm" : "max-w-[160px] text-[11px]"}`}
          title={sublabel}
        >
          {sublabel}
        </p>
      ) : null}
    </>
  );
}

function HouseWatermark() {
  return (
    <svg
      viewBox="0 0 640 420"
      className="pointer-events-none absolute inset-x-0 top-1/2 mx-auto h-[86%] w-[88%] -translate-y-1/2 text-slate-300 opacity-[0.045]"
      style={{
        maskImage: "linear-gradient(to bottom, rgba(0,0,0,0.95) 20%, transparent 98%)",
        WebkitMaskImage:
          "linear-gradient(to bottom, rgba(0,0,0,0.95) 20%, transparent 98%)",
      }}
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M65 245 L155 170 L255 210 L355 95 L535 165 L535 360 L65 360 Z"
        fill="currentColor"
        fillOpacity="0.35"
      />
      <path
        d="M50 250 L155 162 L248 200 M215 190 L355 82 L555 162"
        stroke="currentColor"
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <polygon
        points="275,148 345,100 415,126 345,174"
        fill="currentColor"
        fillOpacity="0.45"
        stroke="currentColor"
        strokeWidth="2"
      />
      <rect x="98" y="255" width="96" height="82" rx="4" fill="currentColor" fillOpacity="0.28" />
      <path
        d="M104 275 h84 M104 295 h84 M104 315 h84"
        stroke="currentColor"
        strokeWidth="2"
        strokeOpacity="0.45"
      />
      <rect x="420" y="232" width="66" height="54" rx="4" fill="currentColor" fillOpacity="0.24" />
    </svg>
  );
}
