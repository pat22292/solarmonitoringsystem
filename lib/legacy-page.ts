/**
 * Raw HTML for old Android WebViews.
 *
 * This deliberately avoids React, Next.js client bundles, Tailwind, CSS
 * variables, CSS layers, grid, and modern JavaScript. The Next.js server only
 * renders the document; all interactivity comes from /legacy/legacy.js.
 */

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { adsenseClientId, adsenseScriptSrc, adsenseSlot } from "@/lib/adsense";

function esc(value: string): string {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function assetQuery(file: string): string {
  try {
    const content = readFileSync(path.join(process.cwd(), "public", "legacy", file));
    const hash = createHash("sha256").update(content).digest("hex").slice(0, 12);
    return "?v=" + hash;
  } catch {
    return "?v=1";
  }
}

function legacyAdEnabled(): boolean {
  return !!adsenseClientId() && !!adsenseSlot("legacy");
}

/** Ad markup for the tablet dashboard; empty until AdSense is configured. */
function legacyAdUnit(): string[] {
  const client = adsenseClientId();
  const slot = adsenseSlot("legacy");
  if (!client || !slot) return [];
  return [
    '<section class="panel legacy-ad">',
    '<p class="subtitle">Advertisement</p>',
    '<ins class="adsbygoogle" style="display:block" data-ad-client="' +
      esc(client) +
      '" data-ad-slot="' +
      esc(slot) +
      '" data-ad-format="auto" data-full-width-responsive="true"></ins>',
    "<script>(window.adsbygoogle=window.adsbygoogle||[]).push({});</script>",
    "</section>",
  ];
}

function shell(title: string, page: "login" | "dashboard", body: string): string {
  const adSrc = page === "dashboard" && legacyAdEnabled() ? adsenseScriptSrc() : null;
  return [
    "<!doctype html>",
    '<html lang="en">',
    "<head>",
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">',
    "<title>" + esc(title) + "</title>",
    '<link rel="icon" href="/favicon.ico" sizes="any">',
    '<link rel="stylesheet" href="/legacy/legacy.css' + assetQuery("legacy.css") + '">',
    ...(adSrc
      ? ['<script async src="' + esc(adSrc) + '" crossorigin="anonymous"></script>']
      : []),
    "</head>",
    '<body data-page="' + page + '">',
    body,
    '<script src="/legacy/legacy.js' + assetQuery("legacy.js") + '"></script>',
    "</body>",
    "</html>",
  ].join("");
}

export function legacyLoginPage(): string {
  return shell(
    "Solar Monitor - Sign in",
    "login",
    [
      '<div class="login-wrap">',
      '<div class="login-card">',
      '<h1>Solar Monitor</h1>',
      '<p class="subtitle">Legacy tablet view</p>',
      '<form id="loginForm" novalidate>',
      '<label for="account">Account</label>',
      '<input id="account" name="account" type="text" autocomplete="username">',
      '<label for="password">Password</label>',
      '<input id="password" name="password" type="password" autocomplete="current-password">',
      '<div id="loginError" class="error" role="alert"></div>',
      '<button id="loginButton" type="submit">Sign in</button>',
      "</form>",
      '<p class="note">This page is built for older tablets. The full dashboard is still available at <a href="/dashboard">/dashboard</a>.</p>',
      "</div>",
      "</div>",
    ].join(""),
  );
}

export function legacyDashboardPage(account: string): string {
  return shell(
    "Solar Monitor - Live",
    "dashboard",
    [
      '<button id="flowRefreshBtn" type="button" class="flow-refresh" aria-label="Refresh energy flow data" title="Refresh energy flow data" style="display:none;position:fixed;right:152px;top:14px;z-index:2147483647;padding:9px 14px;min-height:38px;border:1px solid #33425c;border-radius:999px;background:#16233a;color:#dbe6f7;font-family:Arial,Helvetica,sans-serif;font-size:13px;font-weight:bold;cursor:pointer;-webkit-box-shadow:0 8px 22px rgba(0,0,0,0.55);box-shadow:0 8px 22px rgba(0,0,0,0.55)">Refresh</button>',
      '<button id="flowExitBtn" type="button" class="flow-exit" title="Exit fullscreen view" style="display:none;position:fixed;right:14px;top:14px;z-index:2147483647;padding:9px 14px;min-height:38px;border:1px solid #f5b942;border-radius:999px;background:#f5b942;color:#1a1204;font-family:Arial,Helvetica,sans-serif;font-size:13px;font-weight:bold;cursor:pointer;-webkit-box-shadow:0 8px 22px rgba(0,0,0,0.55);box-shadow:0 8px 22px rgba(0,0,0,0.55)">Exit fullscreen</button>',
      '<div class="topbar">',
      '<div class="brand">',
      "<h1>Solar Monitor</h1>",
      '<div id="siteLine" class="subtitle">Legacy tablet view</div>',
      "</div>",
      '<div class="top-actions">',
      '<button id="refreshBtn" type="button">Refresh</button>',
      '<button id="logoutBtn" type="button" class="secondary">Sign out</button>',
      "</div>",
      "</div>",

      '<div class="content">',
      '<div id="alertBanner" class="banner" role="status"></div>',

      '<div class="metrics">',
      '<div class="metric"><span class="metric-label">Solar harvest</span><strong id="harvest">--</strong><span id="harvestUnit" class="metric-unit">kW</span></div>',
      '<div class="metric"><span class="metric-label">Battery</span><strong id="batterySoc">--</strong><span class="metric-unit">%</span></div>',
      '<div class="metric"><span class="metric-label">Battery power</span><strong id="batteryPower">--</strong><span id="batteryPowerUnit" class="metric-unit">kW</span></div>',
      '<div class="metric"><span class="metric-label">Home load</span><strong id="loadPower">--</strong><span id="loadUnit" class="metric-unit">kW</span></div>',
      '<div class="metric"><span class="metric-label">Today</span><strong id="dailyGeneration">--</strong><span id="dailyUnit" class="metric-unit">kWh</span></div>',
      '<div class="metric"><span class="metric-label">AC voltage</span><strong id="acVoltage">--</strong><span id="acUnit" class="metric-unit">V</span></div>',
      "</div>",

      '<section class="panel flow-panel">',
      '<div class="flow-header">',
      "<div><h2>Energy flow</h2><p class=\"subtitle\">Each path animates only while power is moving</p></div>",
      '<div class="flow-head-right">',
      '<span class="flow-live"><span class="live-dot"></span>Real-time</span>',
      '<button id="flowFullscreenBtn" type="button" class="flow-fullscreen-button" aria-pressed="false" title="View energy flow fullscreen">Fullscreen</button>',
      "</div>",
      "</div>",

      '<div class="flow-stage-wrap">',
      '<div id="flowStage" class="flow-stage">',
      '<svg class="flow-house" viewBox="0 0 640 420" preserveAspectRatio="xMidYMid meet" fill="#8ca3b7" aria-hidden="true">',
      '<path d="M65 245 L155 170 L255 210 L355 95 L535 165 L535 360 L65 360 Z" fill-opacity="0.35"/>',
      '<path d="M50 250 L155 162 L248 200 M215 190 L355 82 L555 162" fill="none" stroke="#8ca3b7" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>',
      '<polygon points="275,148 345,100 415,126 345,174" fill-opacity="0.45" stroke="#8ca3b7" stroke-width="2"/>',
      '<rect x="98" y="255" width="96" height="82" rx="4" fill-opacity="0.28"/>',
      '<path d="M104 275 h84 M104 295 h84 M104 315 h84" fill="none" stroke="#8ca3b7" stroke-width="2" stroke-opacity="0.45"/>',
      '<rect x="420" y="232" width="66" height="54" rx="4" fill-opacity="0.24"/>',
      "</svg>",

      '<svg id="flowLines" class="flow-lines" viewBox="0 0 360 432" preserveAspectRatio="none" aria-hidden="true">',
      '<defs><marker id="legacyFlowArrow" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="#7dd3fc"/></marker><marker id="legacyFlowArrowIdle" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="rgba(140, 163, 183, 0.38)"/></marker></defs>',
      '<g stroke="#8ca3b7" stroke-opacity="0.24" stroke-width="1.75" fill="none" stroke-linecap="round" stroke-linejoin="round">',
      '<path d="M 101 54 H 107.5 Q 117.5 54 117.5 64 V 178 Q 117.5 188 127.5 188 H 134" marker-end="url(#legacyFlowArrowIdle)"/>',
      '<path d="M 259 54 H 232.5 Q 242.5 54 242.5 64 V 178 Q 242.5 188 252.5 188 H 226" marker-end="url(#legacyFlowArrowIdle)"/>',
      '<path d="M 101 334 H 107.5 Q 117.5 334 117.5 324 V 230 Q 117.5 220 127.5 220 H 134" marker-end="url(#legacyFlowArrowIdle)"/>',
      '<path d="M 226 220 H 232.5 Q 242.5 220 242.5 230 V 324 Q 242.5 334 252.5 334 H 259" marker-end="url(#legacyFlowArrowIdle)"/>',
      "</g>",
      '<g id="flowPvGroup" style="display:none"><path d="M 101 54 H 107.5 Q 117.5 54 117.5 64 V 178 Q 117.5 188 127.5 188 H 134" stroke="#7dd3fc" stroke-width="2.25" fill="none" stroke-linecap="round" stroke-linejoin="round" marker-end="url(#legacyFlowArrow)"/><circle r="6" fill="rgba(56, 189, 248, 0.3)"><animateMotion dur="2.3s" repeatCount="indefinite" path="M 101 54 H 107.5 Q 117.5 54 117.5 64 V 178 Q 117.5 188 127.5 188 H 134"/></circle><circle r="3.8" fill="#38bdf8"><animateMotion dur="2.3s" repeatCount="indefinite" path="M 101 54 H 107.5 Q 117.5 54 117.5 64 V 178 Q 117.5 188 127.5 188 H 134"/></circle></g>',
      '<g id="flowGridInGroup" style="display:none"><path d="M 259 54 H 232.5 Q 242.5 54 242.5 64 V 178 Q 242.5 188 252.5 188 H 226" stroke="#a78bfa" stroke-width="2.25" fill="none" stroke-linecap="round" stroke-linejoin="round" marker-end="url(#legacyFlowArrow)"/><circle r="6" fill="rgba(56, 189, 248, 0.3)"><animateMotion dur="2.3s" repeatCount="indefinite" path="M 259 54 H 232.5 Q 242.5 54 242.5 64 V 178 Q 242.5 188 252.5 188 H 226"/></circle><circle r="3.8" fill="#c4b5fd"><animateMotion dur="2.3s" repeatCount="indefinite" path="M 259 54 H 232.5 Q 242.5 54 242.5 64 V 178 Q 242.5 188 252.5 188 H 226"/></circle></g>',
      '<g id="flowGridOutGroup" style="display:none"><path d="M 226 188 H 252.5 Q 242.5 188 242.5 178 V 64 Q 242.5 54 232.5 54 H 259" stroke="#a78bfa" stroke-width="2.25" fill="none" stroke-linecap="round" stroke-linejoin="round" marker-end="url(#legacyFlowArrow)"/><circle r="6" fill="rgba(56, 189, 248, 0.3)"><animateMotion dur="2.3s" repeatCount="indefinite" path="M 226 188 H 252.5 Q 242.5 188 242.5 178 V 64 Q 242.5 54 232.5 54 H 259"/></circle><circle r="3.8" fill="#c4b5fd"><animateMotion dur="2.3s" repeatCount="indefinite" path="M 226 188 H 252.5 Q 242.5 188 242.5 178 V 64 Q 242.5 54 232.5 54 H 259"/></circle></g>',
      '<g id="flowBatteryInGroup" style="display:none"><path d="M 134 220 H 127.5 Q 117.5 220 117.5 230 V 324 Q 117.5 334 107.5 334 H 101" stroke="#4ce0ad" stroke-width="2.25" fill="none" stroke-linecap="round" stroke-linejoin="round" marker-end="url(#legacyFlowArrow)"/><circle r="6" fill="rgba(56, 189, 248, 0.3)"><animateMotion dur="2.1s" repeatCount="indefinite" path="M 134 220 H 127.5 Q 117.5 220 117.5 230 V 324 Q 117.5 334 107.5 334 H 101"/></circle><circle r="3.8" fill="#6ee7b7"><animateMotion dur="2.1s" repeatCount="indefinite" path="M 134 220 H 127.5 Q 117.5 220 117.5 230 V 324 Q 117.5 334 107.5 334 H 101"/></circle></g>',
      '<g id="flowBatteryOutGroup" style="display:none"><path d="M 101 334 H 107.5 Q 117.5 334 117.5 324 V 230 Q 117.5 220 127.5 220 H 134" stroke="#ffc247" stroke-width="2.25" fill="none" stroke-linecap="round" stroke-linejoin="round" marker-end="url(#legacyFlowArrow)"/><circle r="6" fill="rgba(56, 189, 248, 0.3)"><animateMotion dur="2.1s" repeatCount="indefinite" path="M 101 334 H 107.5 Q 117.5 334 117.5 324 V 230 Q 117.5 220 127.5 220 H 134"/></circle><circle r="3.8" fill="#fde68a"><animateMotion dur="2.1s" repeatCount="indefinite" path="M 101 334 H 107.5 Q 117.5 334 117.5 324 V 230 Q 117.5 220 127.5 220 H 134"/></circle></g>',
      '<g id="flowHomeGroup" style="display:none"><path d="M 226 220 H 232.5 Q 242.5 220 242.5 230 V 324 Q 242.5 334 252.5 334 H 259" stroke="#5cc8f2" stroke-width="2.25" fill="none" stroke-linecap="round" stroke-linejoin="round" marker-end="url(#legacyFlowArrow)"/><circle r="6" fill="rgba(56, 189, 248, 0.3)"><animateMotion dur="2.1s" repeatCount="indefinite" path="M 226 220 H 232.5 Q 242.5 220 242.5 230 V 324 Q 242.5 334 252.5 334 H 259"/></circle><circle r="3.8" fill="#7dd3fc"><animateMotion dur="2.1s" repeatCount="indefinite" path="M 226 220 H 232.5 Q 242.5 220 242.5 230 V 324 Q 242.5 334 252.5 334 H 259"/></circle></g>',
      "</svg>",

      '<div id="tilePv" class="flow-tile tile-pv" title="Solar PV"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="18.5" cy="5.5" r="2.2"/><path d="M18.5 1.8v.8M22.2 5.5h-.8M21.1 2.9l-.6.6M15.9 2.9l.6.6M21.1 8.1l-.6-.6"/><path d="M5 10h11.5l2.5 8.5H2.5L5 10Z"/><path d="M8.8 10 7.6 18.5M12.7 10l1.2 8.5M3.8 14.2h13.9M10.75 18.5V21M7.5 21h6.5"/></svg></div>',
      '<div id="tileGrid" class="flow-tile tile-grid" title="Grid"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 7.5 21M12 3l4.5 18"/><path d="M6.5 7.5h11M5 12h14"/><path d="M9.6 12 15.2 16.5M14.4 12 8.8 16.5M10.4 7.5l3.2 4.5M13.6 7.5 10.4 12"/><path d="M5.5 21h13"/></svg></div>',
      '<div id="tileInverter" class="flow-inverter"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="3" width="14" height="18" rx="2"/><circle cx="12" cy="9.5" r="3"/><path d="M10.8 9.5h2.4M5 15.5h14"/><path d="M8 21v1M16 21v1"/></svg></div>',
      '<div id="tileBattery" class="flow-tile tile-battery" title="Battery"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="6.5" width="17" height="11" rx="2"/><path d="M21 10v4" stroke-width="2.2"/><rect id="flowBatteryFill" x="4.8" y="8.8" width="0" height="6.4" rx="1" fill="#38bdf8" stroke="none"/></svg></div>',
      '<div id="tileLoad" class="flow-tile tile-load" title="Home load"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="m3 10.5 8.5-7 8.5 7"/><path d="M5 9.5V20h7.5M18 9.5V12"/><path d="M17.5 13.5a2.8 2.8 0 0 0-1.6 5.1c.4.3.6.7.6 1.1h2c0-.4.2-.8.6-1.1a2.8 2.8 0 0 0-1.6-5.1Z"/><path d="M16.5 21h2"/></svg></div>',

      '<div id="flowSocText" class="flow-soc">--%</div>',
      '<div class="flow-caption cap-pv"><strong id="flowPvText">0.00 kW</strong><span id="flowPvLabel" class="cap-label">PV</span><small id="flowPvStatus" class="cap-status">Waiting...</small></div>',
      '<div class="flow-caption cap-grid"><strong id="flowGridText">0.00 kW</strong><span id="flowGridLabel" class="cap-label">Grid</span><small id="flowGridStatus" class="cap-status">Idle</small></div>',
      '<div class="flow-caption cap-battery"><strong id="flowBatteryText">0.00 kW</strong><span id="flowBatteryLabel" class="cap-label">Battery</span><small id="flowBatteryStatus" class="cap-status">--%</small></div>',
      '<div class="flow-caption cap-load"><strong id="flowHomeText">0.00 kW</strong><span id="flowHomeLabel" class="cap-label">Load</span><small id="flowHomeStatus" class="cap-status">Waiting...</small></div>',
      '<div class="flow-inverter-label"><strong>Inverter</strong><small id="flowInverterValue">Waiting...</small></div>',
      "</div>",
      "</div>",
      "</section>",

      '<div class="columns">',
      '<section class="panel">',
      "<h2>Status</h2>",
      '<div id="statusList" class="status-list"><div class="muted">Loading...</div></div>',
      "</section>",

      '<section class="panel">',
      "<h2>Voice alerts</h2>",
      '<label class="check"><input id="voiceEnabled" type="checkbox"> Enable spoken alerts</label>',
      '<label class="check"><input id="speechEnabled" type="checkbox" checked> Speak messages (not just chimes)</label>',
      '<label class="field-label" for="volume">Volume <span id="volumeValue">80</span>%</label>',
      '<input id="volume" type="range" min="0" max="100" value="80">',
      '<label class="field-label" for="refreshInterval">Refresh every</label>',
      '<select id="refreshInterval">',
      '<option value="15">15 seconds</option>',
      '<option value="30" selected>30 seconds</option>',
      '<option value="60">60 seconds</option>',
      "</select>",
      '<div class="button-row">',
      '<button id="testVoice" type="button" class="secondary">Test alert</button>',
      '<button id="clearAlerts" type="button" class="secondary">Clear alert history</button>',
      "</div>",
      '<p id="voiceStatus" class="note"></p>',
      '<hr class="rule-divider">',
      '<h3 class="rule-title">Custom conditions (this device)</h3>',
      '<p class="note">Speak a message when your own rules match. Stored locally on this tablet (IndexedDB/localStorage).</p>',
      '<div id="customRulesList" class="rule-list"></div>',
      '<div class="button-row"><button id="addRuleBtn" type="button" class="secondary">Add condition</button></div>',
      '<div id="ruleEditor" class="rule-editor" style="display:none">',
      '<label class="field-label" for="ruleName">Name (optional)</label>',
      '<input id="ruleName" type="text" placeholder="High PV but battery not full">',
      '<label class="check"><input id="ruleEnabled" type="checkbox" checked> Condition enabled</label>',
      '<div class="rule-grid">',
      '<label class="check rule-check"><input id="rulePvOn" type="checkbox" checked> PV (kW)</label>',
      '<select id="rulePvOp"><option value=">">&gt;</option><option value="<">&lt;</option><option value="=">=</option></select>',
      '<input id="rulePvVal" type="number" step="0.1" value="2.5">',
      '<label class="check rule-check"><input id="ruleSocOn" type="checkbox" checked> Battery %</label>',
      '<select id="ruleSocOp"><option value=">">&gt;</option><option value="<" selected>&lt;</option><option value="=">=</option></select>',
      '<input id="ruleSocVal" type="number" step="1" value="100">',
      '<label class="check rule-check"><input id="ruleLoadOn" type="checkbox"> Load (kW)</label>',
      '<select id="ruleLoadOp"><option value=">">&gt;</option><option value="<">&lt;</option><option value="=">=</option></select>',
      '<input id="ruleLoadVal" type="number" step="0.1" value="0">',
      '<label class="check rule-check"><input id="ruleTimeOn" type="checkbox"> Device time</label>',
      '<select id="ruleTimeOp"><option value="=" selected>=</option><option value=">">&gt;</option><option value="<">&lt;</option></select>',
      '<input id="ruleTimeVal" type="time" value="12:00">',
      '</div>',
      '<label class="field-label" for="ruleMessage">Voice message</label>',
      '<input id="ruleMessage" type="text" placeholder="Battery is {batterySoc} and load is {loadKw}.">',
      '<p class="note">Live values: {pvKw} solar kW, {batterySoc} battery %, {batteryPowerKw} battery kW, {batteryStatus}, {loadKw} load kW, {gridKw} grid kW, {gridStatus}, {time}. Percent and kilowatts are added automatically.</p>',
      '<label class="field-label" for="ruleCooldown">Cooldown minutes</label>',
      '<input id="ruleCooldown" type="number" min="1" step="1" value="10">',
      '<div class="button-row"><button id="ruleSaveBtn" type="button">Save condition</button><button id="ruleCancelBtn" type="button" class="secondary">Cancel</button></div>',
      '</div>',
      "</section>",
      "</div>",

      '<section class="panel">',
      "<h2>Telemetry</h2>",
      '<table class="telemetry"><thead><tr><th>Field</th><th>Value</th></tr></thead><tbody id="telemetryBody"><tr><td colspan="2" class="muted">Loading...</td></tr></tbody></table>',
      "</section>",

      ...legacyAdUnit(),

      '<div class="footer">',
      '<span id="updated">Waiting for data...</span>',
      '<span>Signed in as ' + esc(account) + " &middot; <a href=\"/dashboard\">Full dashboard</a></span>",
      "</div>",
      "</div>",
    ].join(""),
  );
}
