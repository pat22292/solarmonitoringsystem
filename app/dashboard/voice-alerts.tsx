"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { AlertIcon, CloseIcon } from "@/components/icons";
import {
  evaluatePeriodicAlerts,
  evaluateThreePmAlert,
  type SolarTelemetry,
  type VoiceAlert,
  type VoiceAlertId,
} from "@/lib/voice-alerts";

const TWO_MINUTE_MS = 2 * 60 * 1000;
const TEN_MINUTE_MS = 10 * 60 * 1000;
const THREE_PM_POLL_MS = 30 * 1000;
const CHIME_LEAD_MS = 450;

type ChimeKind = "lead" | "warning";

type ZonedTime = {
  year: string;
  month: string;
  day: string;
  hour: number;
  minute: number;
};

function zonedTime(date: Date, timeZone: string): ZonedTime {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(date);
    const part = (type: string) =>
      parts.find((item) => item.type === type)?.value ?? "";
    return {
      year: part("year"),
      month: part("month"),
      day: part("day"),
      hour: Number(part("hour")),
      minute: Number(part("minute")),
    };
  } catch {
    // An invalid configured zone should not silence the 3 PM check.
    return {
      year: String(date.getFullYear()),
      month: String(date.getMonth() + 1).padStart(2, "0"),
      day: String(date.getDate()).padStart(2, "0"),
      hour: date.getHours(),
      minute: date.getMinutes(),
    };
  }
}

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

function pickFemaleVoice(): SpeechSynthesisVoice | undefined {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return undefined;
  }

  const english = window.speechSynthesis
    .getVoices()
    .filter((voice) => voice.lang.toLowerCase().startsWith("en"));

  const preferredNames = [
    /female/i,
    /samantha/i,
    /zira/i,
    /google us english/i,
    /microsoft aria/i,
    /microsoft jenny/i,
    /karen/i,
    /moira/i,
    /tessa/i,
    /victoria/i,
    /serena/i,
    /nora/i,
    /ava/i,
  ];

  for (const pattern of preferredNames) {
    const match = english.find((voice) => pattern.test(voice.name));
    if (match) return match;
  }

  return english.find((voice) => voice.localService) ?? english[0];
}

function speak(message: string, urgent: boolean, onEnd?: () => void) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;

  const synth = window.speechSynthesis;
  if (synth.speaking && !urgent) return;
  if (urgent) synth.cancel();

  const utterance = new SpeechSynthesisUtterance(message);
  const voice = pickFemaleVoice();
  if (voice) {
    utterance.voice = voice;
    utterance.lang = voice.lang;
  } else {
    utterance.lang = "en-US";
  }

  // Slightly slower and higher-pitched reads as a calm, female voice.
  utterance.rate = 0.85;
  utterance.pitch = 1.05;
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

type VoiceAlertsProps = SolarTelemetry & {
  timeZone: string;
  promptAfterLogin?: boolean;
};

export function VoiceAlerts({
  batterySoc,
  batteryPower,
  generationPower,
  loadPower,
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

  const telemetryRef = useRef<SolarTelemetry>({
    batterySoc,
    batteryPower,
    generationPower,
    loadPower,
  });
  const audioContextRef = useRef<AudioContext | null>(null);
  const lastAnnouncedRef = useRef<Partial<Record<VoiceAlertId, number>>>({});
  const lastThreePmDateRef = useRef<string | null>(null);
  const chimeTimerRef = useRef<number | null>(null);
  const promptEnableRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    telemetryRef.current = {
      batterySoc,
      batteryPower,
      generationPower,
      loadPower,
    };
  }, [batterySoc, batteryPower, generationPower, loadPower]);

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

  const announce = useCallback((alert: VoiceAlert) => {
    playChime(audioContextRef.current, "lead", alert.urgent);
    lastAnnouncedRef.current[alert.id] = Date.now();

    if (chimeTimerRef.current !== null) {
      window.clearTimeout(chimeTimerRef.current);
    }

    chimeTimerRef.current = window.setTimeout(() => {
      chimeTimerRef.current = null;
      speak(
        alert.message,
        alert.urgent,
        alert.urgent
          ? () => playChime(audioContextRef.current, "warning", true)
          : undefined,
      );
    }, CHIME_LEAD_MS);
  }, []);

  useEffect(() => {
    if (!enabled) return;

    const canAnnounce = (id: VoiceAlertId, cooldownMs: number) => {
      const last = lastAnnouncedRef.current[id] ?? 0;
      return Date.now() - last >= cooldownMs;
    };

    const runPeriodicCheck = (cadence: "2m" | "10m") => {
      const local = zonedTime(new Date(), timeZone);
      const alert = evaluatePeriodicAlerts(
        telemetryRef.current,
        cadence,
        local.hour,
      );
      if (!alert) return;
      const cooldown =
        cadence === "2m" ? TWO_MINUTE_MS - 2_000 : TEN_MINUTE_MS - 5_000;
      if (canAnnounce(alert.id, cooldown)) announce(alert);
    };

    const runThreePmCheck = () => {
      const local = zonedTime(new Date(), timeZone);
      if (local.hour !== 15 || local.minute > 1) return;

      const dateKey = `${local.year}-${local.month}-${local.day}`;
      if (lastThreePmDateRef.current === dateKey) return;
      lastThreePmDateRef.current = dateKey;

      const alert = evaluateThreePmAlert(telemetryRef.current);
      if (alert) announce(alert);
    };

    const twoMinuteTimer = window.setInterval(
      () => runPeriodicCheck("2m"),
      TWO_MINUTE_MS,
    );
    const tenMinuteTimer = window.setInterval(
      () => runPeriodicCheck("10m"),
      TEN_MINUTE_MS,
    );
    const threePmTimer = window.setInterval(runThreePmCheck, THREE_PM_POLL_MS);

    // Also catch a 3 PM window that was already open when alerts were enabled.
    runThreePmCheck();

    return () => {
      window.clearInterval(twoMinuteTimer);
      window.clearInterval(tenMinuteTimer);
      window.clearInterval(threePmTimer);
    };
  }, [enabled, timeZone, announce]);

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

    // Prime the voice list so the first real warning uses a female voice.
    window.speechSynthesis.getVoices();
    setEnabled(true);
    playChime(audioContextRef.current, "lead", false);

    if (chimeTimerRef.current !== null) {
      window.clearTimeout(chimeTimerRef.current);
    }
    chimeTimerRef.current = window.setTimeout(() => {
      chimeTimerRef.current = null;
      speak("Voice alerts enabled.", false);
    }, CHIME_LEAD_MS);
  }

  function disable() {
    setEnabled(false);
    if (chimeTimerRef.current !== null) {
      window.clearTimeout(chimeTimerRef.current);
      chimeTimerRef.current = null;
    }
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    closeAudioContext(audioContextRef.current);
    audioContextRef.current = null;
  }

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

      {promptOpen ? (
        <div
          className="fixed inset-0 z-[300] flex items-center justify-center bg-[#030912]/80 p-5 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) dismissPrompt();
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="voice-prompt-title"
            aria-describedby="voice-prompt-description"
            className="panel rise-in relative w-full max-w-xl p-7 text-center sm:p-9"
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
      ) : null}
    </>
  );
}
