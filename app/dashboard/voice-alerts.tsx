"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import { AlertIcon, CloseIcon } from "@/components/icons";
import {
  ensurePresetConditions,
  matchesCondition,
  renderConditionMessage,
  type ConditionTelemetry,
  type NotificationCondition,
} from "@/lib/notification-conditions";
import {
  loadVoicePreference,
  pickFallbackLang,
  resolveVoice,
  saveVoicePreference,
  voicePreferenceLabel,
  type VoicePreference,
} from "@/lib/voice-settings";
import { NotificationConditionsPanel } from "./notification-conditions";

const CHIME_LEAD_MS = 450;
const CUSTOM_CHECK_MS = 30 * 1000;
const VOICE_ENABLED_KEY = "helio-voice-enabled";

type ChimeKind = "lead" | "warning";


function subscribeToBrowserCapability() {
  return () => {};
}

function getBrowserCapability() {
  return (
    typeof window !== "undefined" &&
    "speechSynthesis" in window &&
    ("AudioContext" in window || "webkitAudioContext" in window)
  );
}

function getServerCapability() {
  return false;
}

function getAvailableVoices(): SpeechSynthesisVoice[] {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return [];
  return window.speechSynthesis.getVoices().slice();
}

function speak(
  message: string,
  urgent: boolean,
  pref: VoicePreference,
  onEnd?: () => void,
) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;

  const synth = window.speechSynthesis;
  // Chrome can leave speechSynthesis paused/stuck after sleep or backgrounding.
  try {
    if (synth.paused) synth.resume();
  } catch {
    // ignore
  }

  if (synth.speaking) {
    if (urgent) {
      try {
        synth.cancel();
      } catch {
        // ignore
      }
    } else {
      // If it's been stuck "speaking" with no real progress, force-reset.
      // (Common after sleep/wake.) We detect this by checking pending/paused state.
      try {
        if (synth.paused || (!synth.pending && synth.speaking)) {
          synth.cancel();
        } else {
          return;
        }
      } catch {
        return;
      }
    }
  }

  const utterance = new SpeechSynthesisUtterance(message);
  const voice = resolveVoice(getAvailableVoices(), pref);
  if (voice) {
    utterance.voice = voice;
    utterance.lang = voice.lang;
  } else {
    utterance.lang = pickFallbackLang(pref, voice);
  }

  // Calm, clear delivery. Filipino voices can vary, so keep pitch neutral-ish.
  const isFilipino = (voice?.lang || utterance.lang || "").toLowerCase().startsWith("fil") ||
    (voice?.lang || utterance.lang || "").toLowerCase().startsWith("tl");
  utterance.rate = isFilipino ? 0.9 : 0.85;
  utterance.pitch = isFilipino ? 1.0 : 1.05;
  utterance.volume = urgent ? 0.95 : 0.72;
  utterance.onend = onEnd ?? null;
  utterance.onerror = onEnd ?? null;
  synth.speak(utterance);
  // Some browsers need an explicit resume after speak() post-wake.
  try {
    if (synth.paused) synth.resume();
  } catch {
    // ignore
  }
}

function playChime(
  context: AudioContext | null,
  kind: ChimeKind,
  urgent: boolean,
) {
  if (!context) return;
  if (context.state === "suspended") {
    void context.resume().catch(() => undefined);
  }

  const now = context.currentTime;
  const peak = kind === "warning" ? (urgent ? 0.2 : 0.12) : urgent ? 0.16 : 0.1;
  const notes =
    kind === "lead"
      ? [
          { frequency: 660, start: 0, duration: 0.26 },
          { frequency: 880, start: 0.17, duration: 0.32 },
        ]
      : [
          { frequency: 523.25, start: 0, duration: 0.28 },
          { frequency: 440, start: 0.24, duration: 0.28 },
          { frequency: 523.25, start: 0.48, duration: 0.42 },
        ];

  for (const note of notes) {
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    const start = now + note.start;
    const end = start + note.duration;

    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(note.frequency, start);
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(peak, start + 0.02);
    envelope.gain.exponentialRampToValueAtTime(0.0001, end);

    oscillator.connect(envelope);
    envelope.connect(context.destination);
    oscillator.start(start);
    oscillator.stop(end + 0.02);
  }
}

function closeAudioContext(context: AudioContext | null) {
  if (!context || context.state === "closed") return;
  void context.close().catch(() => undefined);
}

