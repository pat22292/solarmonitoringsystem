/*
 * Legacy tablet client. ES5 only: no modules, no fetch, no promises, no
 * template strings, no arrow functions, no CSS variables in the stylesheet.
 */
/* eslint-disable @next/next/no-location-assign-relative-destination -- raw HTML page, no React router available */
(function () {
  "use strict";

  var SETTINGS_KEY = "solarLegacySettings";
  var ALERTS_KEY = "solarLegacyAlerts";
  var CUSTOM_RULES_KEY = "solarLegacyCustomRules";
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
  var customRules = loadArray(CUSTOM_RULES_KEY, []);
  var editingRuleId = null;
  var checkTimes = { two: 0, ten: 0, threePmPoll: 0, custom: 0 };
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

  function loadArray(key, fallback) {
    try {
      if (window.localStorage) {
        var raw = window.localStorage.getItem(key);
        if (raw) {
          var stored = JSON.parse(raw);
          if (stored && stored.length !== undefined) return stored;
        }
      }
    } catch (e) {
      void e;
    }
    return fallback;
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

  function saveCustomRules() {
    saveObject(CUSTOM_RULES_KEY, customRules);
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

  /* ---------- Alert helpers ---------- */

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

  function loadCustomRulesFromDb() {
    if (!window.indexedDB) { renderCustomRules(); return; }
    try {
      var req = window.indexedDB.open("helio-notifications", 1);
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains("conditions")) db.createObjectStore("conditions", { keyPath: "id" });
      };
      req.onsuccess = function () {
        try {
          var db = req.result;
          if (!db.objectStoreNames.contains("conditions")) { db.close(); renderCustomRules(); return; }
          var tx = db.transaction("conditions", "readonly");
          var store = tx.objectStore("conditions");
          if (store.getAll) {
            var ga = store.getAll();
            ga.onsuccess = function () { customRules = ga.result || []; saveCustomRules(); db.close(); renderCustomRules(); };
            ga.onerror = function () { db.close(); renderCustomRules(); };
          } else {
            var items = [];
            var cr = store.openCursor();
            cr.onsuccess = function (ev) { var c = ev.target.result; if (c) { items.push(c.value); c.continue(); } else { customRules = items; saveCustomRules(); db.close(); renderCustomRules(); } };
            cr.onerror = function () { db.close(); renderCustomRules(); };
          }
        } catch (e) { renderCustomRules(); }
      };
      req.onerror = function () { renderCustomRules(); };
    } catch (e) { renderCustomRules(); }
  }

  function saveCustomRulesToDb() {
    saveCustomRules();
    if (!window.indexedDB) return;
    try {
      var req = window.indexedDB.open("helio-notifications", 1);
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains("conditions")) db.createObjectStore("conditions", { keyPath: "id" });
      };
      req.onsuccess = function () {
        try {
          var db = req.result;
          if (!db.objectStoreNames.contains("conditions")) { db.close(); return; }
          var tx = db.transaction("conditions", "readwrite");
          var store = tx.objectStore("conditions");
          if (store.clear) store.clear();
          for (var i = 0; i < customRules.length; i++) store.put(customRules[i]);
          tx.oncomplete = function () { db.close(); };
          tx.onerror = function () { try { db.close(); } catch (e2) { void e2; } };
        } catch (e) { void e; }
      };
    } catch (e) { void e; }
  }

  function newRuleId() { return "rule_" + Date.now() + "_" + Math.floor(Math.random() * 100000); }
  function defaultRule() {
    return { id: newRuleId(), name: "", enabled: true,
      pv: { enabled: true, operator: ">", value: 2.5 },
      batterySoc: { enabled: true, operator: "<", value: 100 },
      load: { enabled: false, operator: ">", value: 0 },
      time: { enabled: false, operator: "=", value: "12:00" },
      message: "Solar harvest is high but the battery is not full yet. Avoid heavy loads for now.",
      cooldownMinutes: 10, createdAt: Date.now(), updatedAt: Date.now() };
  }
  function compareNumber(actual, operator, target) {
    if (operator === "=") return Math.abs(actual - target) < 0.05;
    if (operator === "<") return actual < target;
    if (operator === ">") return actual > target;
    return false;
  }
  function templateNumber(value, digits) {
    if (!isFinite(value)) value = 0;
    var fixed = Number(value).toFixed(digits);
    return fixed.replace(/\.0+$/, "").replace(/(\.\d*[1-9])0+$/, "$1").replace(/\.$/, "");
  }
  // Keep presets and dashboard-created alerts readable on the tablet too.
  // Units are spoken automatically, just like in the main dashboard.
  function renderCustomMessage(template, metrics, hour, minute) {
    if (!template) return "";
    var m = metrics || {};
    var battery = Number(m.batteryPower) || 0;
    var grid = Number(m.gridPower) || 0;
    var pv = templateNumber(m.generationPower, 2) + " kilowatts";
    var soc = templateNumber(m.batterySoc, 0) + " percent";
    var batteryKw = templateNumber(Math.abs(battery), 2) + " kilowatts";
    var load = templateNumber(m.loadPower, 2) + " kilowatts";
    var gridKw = templateNumber(Math.abs(grid), 2) + " kilowatts";
    var values = {
      pvKw: pv, pv: pv,
      batterySoc: soc, batteryPercent: soc,
      batteryPowerKw: batteryKw, batteryPower: batteryKw,
      batteryStatus: battery > 0.05 ? "discharging" : battery < -0.05 ? "charging" : "idle",
      loadKw: load, loadPowerKw: load, load: load,
      gridKw: gridKw, gridPowerKw: gridKw, grid: gridKw,
      gridStatus: grid > 0.05 ? "importing from grid" : grid < -0.05 ? "exporting to grid" : "not using grid",
      time: ("0" + Number(hour)).slice(-2) + ":" + ("0" + Number(minute)).slice(-2)
    };
    // Older messages may already include a unit next to the token.
    var cleaned = String(template).replace(/\{([a-zA-Z]+)\}\s*(%|percent\b|kilowatts?\b|kw\b)/gi, function (match, key) {
      return "{" + key + "}";
    });
    return cleaned.replace(/\{([a-zA-Z]+)\}/g, function (match, key) {
      return typeof values[key] === "string" ? values[key] : match;
    });
  }
  function parseTimeMinutes(v) {
    if (!v || v.indexOf(":") === -1) return null;
    var parts = v.split(":");
    var h = Number(parts[0]); var m = Number(parts[1]);
    if (!isFinite(h) || !isFinite(m) || h < 0 || h > 23 || m < 0 || m > 59) return null;
    return h * 60 + m;
  }
  function compareTime(hour, minute, operator, target) {
    var tm = parseTimeMinutes(target); if (tm === null) return false;
    var am = Number(hour) * 60 + Number(minute);
    if (operator === "=") return am === tm;
    if (operator === "<") return am < tm;
    if (operator === ">") return am > tm;
    return false;
  }
  function matchesCustomRule(rule, data) {
    if (!rule || !rule.enabled || !rule.message) return false;
    var hasAny = false;
    if (rule.pv && rule.pv.enabled) { hasAny = true; if (!compareNumber(data.metrics.generationPower, rule.pv.operator, Number(rule.pv.value))) return false; }
    if (rule.batterySoc && rule.batterySoc.enabled) { hasAny = true; if (!compareNumber(data.metrics.batterySoc, rule.batterySoc.operator, Number(rule.batterySoc.value))) return false; }
    if (rule.load && rule.load.enabled) { hasAny = true; if (!compareNumber(data.metrics.loadPower, rule.load.operator, Number(rule.load.value))) return false; }
    if (rule.time && rule.time.enabled) {
      hasAny = true;
      var start = parseTimeMinutes(rule.time.start);
      var end = parseTimeMinutes(rule.time.end);
      if (start !== null && end !== null) {
        var nowMinutes = Number(data.localHour) * 60 + Number(data.localMinute);
        if (start <= end) { if (nowMinutes < start || nowMinutes > end) return false; }
        else if (nowMinutes < start && nowMinutes > end) return false;
      } else if (!compareTime(data.localHour, data.localMinute, rule.time.operator, rule.time.value)) return false;
    }
    return hasAny;
  }
  function ruleSummary(rule) {
    var parts = [];
    if (rule.pv && rule.pv.enabled) parts.push("PV " + rule.pv.operator + " " + rule.pv.value + " kW");
    if (rule.batterySoc && rule.batterySoc.enabled) parts.push("Battery " + rule.batterySoc.operator + " " + rule.batterySoc.value + "%");
    if (rule.load && rule.load.enabled) parts.push("Load " + rule.load.operator + " " + rule.load.value + " kW");
    if (rule.time && rule.time.enabled) parts.push("Time " + rule.time.operator + " " + rule.time.value);
    return parts.length ? parts.join(" · ") : "No active rules";
  }
  function renderCustomRules() {
    var list = $("customRulesList"); if (!list) return;
    clearChildren(list);
    if (!customRules || !customRules.length) {
      var empty = document.createElement("div"); empty.className = "muted"; empty.textContent = "No custom conditions yet."; list.appendChild(empty); return;
    }
    for (var i = 0; i < customRules.length; i++) {
      (function (rule) {
        var item = document.createElement("div"); item.className = "rule-item";
        var top = document.createElement("div"); top.className = "rule-item-top";
        var name = document.createElement("span"); name.className = "rule-item-name"; name.textContent = rule.name || "Untitled condition"; top.appendChild(name);
        var badge = document.createElement("span"); badge.className = "rule-badge" + (rule.enabled ? "" : " off"); badge.textContent = rule.enabled ? "ON" : "OFF"; top.appendChild(badge);
        item.appendChild(top);
        var meta = document.createElement("div"); meta.className = "rule-item-meta"; meta.textContent = ruleSummary(rule) + " · cooldown " + (rule.cooldownMinutes || 10) + " min"; item.appendChild(meta);
        var msg = document.createElement("div"); msg.className = "rule-item-msg"; msg.textContent = rule.message || ""; item.appendChild(msg);
        var actions = document.createElement("div"); actions.className = "rule-item-actions";
        var toggleBtn = document.createElement("button"); toggleBtn.type = "button"; toggleBtn.className = "secondary"; toggleBtn.textContent = rule.enabled ? "Disable" : "Enable";
        toggleBtn.onclick = function () { rule.enabled = !rule.enabled; rule.updatedAt = Date.now(); saveCustomRulesToDb(); renderCustomRules(); }; actions.appendChild(toggleBtn);
        var editBtn = document.createElement("button"); editBtn.type = "button"; editBtn.className = "secondary"; editBtn.textContent = "Edit";
        editBtn.onclick = function () { openRuleEditor(rule); }; actions.appendChild(editBtn);
        var delBtn = document.createElement("button"); delBtn.type = "button"; delBtn.className = "secondary"; delBtn.textContent = "Delete";
        delBtn.onclick = function () { var next = []; for (var j = 0; j < customRules.length; j++) { if (customRules[j].id !== rule.id) next.push(customRules[j]); } customRules = next; saveCustomRulesToDb(); renderCustomRules(); if (editingRuleId === rule.id) closeRuleEditor(); }; actions.appendChild(delBtn);
        item.appendChild(actions); list.appendChild(item);
      }(customRules[i]));
    }
  }
  function openRuleEditor(rule) {
    var editor = $("ruleEditor"); if (!editor) return; editingRuleId = rule.id;
    $("ruleName").value = rule.name || ""; $("ruleEnabled").checked = !!rule.enabled;
    $("rulePvOn").checked = !!(rule.pv && rule.pv.enabled); $("rulePvOp").value = (rule.pv && rule.pv.operator) || ">"; $("rulePvVal").value = String(rule.pv && typeof rule.pv.value === "number" ? rule.pv.value : 2.5);
    $("ruleSocOn").checked = !!(rule.batterySoc && rule.batterySoc.enabled); $("ruleSocOp").value = (rule.batterySoc && rule.batterySoc.operator) || "<"; $("ruleSocVal").value = String(rule.batterySoc && typeof rule.batterySoc.value === "number" ? rule.batterySoc.value : 100);
    $("ruleLoadOn").checked = !!(rule.load && rule.load.enabled); $("ruleLoadOp").value = (rule.load && rule.load.operator) || ">"; $("ruleLoadVal").value = String(rule.load && typeof rule.load.value === "number" ? rule.load.value : 0);
    $("ruleTimeOn").checked = !!(rule.time && rule.time.enabled); $("ruleTimeOp").value = (rule.time && rule.time.operator) || "="; $("ruleTimeVal").value = (rule.time && rule.time.value) || "12:00";
    $("ruleMessage").value = rule.message || ""; $("ruleCooldown").value = String(rule.cooldownMinutes || 10);
    editor.style.display = "block";
  }
  function closeRuleEditor() { var editor = $("ruleEditor"); if (editor) editor.style.display = "none"; editingRuleId = null; }
  function readRuleEditor() {
    var id = editingRuleId || newRuleId(); var existing = null;
    for (var i = 0; i < customRules.length; i++) { if (customRules[i].id === id) { existing = customRules[i]; break; } }
    return { id: id, name: $("ruleName").value || "", enabled: !!$("ruleEnabled").checked,
      pv: { enabled: !!$("rulePvOn").checked, operator: $("rulePvOp").value, value: Number($("rulePvVal").value) },
      batterySoc: { enabled: !!$("ruleSocOn").checked, operator: $("ruleSocOp").value, value: Number($("ruleSocVal").value) },
      load: { enabled: !!$("ruleLoadOn").checked, operator: $("ruleLoadOp").value, value: Number($("ruleLoadVal").value) },
      time: { enabled: !!$("ruleTimeOn").checked, operator: $("ruleTimeOp").value, value: $("ruleTimeVal").value || "12:00" },
      message: $("ruleMessage").value || "", cooldownMinutes: Math.max(1, Number($("ruleCooldown").value) || 10),
      createdAt: existing ? existing.createdAt : Date.now(), updatedAt: Date.now() };
  }
  function saveRuleFromEditor() {
    var rule = readRuleEditor();
    if (!rule.message) { showBanner("Please enter a voice message for the condition.", true); return; }
    var next = []; var found = false;
    for (var i = 0; i < customRules.length; i++) { if (customRules[i].id === rule.id) { next.push(rule); found = true; } else next.push(customRules[i]); }
    if (!found) next.push(rule);
    customRules = next; saveCustomRulesToDb(); renderCustomRules(); closeRuleEditor(); showBanner("Condition saved on this device.", false);
  }
  function runCustomRuleChecks(data) {
    if (!customRules || !customRules.length) return;
    for (var i = 0; i < customRules.length; i++) {
      var rule = customRules[i];
      if (!matchesCustomRule(rule, data)) continue;
      var id = "custom:" + rule.id;
      var cooldown = Math.max(1, Number(rule.cooldownMinutes) || 10) * 60000;
      if (canAnnounce(id, cooldown)) {
        var message = renderCustomMessage(rule.message, data.metrics, data.localHour, data.localMinute);
        announce({ id: id, message: message, urgent: false }, false);
        return;
      }
    }
  }
  function runChecks(data) {
    var now = Date.now();
    if (now - checkTimes.custom >= 30000) {
      checkTimes.custom = now;
      runCustomRuleChecks(data);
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

    var addRuleBtn = $("addRuleBtn");
    if (addRuleBtn) addRuleBtn.onclick = function () { openRuleEditor(defaultRule()); };
    var ruleSaveBtn = $("ruleSaveBtn");
    if (ruleSaveBtn) ruleSaveBtn.onclick = function () { saveRuleFromEditor(); };
    var ruleCancelBtn = $("ruleCancelBtn");
    if (ruleCancelBtn) ruleCancelBtn.onclick = function () { closeRuleEditor(); };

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
    loadCustomRulesFromDb();
    poll();
    schedulePolling();
  }

  if (page === "login") initLogin();
  if (page === "dashboard") initDashboard();
}());
