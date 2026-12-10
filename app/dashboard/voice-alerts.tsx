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
  loadConditions,
  matchesCondition,
  renderConditionMessage,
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
  if (synth.speaking && !urgent) return;
  if (urgent) synth.cancel();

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
  const supported = useSyncExternalStore(
    subscribeToBrowserCapability,
    getBrowserCapability,
    getServerCapability,
  );
  const [enabled, setEnabled] = useState(false);
  const [promptOpen, setPromptOpen] = useState(false);
  const [promptDismissed, setPromptDismissed] = useState(false);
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
  const lastCustomAnnouncedRef = useRef<Record<string, number>>({});
  const chimeTimerRef = useRef<number | null>(null);
  const promptEnableRef = useRef<HTMLButtonElement>(null);
  const customConditionsRef = useRef<NotificationCondition[]>([]);
  const voicePrefRef = useRef<VoicePreference>({ kind: "auto" });

  useEffect(() => {
    customConditionsRef.current = customConditions;
  }, [customConditions]);

  useEffect(() => {
    voicePrefRef.current = voicePref;
  }, [voicePref]);

  // Restore the user's voice preference on this device. Audio may remain
  // blocked until the next user gesture; we unlock on first interaction.
  useEffect(() => {
    try {
      if (window.localStorage.getItem(VOICE_ENABLED_KEY) === "1") {
        setEnabled(true);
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
    if (!enabled || audioContextRef.current) return;
    function unlock() {
      if (audioContextRef.current) return;
      const audioWindow = window as Window & { webkitAudioContext?: typeof AudioContext };
      const Ctx = window.AudioContext ?? audioWindow.webkitAudioContext;
      if (!Ctx) return;
      try {
        const ctx = new Ctx();
        audioContextRef.current = ctx;
        void ctx.resume().catch(() => undefined);
      } catch {
        // ignore
      }
      window.removeEventListener("pointerdown", unlock, true);
      window.removeEventListener("keydown", unlock, true);
      window.removeEventListener("touchstart", unlock, true);
    }
    window.addEventListener("pointerdown", unlock, true);
    window.addEventListener("keydown", unlock, true);
    window.addEventListener("touchstart", unlock, true);
    return () => {
      window.removeEventListener("pointerdown", unlock, true);
      window.removeEventListener("keydown", unlock, true);
      window.removeEventListener("touchstart", unlock, true);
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
  }, [batterySoc, batteryPower, generationPower, loadPower, gridPower]);

  useEffect(() => {
    let cancelled = false;
    void loadConditions().then((items) => {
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
    playChime(audioContextRef.current, "lead", false);
    lastCustomAnnouncedRef.current[condition.id] = Date.now();

    if (chimeTimerRef.current !== null) {
      window.clearTimeout(chimeTimerRef.current);
    }

    const message = renderConditionMessage(condition.message, telemetry);

    chimeTimerRef.current = window.setTimeout(() => {
      chimeTimerRef.current = null;
      speak(message, false, voicePrefRef.current);
    }, CHIME_LEAD_MS);
  }, []);

  useEffect(() => {
    if (!enabled) return;

    const runCustomChecks = () => {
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

    const customTimer = window.setInterval(runCustomChecks, CUSTOM_CHECK_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") runCustomChecks();
    };
    document.addEventListener("visibilitychange", onVisible);
    runCustomChecks();

    return () => {
      window.clearInterval(customTimer);
      document.removeEventListener("visibilitychange", onVisible);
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

  if (!supported) return null;

  return (
    <>
      <button
        type="button"
        onClick={enabled ? disable : enable}
        aria-pressed={enabled}
        title={
          enabled
            ? "Voice alerts are on. Click to mute."
            : "Turn on calm voice warnings for solar alerts."
        }
        className={`pill transition-colors ${
          enabled
            ? "border-solar-mint/40 bg-solar-mint/10 text-solar-mint"
            : "hover:border-solar-gold/40 hover:text-solar-gold"
        }`}
      >
        <AlertIcon className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">
          {enabled ? "Voice on" : "Enable voice"}
        </span>
      </button>
      <label
        className="pill inline-flex max-w-[220px] items-center gap-2"
        title="Choose the voice used for spoken alerts"
      >
        <span className="hidden text-solar-muted sm:inline">Voice</span>
        <select
          value={selectedVoiceValue}
          onChange={(e) => handleVoiceChange(e.target.value)}
          className="max-w-[150px] bg-transparent text-white outline-none sm:max-w-[170px] [&_option]:bg-[#081423] [&_option]:text-white"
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
        onClick={() => setConditionsOpen(true)}
        title="Create custom voice notification conditions"
        className="pill transition-colors hover:border-solar-cyan/40 hover:text-solar-cyan"
      >
        <span className="hidden sm:inline">Conditions</span>
        <span className="sm:hidden">Rules</span>
        {customConditions.length > 0 ? (
          <span className="ml-1 rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] text-solar-muted">
            {customConditions.length}
          </span>
        ) : null}
      </button>

      <NotificationConditionsPanel
        open={conditionsOpen}
        onClose={() => setConditionsOpen(false)}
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
    </>
  );
}
