"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { CloseIcon, SpeakerIcon } from "@/components/icons";

const STORAGE_KEY = "solar_voice_onboarded";

function isSpeechSupported() {
  return (
    typeof window !== "undefined" &&
    "speechSynthesis" in window &&
    ("AudioContext" in window || "webkitAudioContext" in window)
  );
}

async function activateVoice() {
  const audioWindow = window as Window & {
    webkitAudioContext?: typeof AudioContext;
  };
  const AudioContextConstructor =
    window.AudioContext ?? audioWindow.webkitAudioContext;

  if (AudioContextConstructor) {
    try {
      const ctx = new AudioContextConstructor();
      await ctx.resume();

      // Play a soft confirmation chime
      const now = ctx.currentTime;
      const notes = [
        { frequency: 660, start: 0, duration: 0.22 },
        { frequency: 880, start: 0.15, duration: 0.28 },
        { frequency: 1100, start: 0.32, duration: 0.34 },
      ];
      for (const note of notes) {
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        const s = now + note.start;
        const e = s + note.duration;
        osc.type = "sine";
        osc.frequency.setValueAtTime(note.frequency, s);
        env.gain.setValueAtTime(0.0001, s);
        env.gain.exponentialRampToValueAtTime(0.1, s + 0.02);
        env.gain.exponentialRampToValueAtTime(0.0001, e);
        osc.connect(env);
        env.connect(ctx.destination);
        osc.start(s);
        osc.stop(e + 0.05);
      }

      // Let the chime play then close context — VoiceAlerts manages its own
      setTimeout(() => {
        if (ctx.state !== "closed") void ctx.close().catch(() => undefined);
      }, 1200);
    } catch {
      // Ignore — speech can still work without AudioContext
    }
  }

  // Prime voice list and announce
  window.speechSynthesis.getVoices();
  setTimeout(() => {
    const u = new SpeechSynthesisUtterance("Voice alerts enabled.");
    u.rate = 0.85;
    u.pitch = 1.05;
    u.volume = 0.75;
    window.speechSynthesis.speak(u);
  }, 600);
}

export function VoiceOnboardModal() {
  // Three states: "pending" (checking), "visible", "hidden"
  const [phase, setPhase] = useState<"pending" | "visible" | "hidden">(
    "hidden",
  );

  useEffect(() => {
    // Don't show if already seen this session, or browser can't do speech
    if (sessionStorage.getItem(STORAGE_KEY) || !isSpeechSupported()) return;

    // Small delay so dashboard content renders first — better UX
    const timer = window.setTimeout(() => setPhase("visible"), 900);
    return () => window.clearTimeout(timer);
  }, []);

  function dismiss() {
    sessionStorage.setItem(STORAGE_KEY, "1");
    setPhase("hidden");
  }

  async function handleEnable() {
    dismiss();
    await activateVoice();
  }

  if (phase !== "visible" || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[1000] overflow-y-auto bg-[#030912]/75 p-4 backdrop-blur-md"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) dismiss();
      }}
    >
      <div className="flex min-h-full items-center justify-center py-6">
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="voice-modal-title"
          aria-describedby="voice-modal-desc"
          className="panel rise-in relative my-auto w-full max-w-sm rounded-3xl p-8 text-center shadow-[0_32px_80px_-12px_rgba(0,0,0,0.9)]">
          {/* Close ✕ */}
          <button
            type="button"
            onClick={dismiss}
            aria-label="Dismiss"
            className="pill absolute top-4 right-4 h-8 w-8 justify-center border-white/10 p-0 text-solar-muted transition-colors hover:border-solar-cyan/40 hover:text-solar-cyan"
          >
            <CloseIcon className="h-3.5 w-3.5" />
          </button>

          {/* Icon */}
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-solar-mint/20 to-solar-cyan/10 ring-1 ring-solar-mint/25">
            <SpeakerIcon className="h-8 w-8 text-solar-mint" />
          </div>

          {/* Heading */}
          <h2
            id="voice-modal-title"
            className="text-xl font-bold tracking-tight text-white"
          >
            Enable Voice Alerts
          </h2>

          {/* Body */}
          <p
            id="voice-modal-desc"
            className="mt-3 text-sm leading-relaxed text-solar-muted"
          >
            Get calm spoken warnings when your battery is low, power goes out,
            or generation drops — so you&apos;re always informed without watching
            the screen.
          </p>

          {/* Feature pills */}
          <div className="mt-5 flex flex-wrap justify-center gap-2 text-xs">
            {[
              "🔋 Low battery warning",
              "⚡ Grid outage alert",
              "☀️ Generation drop notice",
            ].map((feature) => (
              <span
                key={feature}
                className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-solar-muted"
              >
                {feature}
              </span>
            ))}
          </div>

          {/* Actions */}
          <div className="mt-7 flex flex-col gap-3">
            <button
              type="button"
              onClick={handleEnable}
              className="primary-button h-12 w-full text-sm"
            >
              <SpeakerIcon className="h-4 w-4" />
              Enable Voice Alerts
            </button>
            <button
              type="button"
              onClick={dismiss}
              className="pill h-10 w-full justify-center text-sm transition-colors hover:border-white/20 hover:text-white"
            >
              Maybe later
            </button>
          </div>

          <p className="mt-4 text-[11px] text-solar-muted/60">
            You can toggle voice alerts anytime from the dashboard header.
          </p>
        </div>
      </div>
    </div>,
    document.body,
  );
}
