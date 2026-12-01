/*
 * Legacy tablet client. ES5 only: no modules, no fetch, no promises, no
 * template strings, no arrow functions, no CSS variables in the stylesheet.
 */
/* eslint-disable @next/next/no-location-assign-relative-destination -- raw HTML page, no React router available */
(function () {
  "use strict";

  var SETTINGS_KEY = "solarLegacySettings";
  var ALERTS_KEY = "solarLegacyAlerts";
  var DEFAULT_SETTINGS = {
    voiceEnabled: false,
    speechEnabled: true,
    volume: 80,
    refreshInterval: 30
  };

  var settings = loadObject(SETTINGS_KEY, DEFAULT_SETTINGS);
  var alerts = loadObject(ALERTS_KEY, {
    lastAnnounced: {},
    lastThreePmDate: ""
  });
  var checkTimes = { two: 0, ten: 0, threePmPoll: 0 };
  var audioContext = null;
  var unlocked = false;
  var polling = false;
  var pollTimer = null;
  var bannerTimer = null;
  var flowFullscreen = false;
  var page = document.body.getAttribute("data-page");

  function $(id) {
    return document.getElementById(id);
  }

  function each(selector, fn) {
    var nodes = document.querySelectorAll(selector);
    var i;
    for (i = 0; i < nodes.length; i++) fn(nodes[i]);
  }

  function loadObject(key, fallback) {
    var result = {};
    var name;
    for (name in fallback) {
      if (fallback.hasOwnProperty(name)) result[name] = fallback[name];
    }
    try {
      if (window.localStorage) {
        var raw = window.localStorage.getItem(key);
        if (raw) {
          var stored = JSON.parse(raw);
          if (stored && typeof stored === "object") {
            for (name in fallback) {
              if (
                fallback.hasOwnProperty(name) &&
                typeof stored[name] === typeof fallback[name]
              ) {
                result[name] = stored[name];
              }
            }
          }
        }
      }
    } catch (e) {
      void e;
    }
    return result;
  }

  function saveObject(key, value) {
    try {
      if (window.localStorage) window.localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
      void e;
    }
  }

  function saveSettings() {
    saveObject(SETTINGS_KEY, settings);
  }

  function saveAlerts() {
    saveObject(ALERTS_KEY, alerts);
  }

  function setText(id, value) {
    var el = $(id);
    if (!el) return;
    el.textContent = value === null || typeof value === "undefined" ? "" : String(value);
  }

  function clearChildren(el) {
    if (!el) return;
    while (el.firstChild) el.removeChild(el.firstChild);
  }

  function showBanner(message, isError) {
    var el = $("alertBanner");
    if (!el) return;
    el.className = "banner show" + (isError ? "" : " ok");
    el.textContent = message;
    if (bannerTimer) window.clearTimeout(bannerTimer);
    bannerTimer = window.setTimeout(function () {
      el.className = "banner";
      bannerTimer = null;
    }, 12000);
  }

  function formBody(values) {
    var parts = [];
    var key;
    for (key in values) {
      if (values.hasOwnProperty(key)) {
        parts.push(encodeURIComponent(key) + "=" + encodeURIComponent(values[key]));
      }
    }
    return parts.join("&");
  }

  function request(method, url, body, callback) {
    var xhr = new XMLHttpRequest();
    xhr.open(method, url, true);
    xhr.timeout = 25000;
    xhr.setRequestHeader("Accept", "application/json");
    if (body) xhr.setRequestHeader("Content-Type", "application/x-www-form-urlencoded; charset=UTF-8");
    xhr.onreadystatechange = function () {
      if (xhr.readyState !== 4) return;
      var data = null;
      try {
        data = JSON.parse(xhr.responseText || "{}");
      } catch (e) {
        void e;
      }
      callback(xhr.status, data);
    };
    xhr.ontimeout = function () {
      callback(0, null);
    };
    xhr.onerror = function () {
      callback(0, null);
    };
    xhr.send(body || null);
  }

  /* ---------- Login ---------- */

  function initLogin() {
    var form = $("loginForm");
    var button = $("loginButton");
    if (!form) return;

    form.onsubmit = function (event) {
      if (event && event.preventDefault) event.preventDefault();
      var account = $("account").value;
      var password = $("password").value;
      var error = $("loginError");

      error.className = "error";
      error.textContent = "";
      button.disabled = true;
      button.textContent = "Signing in...";

      request("POST", "/api/legacy/login", formBody({ account: account, password: password }), function (status, data) {
        button.disabled = false;
        button.textContent = "Sign in";
        if (status === 200 && data && data.ok) {
          window.location.href = "/legacy";
          return;
        }
        error.className = "error show";
        error.textContent = (data && data.error) || "Unable to sign in. Please try again.";
      });
      return false;
    };
  }

  /* ---------- Audio and speech ---------- */

  function audioConstructor() {
    return window.AudioContext || window.webkitAudioContext || null;
  }

  function canSpeak() {
    return "speechSynthesis" in window && typeof window.SpeechSynthesisUtterance === "function";
  }

  function getAudioContext() {
    var Constructor = audioConstructor();
    if (!Constructor) return null;
    try {
      if (!audioContext) audioContext = new Constructor();
      if (audioContext.state === "suspended" && audioContext.resume) {
        try {
          audioContext.resume();
        } catch (e) {
          void e;
        }
      }
      return audioContext;
    } catch (e) {
      void e;
      return null;
    }
  }

  function unlockAudio() {
    if (unlocked) return;
    unlocked = true;
    getAudioContext();
  }

  function tone(ctx, frequency, start, duration, peak) {
    try {
      var oscillator = ctx.createOscillator();
      var gain = ctx.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(peak, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      oscillator.connect(gain);
      gain.connect(ctx.destination);
      oscillator.start(start);
      oscillator.stop(start + duration + 0.02);
    } catch (e) {
      void e;
    }
  }

  function playChime(urgent) {
    var ctx = getAudioContext();
    if (!ctx) return;
    var volume = Math.max(0, Math.min(1, settings.volume / 100)) * 0.18;
    if (volume <= 0) return;
    var now = ctx.currentTime;
    if (urgent) {
      tone(ctx, 880, now, 0.12, volume);
      tone(ctx, 660, now + 0.16, 0.12, volume);
      tone(ctx, 880, now + 0.32, 0.16, volume);
    } else {
      tone(ctx, 660, now, 0.12, volume);
    }
  }

  function speak(message) {
    if (!settings.speechEnabled || !canSpeak()) return;
    try {
      window.speechSynthesis.cancel();
      var utterance = new window.SpeechSynthesisUtterance(message);
      utterance.lang = "en-US";
      utterance.rate = 1;
      utterance.volume = Math.max(0, Math.min(1, settings.volume / 100));
      var voices = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
      var i;
      for (i = 0; i < voices.length; i++) {
        if (/^en/i.test(voices[i].lang || "")) {
          utterance.voice = voices[i];
          break;
        }
      }
      window.speechSynthesis.speak(utterance);
    } catch (e) {
      void e;
    }
  }

  /* ---------- Alert rules (mirrors lib/voice-alerts.ts) ---------- */

  function isBatteryAlertQuiet(data) {
    return (
      data.metrics.generationPower <= 0 &&
      (data.localHour < 7 || data.localHour >= 17)
    );
  }

  function needsShutdownSoon(data) {
    return (
      data.metrics.batterySoc < 95 &&
      data.metrics.batteryPower > 0 &&
      data.metrics.generationPower < 1 &&
      data.metrics.loadPower > 1.5
    );
  }

  function evaluateTwoMinute(data) {
    if (isBatteryAlertQuiet(data)) return null;

    if (needsShutdownSoon(data)) {
      return {
        id: "prepareCloseLoads",
        message: "Prepare to close heavy loads. The battery is discharging below ninety-five percent and solar harvest is below one kilowatt.",
        urgent: false
      };
    }
    if (
      data.metrics.batterySoc < 100 &&
      data.metrics.generationPower < 2 &&
      data.metrics.loadPower >= 0.7
    ) {
      return {
        id: "batteryNotEnoughForLoads",
        message: "Battery is not yet enough for heavy loads. Solar harvest is below two kilowatts.",
        urgent: false
      };
    }
    if (
      data.metrics.generationPower < 1 &&
      data.localHour >= 7 &&
      data.localHour < 17
    ) {
      return {
        id: "harvestLow",
        message: "We're not harvesting enough. Solar generation is below one kilowatt.",
        urgent: false
      };
    }
    return null;
  }

  function evaluateTenMinute(data) {
    if (isBatteryAlertQuiet(data) || !needsShutdownSoon(data)) return null;
    return {
      id: "prepareCloseLoads",
      message: "Prepare to close heavy loads. The battery is discharging below ninety-five percent and solar harvest is below one kilowatt.",
      urgent: false
    };
  }

  function canAnnounce(id, cooldownMs) {
    var last = alerts.lastAnnounced[id] || 0;
    return Date.now() - last >= cooldownMs;
  }

  function announce(alert, force) {
    if (!settings.voiceEnabled && !force) return;
    alerts.lastAnnounced[alert.id] = Date.now();
    saveAlerts();
    showBanner(alert.message, false);
    playChime(alert.urgent);
    speak(alert.message);
  }

  function maybeAnnounce(alert, cooldownMs) {
    if (alert && canAnnounce(alert.id, cooldownMs)) announce(alert, false);
  }

  function runChecks(data) {
    var now = Date.now();

    if (now - checkTimes.two >= 120000) {
      checkTimes.two = now;
      maybeAnnounce(evaluateTwoMinute(data), 118000);
    }

    if (now - checkTimes.ten >= 600000) {
      checkTimes.ten = now;
      maybeAnnounce(evaluateTenMinute(data), 595000);
    }

    if (now - checkTimes.threePmPoll >= 30000) {
      checkTimes.threePmPoll = now;
      if (
        data.localHour === 15 &&
        data.localMinute <= 1 &&
        alerts.lastThreePmDate !== data.localDate
      ) {
        alerts.lastThreePmDate = data.localDate;
        saveAlerts();
        if (data.metrics.generationPower < 1) {
          maybeAnnounce(
            {
              id: "closeLoadsNow",
              message: "Close the heavy loads immediately. Solar harvest is below one kilowatt.",
              urgent: true
            },
            600000
          );
        }
      }
    }
  }

  /* ---------- Dashboard ---------- */

  function render(data) {
    setText("siteLine", data.stationName + " / " + data.deviceName);
    setText("harvest", data.displays.harvest);
    setText("harvestUnit", data.displays.harvestUnit);
    setText("batterySoc", data.displays.batterySoc);
    setText("batteryPower", data.displays.batteryPower);
    setText("batteryPowerUnit", data.displays.batteryPowerUnit);
    setText("loadPower", data.displays.loadPower);
    setText("loadUnit", data.displays.loadUnit);
    setText("dailyGeneration", data.displays.dailyGeneration);
    setText("dailyUnit", data.displays.dailyUnit);
    setText("acVoltage", data.displays.acVoltage);
    setText("acUnit", data.displays.acUnit);
    setText("updated", "Updated " + data.updatedDisplay + " · Telemetry " + data.telemetryTime);
    renderFlow(data);

    var list = $("statusList");
    clearChildren(list);
    var i;
    var row;
    var label;
    var value;
    for (i = 0; i < data.status.length; i++) {
      row = document.createElement("div");
      row.className = "status-row";
      label = document.createElement("span");
      label.className = "status-label";
      label.textContent = data.status[i].label;
      value = document.createElement("span");
      value.className = "status-value";
      value.textContent = data.status[i].value;
      row.appendChild(label);
      row.appendChild(value);
      list.appendChild(row);
    }

    var body = $("telemetryBody");
    clearChildren(body);
    for (i = 0; i < data.telemetry.length; i++) {
      row = document.createElement("tr");
      var nameCell = document.createElement("td");
      var valueCell = document.createElement("td");
      nameCell.textContent = data.telemetry[i].name;
      valueCell.textContent = data.telemetry[i].value;
      row.appendChild(nameCell);
      row.appendChild(valueCell);
      body.appendChild(row);
    }
  }

  function setGroup(id, active) {
    var el = $(id);
    if (el) el.style.display = active ? "" : "none";
  }

  function setClass(id, className) {
    var el = $(id);
    if (el) el.setAttribute("class", className);
  }

  function setTitle(id, title) {
    var el = $(id);
    if (el && title) el.setAttribute("title", title);
  }

  function setBatteryFill(soc) {
    var rect = $("flowBatteryFill");
    if (!rect) return;
    if (!isFinite(soc) || soc < 0) soc = 0;
    if (soc > 100) soc = 100;
    rect.setAttribute("width", String((12.4 * soc) / 100));
  }

  function renderFlow(data) {
    var metrics = data.metrics;
    var displays = data.displays;
    var labels = data.labels || {};
    var pv = metrics.generationPower;
    var home = metrics.loadPower;
    var battery = metrics.batteryPower;
    var grid = metrics.gridPower;
    var hasPv = pv > 0.05;
    var hasGrid = Math.abs(grid) > 0.05;
    var hasBattery = Math.abs(battery) > 0.05;
    var hasHome = home > 0.05;
    var hasFlow = hasPv || hasGrid || hasBattery || hasHome;

    setGroup("flowPvGroup", hasPv);
    // Siseli GridPower: positive = importing from grid, negative = exporting.
    setGroup("flowGridInGroup", grid > 0.05);
    setGroup("flowGridOutGroup", grid < -0.05);
    setGroup("flowBatteryInGroup", battery < -0.05);
    setGroup("flowBatteryOutGroup", battery > 0.05);
    setGroup("flowHomeGroup", hasHome);

    setClass("tilePv", hasPv ? "flow-tile tile-pv active" : "flow-tile tile-pv");
    setClass("tileGrid", hasGrid ? "flow-tile tile-grid active" : "flow-tile tile-grid");
    setClass("tileInverter", hasFlow ? "flow-inverter active" : "flow-inverter");
    setClass("tileBattery", hasBattery ? "flow-tile tile-battery active" : "flow-tile tile-battery");
    setClass("tileLoad", hasHome ? "flow-tile tile-load active" : "flow-tile tile-load");

    setText("flowPvText", displays.harvest + " " + displays.harvestUnit);
    setText("flowPvLabel", "PV");
    setText("flowPvStatus", labels.pvStatus || "PV");

    setText("flowGridText", displays.gridPower + " " + displays.gridUnit);
    setText("flowGridLabel", "Grid");
    setText("flowGridStatus", labels.gridLabel || displays.gridDirection || "Idle");

    setText("flowBatteryText", displays.batteryPower + " " + displays.batteryPowerUnit);
    setText("flowBatteryLabel", "Battery");
    setText("flowBatteryStatus", labels.batteryLabel || "Battery");
    setText("flowSocText", displays.batterySoc + "%");
    setBatteryFill(metrics.batterySoc);

    setText("flowHomeText", displays.loadPower + " " + displays.loadUnit);
    setText("flowHomeLabel", "Load");
    setText("flowHomeStatus", labels.loadStatus || "Load");

    setText("flowInverterValue", labels.workingState || labels.machineType || "Inverter");
    setTitle("tileInverter", labels.machineType || "Inverter");
  }

  function poll() {
    if (polling) return;
    polling = true;
    request("GET", "/api/legacy/state", null, function (status, data) {
      polling = false;
      if (status === 401) {
        window.location.href = "/legacy";
        return;
      }
      if (status !== 200 || !data || !data.ok) {
        showBanner((data && data.error) || "Unable to load solar data. Retrying automatically.", true);
        return;
      }
      render(data);
      runChecks(data);
    });
  }

  function schedulePolling() {
    if (pollTimer) window.clearInterval(pollTimer);
    var seconds = Number(settings.refreshInterval);
    if (!isFinite(seconds) || seconds < 15) seconds = 30;
    pollTimer = window.setInterval(poll, seconds * 1000);
  }

  function updateVoiceStatus() {
    var el = $("voiceStatus");
    if (!el) return;
    if (!audioConstructor() && !canSpeak()) {
      el.textContent = "This browser has no speech or audio support. Live data will still refresh.";
    } else if (!canSpeak()) {
      el.textContent = "Chime alerts only; this browser has no speech synthesis.";
    } else if (!settings.voiceEnabled) {
      el.textContent = "Tap Enable spoken alerts once to allow audio on this device.";
    } else {
      el.textContent = "Alerts enabled. Keep this page open for announcements.";
    }
  }

  function applySettings() {
    $("voiceEnabled").checked = !!settings.voiceEnabled;
    $("volume").value = String(settings.volume);
    setText("volumeValue", settings.volume);
    $("refreshInterval").value = String(settings.refreshInterval);

    if (!canSpeak()) {
      $("speechEnabled").checked = false;
      $("speechEnabled").disabled = true;
      settings.speechEnabled = false;
      saveSettings();
    } else {
      $("speechEnabled").checked = !!settings.speechEnabled;
    }
    updateVoiceStatus();
  }

  function bindSettings() {
    $("voiceEnabled").onchange = function () {
      settings.voiceEnabled = this.checked;
      if (settings.voiceEnabled) unlockAudio();
      saveSettings();
      updateVoiceStatus();
    };

    $("speechEnabled").onchange = function () {
      settings.speechEnabled = this.checked;
      saveSettings();
    };

    $("volume").onchange = function () {
      settings.volume = Number(this.value);
      if (!isFinite(settings.volume)) settings.volume = 80;
      setText("volumeValue", settings.volume);
      saveSettings();
    };

    $("refreshInterval").onchange = function () {
      settings.refreshInterval = Number(this.value);
      saveSettings();
      schedulePolling();
    };

    $("testVoice").onclick = function () {
      unlockAudio();
      announce(
        { id: "test", message: "Voice alerts are working.", urgent: false },
        true
      );
    };

    $("clearAlerts").onclick = function () {
      alerts.lastAnnounced = {};
      alerts.lastThreePmDate = "";
      saveAlerts();
      showBanner("Alert history cleared.", false);
    };

    $("refreshBtn").onclick = function () {
      poll();
    };

    $("logoutBtn").onclick = function () {
      request("POST", "/api/legacy/logout", null, function () {
        window.location.href = "/legacy";
      });
    };

    document.addEventListener("click", unlockAudio, true);
    document.addEventListener("touchend", unlockAudio, true);
  }

  function syncFullscreenWrap() {
    var wrap = document.querySelector(".flow-stage-wrap");
    if (!wrap) return;
    wrap.style.width = flowFullscreen ? "100%" : "";
    wrap.style.maxWidth = flowFullscreen
      ? Math.floor(Math.min(window.innerWidth * 0.92, (window.innerHeight * 0.86) / 1.2)) + "px"
      : "";
    wrap.style.margin = flowFullscreen ? "0 auto" : "";
  }

  function setFlowFullscreen(active) {
    var panel = document.querySelector(".flow-panel");
    var button = $("flowFullscreenBtn");
    var exit = $("flowExitBtn");
    var refresh = $("flowRefreshBtn");
    var header = document.querySelector(".flow-header");
    if (!panel || !button) return;

    flowFullscreen = active ? true : false;
    panel.setAttribute(
      "class",
      flowFullscreen ? "panel flow-panel fullscreen" : "panel flow-panel"
    );
    button.textContent = "Fullscreen";
    button.setAttribute("aria-pressed", flowFullscreen ? "true" : "false");
    if (exit) exit.style.display = flowFullscreen ? "block" : "none";
    if (refresh) {
      refresh.style.display = flowFullscreen ? "block" : "none";
      refresh.disabled = false;
      refresh.textContent = "Refresh";
    }
    button.setAttribute(
      "title",
      flowFullscreen ? "Exit fullscreen view" : "View energy flow fullscreen"
    );
    document.body.setAttribute(
      "class",
      flowFullscreen ? "legacy-fullscreen" : ""
    );
    document.body.style.overflow = flowFullscreen ? "hidden" : "";

    /* Inline overrides keep this working even if an old stylesheet is cached. */
    panel.style.position = flowFullscreen ? "fixed" : "";
    panel.style.left = flowFullscreen ? "0" : "";
    panel.style.top = flowFullscreen ? "0" : "";
    panel.style.right = flowFullscreen ? "0" : "";
    panel.style.bottom = flowFullscreen ? "0" : "";
    panel.style.display = flowFullscreen ? "flex" : "";
    panel.style.alignItems = flowFullscreen ? "center" : "";
    panel.style.justifyContent = flowFullscreen ? "center" : "";
    panel.style.width = flowFullscreen ? "100%" : "";
    panel.style.maxWidth = flowFullscreen ? "none" : "";
    panel.style.height = flowFullscreen ? "100%" : "";
    panel.style.margin = flowFullscreen ? "0" : "";
    panel.style.padding = flowFullscreen ? "16px" : "";
    panel.style.overflow = flowFullscreen ? "hidden" : "";
    panel.style.border = flowFullscreen ? "0" : "";
    panel.style.borderRadius = flowFullscreen ? "0" : "";
    panel.style.background = flowFullscreen ? "#0a1020" : "";
    panel.style.zIndex = flowFullscreen ? "2147483646" : "";

    if (header) header.style.display = flowFullscreen ? "none" : "";

    syncFullscreenWrap();

    each(".flow-tile svg, .flow-inverter svg", function (node) {
      node.style.width = flowFullscreen ? "64%" : "";
      node.style.height = flowFullscreen ? "64%" : "";
    });
    each(".flow-caption strong", function (node) {
      node.style.fontSize = flowFullscreen ? "26px" : "";
    });
    each(".cap-label", function (node) {
      node.style.fontSize = flowFullscreen ? "15px" : "";
    });
    each(".cap-status", function (node) {
      node.style.fontSize = flowFullscreen ? "12px" : "";
    });
    each(".flow-soc", function (node) {
      node.style.fontSize = flowFullscreen ? "14px" : "";
    });
    each(".flow-inverter-label strong", function (node) {
      node.style.fontSize = flowFullscreen ? "17px" : "";
    });
    each(".flow-inverter-label small", function (node) {
      node.style.fontSize = flowFullscreen ? "12px" : "";
    });
  }

  function bindFullscreen() {
    var button = $("flowFullscreenBtn");
    if (!button) return;

    button.onclick = function () {
      setFlowFullscreen(true);
    };
    var exit = $("flowExitBtn");
    if (exit) {
      exit.onclick = function () {
        setFlowFullscreen(false);
      };
    }
    var refresh = $("flowRefreshBtn");
    if (refresh) {
      refresh.onclick = function () {
        if (refresh.disabled) return;
        refresh.disabled = true;
        refresh.textContent = "Refreshing…";
        request("POST", "/api/legacy/refresh", null, function (status, data) {
          refresh.disabled = false;
          refresh.textContent = "Refresh";
          if (status !== 200 || !data || !data.ok) {
            showBanner((data && data.error) || "Unable to refresh solar data.", true);
            return;
          }
          poll();
        });
      };
    }
    window.addEventListener("resize", function () {
      if (flowFullscreen) syncFullscreenWrap();
    });
    document.addEventListener("keydown", function (event) {
      if (event && event.keyCode === 27) setFlowFullscreen(false);
    });
  }

  function initDashboard() {
    var inputs = ["voiceEnabled", "speechEnabled", "volume", "refreshInterval"];
    var i;
    for (i = 0; i < inputs.length; i++) {
      if (!$(inputs[i])) return;
    }
    applySettings();
    bindSettings();
    bindFullscreen();
    poll();
    schedulePolling();
  }

  if (page === "login") initLogin();
  if (page === "dashboard") initDashboard();
}());