type VoiceAlertsProps = {
  batterySoc: number;
  batteryPower: number;
  generationPower: number;
  loadPower: number;
  gridPower: number;
  timeZone: string;
  promptAfterLogin?: boolean;
};

export function VoiceAlerts({
  batterySoc,
  batteryPower,
  generationPower,
  loadPower,
  gridPower,
  timeZone,
  promptAfterLogin = false,
}: VoiceAlertsProps) {
  const browserSupported = useSyncExternalStore(
    subscribeToBrowserCapability,
    getBrowserCapability,
    getServerCapability,
  );
  const [mounted, setMounted] = useState(false);
  const supported = mounted && browserSupported;
  const [enabled, setEnabled] = useState(false);
  const [promptOpen, setPromptOpen] = useState(false);
  const [promptDismissed, setPromptDismissed] = useState(false);
  const [resumePromptOpen, setResumePromptOpen] = useState(false);
  const [conditionsOpen, setConditionsOpen] = useState(false);
  const [customConditions, setCustomConditions] = useState<NotificationCondition[]>([]);
  const [voicePref, setVoicePref] = useState<VoicePreference>({ kind: "auto" });
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);

  const telemetryRef = useRef({
    batterySoc,
    batteryPower,
    generationPower,
    loadPower,
    gridPower,
  });
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioUnlockedRef = useRef(false);
  const lastCustomAnnouncedRef = useRef<Record<string, number>>({});
  const pendingConditionRef = useRef<{ condition: NotificationCondition; message: string } | null>(null);
  const chimeTimerRef = useRef<number | null>(null);
  const promptEnableRef = useRef<HTMLButtonElement>(null);
  const customConditionsRef = useRef<NotificationCondition[]>([]);
  const voicePrefRef = useRef<VoicePreference>({ kind: "auto" });
  const runCustomChecksRef = useRef<() => void>(() => {});

  useEffect(() => {
    customConditionsRef.current = customConditions;
  }, [customConditions]);

  useEffect(() => {
    voicePrefRef.current = voicePref;
  }, [voicePref]);

  // Restore the user's voice preference on this device. Audio may remain
  // blocked until the next user gesture/browser restart; show a resume prompt.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- restore persisted client-only state after mount
    setMounted(true);
    try {
      if (window.localStorage.getItem(VOICE_ENABLED_KEY) === "1") {
        setEnabled(true);
        setResumePromptOpen(true);
      }
    } catch {
      // ignore
    }
    setVoicePref(loadVoicePreference());
  }, []);

  // Load available speech synthesis voices (browsers populate them async).
  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const synth = window.speechSynthesis;
    const refresh = () => setVoices(synth.getVoices().slice());
    refresh();
    synth.addEventListener?.("voiceschanged", refresh);
    // Some browsers don't fire voiceschanged reliably; poll briefly.
    const timers = [250, 1000, 2500].map((ms) => window.setTimeout(refresh, ms));
    return () => {
      synth.removeEventListener?.("voiceschanged", refresh);
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, []);

  useEffect(() => {
    if (!enabled) {
      audioUnlockedRef.current = false;
      pendingConditionRef.current = null;
      return;
    }

    function ensureAudioContext() {
      const existing = audioContextRef.current;
      if (existing && existing.state !== "closed") return existing;
      const audioWindow = window as Window & { webkitAudioContext?: typeof AudioContext };
      const Ctx = window.AudioContext ?? audioWindow.webkitAudioContext;
      if (!Ctx) return null;
      try {
        const ctx = new Ctx();
        audioContextRef.current = ctx;
        return ctx;
      } catch {
        return null;
      }
    }

    async function unlock(fromGesture = false) {
      const ctx = ensureAudioContext();
      if (ctx && ctx.state === "suspended") {
        try {
          await ctx.resume();
        } catch {
          // ignore
        }
      }

      // Recover a stuck speechSynthesis after wake/backgrounding.
      try {
        const synth = window.speechSynthesis;
        if (synth.paused) synth.resume();
      } catch {
        // ignore
      }

      // A user gesture is the reliable way to unlock audio after a browser restart.
      if (fromGesture) {
        audioUnlockedRef.current = true;
        const pending = pendingConditionRef.current;
        if (pending) {
          pendingConditionRef.current = null;
          playChime(audioContextRef.current, "lead", false);
          // Speak directly in the gesture handler for better browser compatibility.
          speak(pending.message, false, voicePrefRef.current);
        } else {
          // Re-run checks in case a time window just started while locked.
          runCustomChecksRef.current();
        }
      }
    }

    // Try immediately (may only succeed if browser still considers it allowed).
    void unlock(false);

    const onGesture = () => {
      void unlock(true);
    };
    window.addEventListener("pointerdown", onGesture, true);
    window.addEventListener("keydown", onGesture, true);
    window.addEventListener("touchstart", onGesture, true);
    return () => {
      window.removeEventListener("pointerdown", onGesture, true);
      window.removeEventListener("keydown", onGesture, true);
      window.removeEventListener("touchstart", onGesture, true);
    };
  }, [enabled]);

  useEffect(() => {
    telemetryRef.current = {
      batterySoc,
      batteryPower,
      generationPower,
      loadPower,
      gridPower,
    };
    // Re-evaluate conditions when fresh telemetry arrives (including background refreshes).
    if (enabled) runCustomChecksRef.current();
  }, [batterySoc, batteryPower, generationPower, loadPower, gridPower, enabled]);

  useEffect(() => {
    let cancelled = false;
    void ensurePresetConditions().then((items) => {
      if (!cancelled) {
        setCustomConditions(items);
        customConditionsRef.current = items;
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const dismissPrompt = useCallback(() => {
    setPromptOpen(false);
    setPromptDismissed(true);
  }, []);

  useEffect(() => {
    if (!promptAfterLogin || !supported || enabled || promptDismissed) return;

    // Delay one tick so the dashboard renders first, then keep refreshes quiet.
    const timer = window.setTimeout(() => {
      setPromptOpen(true);
      window.history.replaceState(null, "", window.location.pathname);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [promptAfterLogin, supported, enabled, promptDismissed]);

  useEffect(() => {
    if (!promptOpen) return;

    promptEnableRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") dismissPrompt();
    }

    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [promptOpen, dismissPrompt]);

  useEffect(() => {
    return () => {
      if (chimeTimerRef.current !== null) {
        window.clearTimeout(chimeTimerRef.current);
      }
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
      closeAudioContext(audioContextRef.current);
      audioContextRef.current = null;
    };
  }, []);

  const announceCustom = useCallback((condition: NotificationCondition, telemetry: {
    generationPower: number;
    batterySoc: number;
    loadPower: number;
    batteryPower: number;
    gridPower: number;
    localHour: number;
    localMinute: number;
  }) => {
    const message = renderConditionMessage(condition.message, telemetry);

    // Mark as announced to avoid repeating every 30s while the condition stays true.
    // If audio is still locked by the browser (common after restart), we keep a pending
    // alert and speak it on the next user gesture.
    lastCustomAnnouncedRef.current[condition.id] = Date.now();

    if (!audioUnlockedRef.current) {
      pendingConditionRef.current = { condition, message };
      return;
    }

    pendingConditionRef.current = null;

    // In background tabs, timers/audio can be throttled; speak directly so the
    // alert is not lost. When visible, keep the gentle chime-then-voice cue.
    const hidden = document.visibilityState === "hidden";
    if (!hidden) {
      playChime(audioContextRef.current, "lead", false);
    }

    if (chimeTimerRef.current !== null) {
      window.clearTimeout(chimeTimerRef.current);
      chimeTimerRef.current = null;
    }

    if (hidden) {
      speak(message, false, voicePrefRef.current);
      return;
    }

    chimeTimerRef.current = window.setTimeout(() => {
      chimeTimerRef.current = null;
      speak(message, false, voicePrefRef.current);
    }, CHIME_LEAD_MS);
  }, []);

  useEffect(() => {
    if (!enabled) return;

    const runCustomChecks = () => {
      // Recover speech engine after sleep/wake or background throttling.
      try {
        const synth = window.speechSynthesis;
        if (synth.paused) synth.resume();
      } catch {
        // ignore
      }
      // Recreate/resume audio context if the browser suspended/closed it.
      try {
        const ctx = audioContextRef.current;
        if (ctx && ctx.state === "suspended") void ctx.resume().catch(() => undefined);
      } catch {
        // ignore
      }

      const now = new Date();
      const telemetry = {
        generationPower: telemetryRef.current.generationPower,
        batterySoc: telemetryRef.current.batterySoc,
        loadPower: telemetryRef.current.loadPower,
        batteryPower: telemetryRef.current.batteryPower,
        gridPower: telemetryRef.current.gridPower,
        localHour: now.getHours(),
        localMinute: now.getMinutes(),
      };

      for (const condition of customConditionsRef.current) {
        if (!matchesCondition(condition, telemetry)) continue;
        const cooldownMs = Math.max(1, condition.cooldownMinutes) * 60 * 1000;
        const last = lastCustomAnnouncedRef.current[condition.id] ?? 0;
        if (Date.now() - last < cooldownMs) continue;
        announceCustom(condition, telemetry);
        // Announce at most one custom condition per check to avoid overlap.
        break;
      }
    };
    runCustomChecksRef.current = runCustomChecks;

    const customTimer = window.setInterval(runCustomChecks, CUSTOM_CHECK_MS);
    const onVisible = () => {
      // When returning to the tab, catch up on any conditions that started
      // while hidden (and nudge speech/audio back to life).
      if (document.visibilityState === "visible") runCustomChecks();
    };
    const onFocus = () => runCustomChecks();
    const onWake = () => {
      // After sleep/wake some browsers need a nudge.
      try {
        const synth = window.speechSynthesis;
        if (synth.paused) synth.resume();
        // If it's stuck "speaking" after wake, clear it so new alerts can play.
        if (synth.speaking && !synth.pending) synth.cancel();
      } catch {
        // ignore
      }
      runCustomChecks();
    };

    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onFocus);
    window.addEventListener("pageshow", onWake);
    window.addEventListener("online", onWake);
    runCustomChecks();

    return () => {
      runCustomChecksRef.current = () => {};
      window.clearInterval(customTimer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("pageshow", onWake);
      window.removeEventListener("online", onWake);
    };
  }, [enabled, announceCustom]);

  async function enable() {
    const audioWindow = window as Window & {
      webkitAudioContext?: typeof AudioContext;
    };
    const AudioContextConstructor =
      window.AudioContext ?? audioWindow.webkitAudioContext;

    if (AudioContextConstructor) {
      try {
        const context = new AudioContextConstructor();
        audioContextRef.current = context;
        await context.resume();
      } catch {
        // Speech can still work if the browser blocks the chime context.
      }
    }

    // Prime the voice list so the first real warning uses the selected voice.
    window.speechSynthesis.getVoices();
    setEnabled(true);
    audioUnlockedRef.current = true;
    pendingConditionRef.current = null;
    try {
      window.localStorage.setItem(VOICE_ENABLED_KEY, "1");
    } catch {
      // ignore
    }
    playChime(audioContextRef.current, "lead", false);

    if (chimeTimerRef.current !== null) {
      window.clearTimeout(chimeTimerRef.current);
    }
    chimeTimerRef.current = window.setTimeout(() => {
      chimeTimerRef.current = null;
      speak("Voice alerts enabled.", false, voicePrefRef.current);
    }, CHIME_LEAD_MS);
  }

  function disable() {
    setEnabled(false);
    audioUnlockedRef.current = false;
    pendingConditionRef.current = null;
    try {
      window.localStorage.setItem(VOICE_ENABLED_KEY, "0");
    } catch {
      // ignore
    }
    if (chimeTimerRef.current !== null) {
      window.clearTimeout(chimeTimerRef.current);
      chimeTimerRef.current = null;
    }
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    closeAudioContext(audioContextRef.current);
    audioContextRef.current = null;
  }

  function handleVoiceChange(value: string) {
    let next: VoicePreference;
    if (value === "auto") next = { kind: "auto" };
    else if (value === "filipino") next = { kind: "filipino" };
    else if (value.startsWith("idx:")) {
      const idx = Number(value.slice(4));
      const v = Number.isFinite(idx) ? voices[idx] : undefined;
      next = v
        ? { kind: "voice", voiceURI: v.voiceURI, name: v.name, lang: v.lang }
        : { kind: "auto" };
    } else {
      const v = voices.find((voice) => voice.voiceURI === value);
      next = v
        ? { kind: "voice", voiceURI: v.voiceURI, name: v.name, lang: v.lang }
        : { kind: "auto" };
    }
    setVoicePref(next);
    voicePrefRef.current = next;
    saveVoicePreference(next);
    // Quick preview when voice alerts are already enabled.
    if (enabled) {
      speak("This is the selected voice.", false, next);
    }
  }

  const filipinoAvailable = voices.some((v) => {
    const lang = (v.lang || "").toLowerCase().replace(/_/g, "-");
    const name = (v.name || "").toLowerCase();
    return (
      lang === "fil" || lang.startsWith("fil-") ||
      lang === "tl" || lang.startsWith("tl-") ||
      name.includes("filipino") || name.includes("tagalog") || name.includes("pilipino")
    );
  });

  const selectedVoiceValue = (() => {
    if (voicePref.kind !== "voice") return voicePref.kind;
    const byUri = voices.findIndex((v) => v.voiceURI && v.voiceURI === voicePref.voiceURI);
    if (byUri >= 0) return `idx:${byUri}`;
    const byNameLang = voices.findIndex((v) => v.name === voicePref.name && v.lang === voicePref.lang);
    if (byNameLang >= 0) return `idx:${byNameLang}`;
    return "auto";
  })();

  async function reactivateAfterRestart() {
    const audioWindow = window as Window & { webkitAudioContext?: typeof AudioContext };
    const AudioContextConstructor = window.AudioContext ?? audioWindow.webkitAudioContext;
    if (AudioContextConstructor) {
      try {
        const existing = audioContextRef.current;
        const ctx = existing && existing.state !== "closed" ? existing : new AudioContextConstructor();
        audioContextRef.current = ctx;
        if (ctx.state === "suspended") await ctx.resume();
      } catch {
        // ignore
      }
    }
    audioUnlockedRef.current = true;
    pendingConditionRef.current = null;
    playChime(audioContextRef.current, "lead", false);
    if (chimeTimerRef.current !== null) window.clearTimeout(chimeTimerRef.current);
    chimeTimerRef.current = window.setTimeout(() => {
      chimeTimerRef.current = null;
      speak("Voice alerts are active.", false, voicePrefRef.current);
    }, CHIME_LEAD_MS);
    setResumePromptOpen(false);
    // Re-check conditions now that audio is unlocked.
    runCustomChecksRef.current();
  }

  if (!supported) return null;

  const now = new Date();
  const previewTelemetry: ConditionTelemetry = {
    batterySoc,
    batteryPower,
    generationPower,
    loadPower,
    gridPower,
    localHour: now.getHours(),
    localMinute: now.getMinutes(),
  };

  return (
    <>
      <button
        type="button"
        data-tour="voice"
        onClick={enabled ? disable : enable}
        aria-pressed={enabled}
        title={
          enabled
            ? "Voice alerts are on. Click to mute."
            : "Turn on calm voice warnings for solar alerts."
        }
        className={`pill shrink-0 transition-colors ${
          enabled
            ? "border-solar-mint/40 bg-solar-mint/10 text-solar-mint"
            : "hover:border-solar-gold/40 hover:text-solar-gold"
        }`}
      >
        <AlertIcon className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">
          {enabled ? "Voice on" : "Enable voice"}
        </span>
        <span className="sm:hidden">{enabled ? "Voice on" : "Voice"}</span>
      </button>
      <label
        className="pill hidden max-w-[240px] items-center gap-2 min-[1440px]:inline-flex"
        title="Choose the voice used for spoken alerts"
      >
        <span className="text-solar-muted">Voice</span>
        <select
          value={selectedVoiceValue}
          onChange={(e) => handleVoiceChange(e.target.value)}
          className="max-w-[170px] bg-transparent text-white outline-none [&_option]:bg-[#081423] [&_option]:text-white"
          aria-label="Voice selection"
        >
          <option value="auto">Auto (English)</option>
          <option value="filipino">
            Filipino / Tagalog {filipinoAvailable ? "" : "(if available)"}
          </option>
          {voices.length > 0 ? (
            <optgroup label="Installed voices">
              {voices.map((v, i) => {
                const value = `idx:${i}`;
                return (
                  <option key={`${i}-${v.voiceURI || v.name}-${v.lang}`} value={value}>
                    {v.name} ({v.lang}){v.localService ? "" : " · network"}
                  </option>
                );
              })}
            </optgroup>
          ) : null}
        </select>
      </label>

      <button
        type="button"
        data-tour="rules"
        onClick={() => setConditionsOpen(true)}
        title="Create custom voice notification conditions"
        className="pill shrink-0 transition-colors hover:border-solar-cyan/40 hover:text-solar-cyan"
      >
        <span className="hidden lg:inline">Conditions</span>
        <span className="lg:hidden">Rules</span>
        {customConditions.length > 0 ? (
          <span className="ml-1 rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] text-solar-muted">
            {customConditions.length}
          </span>
        ) : null}
      </button>

      <NotificationConditionsPanel
        open={conditionsOpen}
        onClose={() => setConditionsOpen(false)}
        previewTelemetry={previewTelemetry}
        onChanged={(items) => {
          setCustomConditions(items);
          customConditionsRef.current = items;
        }}
      />

      {promptOpen && typeof document !== "undefined"
        ? createPortal(
            <div className="fixed inset-0 z-[1000] overflow-y-auto bg-[#030912]/75 p-5 backdrop-blur-md">
              <div
                className="flex min-h-full items-center justify-center py-6"
                onMouseDown={(event) => {
                  if (event.target === event.currentTarget) dismissPrompt();
                }}
              >
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="voice-prompt-title"
                  aria-describedby="voice-prompt-description"
                  className="panel rise-in relative my-auto w-full max-w-xl p-7 text-center sm:p-9"
                >
            <button
              type="button"
              onClick={dismissPrompt}
              aria-label="Close voice alert reminder"
              className="absolute top-4 right-4 rounded-full p-2 text-solar-muted transition-colors hover:bg-white/5 hover:text-white"
            >
              <CloseIcon className="h-5 w-5" />
            </button>

            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-solar-gold/15 text-solar-gold">
              <AlertIcon className="h-7 w-7" />
            </div>
            <h2
              id="voice-prompt-title"
              className="mt-5 text-2xl font-bold text-white sm:text-3xl"
            >
              Turn on voice alerts?
            </h2>
            <p
              id="voice-prompt-description"
              className="mt-3 text-base leading-relaxed text-solar-muted sm:text-lg"
            >
              Voice alerts are currently off. Turn them on to hear calm spoken
              warnings about low solar harvest and heavy battery loads.
            </p>

            <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:justify-center">
              <button
                ref={promptEnableRef}
                type="button"
                onClick={() => {
                  void enable();
                  dismissPrompt();
                }}
                className="primary-button h-12 px-6 text-base sm:text-lg"
              >
                <AlertIcon className="h-5 w-5" />
                Enable voice alerts
              </button>
              <button
                type="button"
                onClick={dismissPrompt}
                className="pill h-12 justify-center px-6 text-base transition-colors hover:border-solar-cyan/40 hover:text-solar-cyan sm:text-lg"
              >
                Maybe later
              </button>
            </div>
            <p className="mt-5 text-sm text-solar-muted/70">
              You can change this anytime with the Voice button in the top bar.
            </p>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}

      {resumePromptOpen && enabled && typeof document !== "undefined"
        ? createPortal(
            <div className="fixed inset-0 z-[1000] overflow-y-auto bg-[#030912]/75 p-5 backdrop-blur-md">
              <div className="flex min-h-full items-center justify-center py-6">
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="voice-resume-title"
                  aria-describedby="voice-resume-desc"
                  className="panel rise-in relative my-auto w-full max-w-md p-7 text-center sm:p-8"
                >
                  <button
                    type="button"
                    onClick={() => setResumePromptOpen(false)}
                    aria-label="Close"
                    className="absolute top-4 right-4 rounded-full p-2 text-solar-muted transition-colors hover:bg-white/5 hover:text-white"
                  >
                    <CloseIcon className="h-5 w-5" />
                  </button>
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-solar-mint/15 text-solar-mint">
                    <AlertIcon className="h-7 w-7" />
                  </div>
                  <h2 id="voice-resume-title" className="mt-5 text-xl font-bold text-white sm:text-2xl">
                    Resume voice alerts
                  </h2>
                  <p id="voice-resume-desc" className="mt-3 text-sm leading-relaxed text-solar-muted">
                    Voice alerts are turned on, but your browser needs one tap after a refresh/restart before sound can play. Tap below to reactivate.
                  </p>
                  <div className="mt-6 flex flex-col gap-3">
                    <button
                      type="button"
                      onClick={() => void reactivateAfterRestart()}
                      className="primary-button h-12 w-full text-sm"
                    >
                      <AlertIcon className="h-5 w-5" />
                      Reactivate voice alerts
                    </button>
                    <button
                      type="button"
                      onClick={() => setResumePromptOpen(false)}
                      className="pill h-10 w-full justify-center text-sm"
                    >
                      Later
                    </button>
                  </div>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
