"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CloseIcon } from "@/components/icons";

type Lang = "en" | "tl";

const LANG_KEY = "helio-onboard-lang";
const DONE_KEY = "helio-onboarded";

type Step = {
  target: string; // data-tour selector value; "center" for no target
  icon: "welcome" | "voice" | "rules" | "values" | "refresh";
  title: Record<Lang, string>;
  body: Record<Lang, string>;
  tip?: Record<Lang, string>;
};

const STEPS: Step[] = [
  {
    target: "center",
    icon: "welcome",
    title: { en: "Welcome to Helio", tl: "Maligayang pagdating sa Helio" },
    body: {
      en: "This quick guide will point to each button in the top bar and show you how to use it. You can switch language anytime.",
      tl: "Ituturo ng mabilis na gabay na ito ang bawat button sa itaas at ipapakita kung paano gamitin. Maaari mong palitan ang wika anumang oras.",
    },
    tip: {
      en: "Tip: You can reopen this guide anytime using the Guide button.",
      tl: "Tip: Maaari mong buksan ulit ang gabay na ito gamit ang Guide button.",
    },
  },
  {
    target: "voice",
    icon: "voice",
    title: { en: "Voice alerts", tl: "Mga voice alert" },
    body: {
      en: "Tap this button to turn voice alerts ON or OFF. When it is on, Helio can speak important warnings like low battery or power changes.",
      tl: "I-tap ang button na ito para i-ON o i-OFF ang voice alerts. Kapag naka-on, maaaring magsalita ang Helio para sa mahahalagang babala tulad ng mababang baterya o pagbabago sa kuryente.",
    },
    tip: {
      en: "When enabled, it turns green and says “Voice on”.",
      tl: "Kapag naka-on, nagiging berde ito at nagpapakitang “Voice on”.",
    },
  },
  {
    target: "rules",
    icon: "rules",
    title: { en: "Custom rules (Conditions)", tl: "Sariling rules (Conditions)" },
    body: {
      en: "Tap Rules to create your own alert conditions. Set when Helio should notify you (for example: battery below 25%), then write the message it will speak. Three ready-made examples are already included for new users.",
      tl: "I-tap ang Rules para gumawa ng sarili mong alert conditions. Itakda kung kailan ka aabisuhan ng Helio (halimbawa: mas mababa sa 25% ang baterya), pagkatapos isulat ang mensaheng sasabihin nito. May tatlong halimbawa nang kasama para sa mga bagong user.",
    },
    tip: {
      en: "Example: “If battery is below 25%, say ‘Battery is low.’” You can edit or delete the starter notifications.",
      tl: "Halimbawa: “Kapag mas mababa sa 25% ang baterya, sabihin ‘Mababa na ang baterya.’” Puwede mong i-edit o burahin ang mga halimbawang notification.",
    },
  },
  {
    target: "rules",
    icon: "values",
    title: { en: "Live values in your message", tl: "Mga live value sa mensahe" },
    body: {
      en: "Inside the message box, tap the + buttons (PV kW, Battery %, Battery kW, Battery status, Load kW, Grid kW, Grid status, Time). Helio fills in the latest reading when the alert plays and adds percent or kilowatts automatically, so you don't type them.",
      tl: "Sa loob ng message box, i-tap ang mga + button (PV kW, Battery %, Battery kW, Battery status, Load kW, Grid kW, Grid status, Time). Pupunan ng Helio ang pinakabagong reading kapag nag-play ang alert at idaragdag na ang percent o kilowatts, kaya hindi mo na ito itutype.",
    },
    tip: {
      en: "Type: “Battery is {batterySoc} and load is {loadKw}.” It plays as “Battery is 78 percent and load is 1.3 kilowatts.”",
      tl: "I-type: “Battery is {batterySoc} and load is {loadKw}.” Sasabihin itong “Battery is 78 percent and load is 1.3 kilowatts.”",
    },
  },
  {
    target: "refresh",
    icon: "refresh",
    title: { en: "Refresh data", tl: "I-refresh ang data" },
    body: {
      en: "Tap Refresh to update the dashboard right now. The dashboard also auto-refreshes, but this button is useful when you want the latest numbers immediately.",
      tl: "I-tap ang Refresh para i-update ang dashboard ngayon. Awtomatikong nagre-refresh din ang dashboard, pero useful ang button na ito kapag gusto mo agad ang pinakabagong numero.",
    },
    tip: {
      en: "You’ll see the last update time near this button on larger screens.",
      tl: "Makikita mo ang huling update time malapit sa button na ito sa mas malalaking screen.",
    },
  },
];

function loadLang(): Lang {
  if (typeof window === "undefined") return "en";
  try {
    const v = window.localStorage.getItem(LANG_KEY);
    return v === "tl" ? "tl" : "en";
  } catch {
    return "en";
  }
}

function saveLang(lang: Lang) {
  try {
    window.localStorage.setItem(LANG_KEY, lang);
  } catch {
    // ignore
  }
}

function markDone() {
  try {
    window.localStorage.setItem(DONE_KEY, "1");
  } catch {
    // ignore
  }
}

function isDone(): boolean {
  try {
    return window.localStorage.getItem(DONE_KEY) === "1";
  } catch {
    return false;
  }
}

type Rect = { top: number; left: number; width: number; height: number };

function getTargetRect(target: string): Rect | null {
  if (typeof document === "undefined" || target === "center") return null;
  const el = document.querySelector<HTMLElement>(`[data-tour="${target}"]`);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  // If hidden (display none / zero size), treat as missing.
  if (r.width === 0 && r.height === 0) return null;
  return { top: r.top, left: r.left, width: r.width, height: r.height };
}

export function OnboardingModal({
  promptWelcome = false,
}: {
  promptWelcome?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [lang, setLang] = useState<Lang>("en");
  const [rect, setRect] = useState<Rect | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!promptWelcome) return;
    if (isDone()) {
      window.history.replaceState(null, "", window.location.pathname);
      return;
    }
    const t = window.setTimeout(() => {
      setLang(loadLang());
      setStep(0);
      setOpen(true);
      window.history.replaceState(null, "", window.location.pathname);
    }, 450);
    return () => window.clearTimeout(t);
  }, [promptWelcome]);

  useEffect(() => {
    if (!open) return;
    const current = STEPS[step];
    if (!current) return;

    const sync = () => setRect(getTargetRect(current.target));
    // Initial position (defer to avoid synchronous setState-in-effect lint).
    const raf = window.requestAnimationFrame(sync);

    const onResize = () => sync();
    window.addEventListener("resize", onResize);
    window.addEventListener("scroll", onResize, true);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", onResize, true);
    };
  }, [open, step]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        markDone();
        setOpen(false);
      }
      if (e.key === "ArrowRight") {
        setStep((s) => (s < STEPS.length - 1 ? s + 1 : s));
      }
      if (e.key === "ArrowLeft") {
        setStep((s) => (s > 0 ? s - 1 : s));
      }
    }
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function handleClose() {
    markDone();
    setOpen(false);
  }

  function openManually() {
    setLang(loadLang());
    setStep(0);
    setOpen(true);
  }

  function chooseLang(next: Lang) {
    setLang(next);
    saveLang(next);
  }

  function next() {
    if (step < STEPS.length - 1) setStep((s) => s + 1);
    else handleClose();
  }

  function back() {
    if (step > 0) setStep((s) => s - 1);
  }

  const current = STEPS[step];
  const isLast = step === STEPS.length - 1;
  const progress = ((step + 1) / STEPS.length) * 100;

  // Tooltip positioning (prefer below target, clamp to viewport)
  const padding = 12;
  const spotlightPad = 8;
  const cardWidth =
    Math.min(420, typeof window !== "undefined" ? window.innerWidth - 24 : 420);
  let cardTop = 120;
  let cardLeft =
    typeof window !== "undefined" ? (window.innerWidth - cardWidth) / 2 : 16;
  let arrowLeft: number | null = null;
  let placeBelow = true;

  if (rect && typeof window !== "undefined") {
    const targetCx = rect.left + rect.width / 2;
    cardLeft = Math.min(
      window.innerWidth - cardWidth - padding,
      Math.max(padding, targetCx - cardWidth / 2),
    );
    const belowTop = rect.top + rect.height + spotlightPad + 14;
    const approxCardH = 360;
    placeBelow =
      belowTop + approxCardH < window.innerHeight - padding ||
      rect.top < window.innerHeight / 2;
    cardTop = placeBelow
      ? belowTop
      : Math.max(padding, rect.top - spotlightPad - 14 - approxCardH);
    arrowLeft = Math.min(cardWidth - 28, Math.max(28, targetCx - cardLeft));
  } else if (typeof window !== "undefined") {
    cardTop = Math.max(90, window.innerHeight * 0.22);
  }

  const highlight = rect
    ? {
        top: Math.max(4, rect.top - spotlightPad),
        left: Math.max(4, rect.left - spotlightPad),
        width: rect.width + spotlightPad * 2,
        height: rect.height + spotlightPad * 2,
      }
    : null;

  return (
    <>
      <button
        type="button"
        data-tour="guide"
        onClick={openManually}
        className="pill shrink-0 transition-colors hover:border-solar-cyan/40 hover:text-solar-cyan"
        title={lang === "tl" ? "Buksan ang gabay" : "Open guide"}
        aria-label={lang === "tl" ? "Buksan ang gabay" : "Open guide"}
      >
        <GuideIcon className="h-3.5 w-3.5" />
        <span>{lang === "tl" ? "Gabay" : "Guide"}</span>
      </button>

      {open && typeof document !== "undefined"
        ? createPortal(
            <div className="fixed inset-0 z-[1000]" aria-hidden={false}>
              {/* Overlay with spotlight cutout */}
              <svg
                className="absolute inset-0 h-full w-full"
                onMouseDown={(e) => {
                  if (e.target === e.currentTarget) handleClose();
                }}
              >
                <defs>
                  <mask id="tour-mask">
                    <rect x="0" y="0" width="100%" height="100%" fill="white" />
                    {highlight ? (
                      <rect
                        x={highlight.left}
                        y={highlight.top}
                        width={highlight.width}
                        height={highlight.height}
                        rx="12"
                        fill="black"
                      />
                    ) : null}
                  </mask>
                </defs>
                <rect
                  x="0"
                  y="0"
                  width="100%"
                  height="100%"
                  fill="rgba(3, 9, 18, 0.72)"
                  mask="url(#tour-mask)"
                />
              </svg>

              {/* Highlight ring */}
              {highlight ? (
                <div
                  className="pointer-events-none absolute rounded-xl border-2 border-solar-gold/90 shadow-[0_0_0_4px_rgba(255,194,71,0.15),0_0_30px_rgba(255,194,71,0.35)]"
                  style={{
                    top: highlight.top,
                    left: highlight.left,
                    width: highlight.width,
                    height: highlight.height,
                  }}
                />
              ) : null}

              {/* Tooltip card */}
              <div
                ref={cardRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby="tour-title"
                className="panel rise-in absolute overflow-visible p-0"
                style={{ top: cardTop, left: cardLeft, width: cardWidth }}
                onMouseDown={(e) => e.stopPropagation()}
              >
                {/* Arrow */}
                {highlight && arrowLeft !== null ? (
                  <div
                    className="absolute h-3 w-3 rotate-45 border-solar-gold/30 bg-[#0f2032]"
                    style={{
                      left: arrowLeft - 6,
                      ...(placeBelow
                        ? { top: -7, borderLeftWidth: 1, borderTopWidth: 1 }
                        : { bottom: -7, borderRightWidth: 1, borderBottomWidth: 1 }),
                    }}
                  />
                ) : null}

                <div className="h-1 w-full overflow-hidden rounded-t-[1.2rem] bg-white/[0.06]">
                  <div
                    className="h-full bg-gradient-to-r from-solar-gold to-solar-mint transition-all duration-300"
                    style={{ width: `${progress}%` }}
                  />
                </div>

                <div className="p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <span className="rounded-full border border-solar-gold/25 bg-solar-gold/10 px-2.5 py-1 text-[10px] font-semibold tracking-[0.14em] text-solar-gold uppercase">
                        {lang === "tl" ? "Gabay" : "Guide"}
                      </span>
                      <span className="text-xs text-solar-muted">
                        {step + 1} / {STEPS.length}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="inline-flex rounded-full border border-white/10 bg-white/[0.03] p-0.5 text-[11px] font-semibold">
                        <button
                          type="button"
                          onClick={() => chooseLang("en")}
                          className={`rounded-full px-2.5 py-1 transition-colors ${lang === "en" ? "bg-solar-gold/20 text-solar-gold" : "text-solar-muted hover:text-white"}`}
                          aria-pressed={lang === "en"}
                        >
                          EN
                        </button>
                        <button
                          type="button"
                          onClick={() => chooseLang("tl")}
                          className={`rounded-full px-2.5 py-1 transition-colors ${lang === "tl" ? "bg-solar-gold/20 text-solar-gold" : "text-solar-muted hover:text-white"}`}
                          aria-pressed={lang === "tl"}
                        >
                          TL
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={handleClose}
                        aria-label={lang === "tl" ? "Isara" : "Close"}
                        className="rounded-full p-1.5 text-solar-muted transition-colors hover:bg-white/5 hover:text-white"
                      >
                        <CloseIcon className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <h2 id="tour-title" className="mt-4 text-xl font-bold tracking-tight text-white">
                    {current.title[lang]}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-solar-muted">
                    {current.body[lang]}
                  </p>

                  {/* Illustrative "image" / how-to visual */}
                  <div className="mt-4 overflow-hidden rounded-xl border border-white/[0.08] bg-[#081423]">
                    <div className="flex items-center justify-between border-b border-white/[0.06] px-3 py-2">
                      <span className="text-[10px] font-semibold tracking-[0.12em] text-solar-muted uppercase">
                        {lang === "tl" ? "Halimbawa" : "Example"}
                      </span>
                      <span className="text-[10px] text-solar-muted/70">
                        {lang === "tl" ? "Paano gamitin" : "How to use"}
                      </span>
                    </div>
                    <div className="p-3">
                      <StepIllustration step={current.icon} lang={lang} />
                    </div>
                  </div>

                  {current.tip ? (
                    <p className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-solar-cyan/90">
                      <span className="mt-0.5 inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-solar-cyan" />
                      <span>{current.tip[lang]}</span>
                    </p>
                  ) : null}

                  <div className="mt-5 flex items-center justify-between gap-3 border-t border-white/[0.07] pt-4">
                    <button
                      type="button"
                      onClick={handleClose}
                      className="text-sm text-solar-muted transition-colors hover:text-white"
                    >
                      {lang === "tl" ? "Laktawan" : "Skip"}
                    </button>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={back}
                        disabled={step === 0}
                        className="pill h-9 px-4 text-sm transition-colors hover:border-white/20 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {lang === "tl" ? "Bumalik" : "Back"}
                      </button>
                      <button
                        type="button"
                        onClick={next}
                        className="primary-button h-9 px-5 text-sm"
                      >
                        {isLast ? (lang === "tl" ? "Tapos na" : "Done") : (lang === "tl" ? "Susunod" : "Next")}
                      </button>
                    </div>
                  </div>

                  <div className="mt-3 flex justify-center gap-1.5">
                    {STEPS.map((_, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setStep(i)}
                        aria-label={(lang === "tl" ? "Pumunta sa hakbang " : "Go to step ") + (i + 1)}
                        className={`h-1.5 rounded-full transition-all ${i === step ? "w-6 bg-solar-gold" : "w-1.5 bg-white/15 hover:bg-white/30"}`}
                      />
                    ))}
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

function GuideIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9a2.8 2.8 0 0 1 5 .9c0 1.8-2 2.2-2 4" />
      <path d="M12.5 17h.01" />
    </svg>
  );
}

/**
 * Small inline "how-to" illustrations (SVG) so the tour shows a visual example
 * without needing external image assets.
 */
function StepIllustration({ step, lang }: { step: Step["icon"]; lang: Lang }) {
  if (step === "welcome") {
    return (
      <div className="flex items-center gap-4">
        <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-solar-gold/25 to-solar-amber/10 ring-1 ring-solar-gold/25">
          <svg viewBox="0 0 24 24" className="h-9 w-9 text-solar-gold" fill="none" stroke="currentColor" strokeWidth="1.6">
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
          </svg>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap gap-2">
            <MockPill label="Guide" active />
            <MockPill label="Voice" />
            <MockPill label="Rules" />
            <MockPill label="Refresh" />
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-solar-muted">
            {lang === "tl"
              ? "Ituturo ng gabay ang mga button na ito isa-isa."
              : "The guide will point to these buttons one by one."}
          </p>
        </div>
      </div>
    );
  }

  if (step === "voice") {
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-3">
          <MockPill label={lang === "tl" ? "Voice: Off" : "Voice off"} />
          <span className="text-solar-muted">→</span>
          <MockPill label={lang === "tl" ? "Voice: On" : "Voice on"} activeGreen />
          <span className="ml-auto rounded-full bg-solar-gold/15 px-2 py-0.5 text-[10px] font-semibold text-solar-gold">
            {lang === "tl" ? "I-tap" : "Tap"}
          </span>
        </div>
        <div className="rounded-lg border border-white/[0.06] bg-white/[0.03] p-3">
          <div className="flex items-start gap-2">
            <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-solar-mint/15 text-solar-mint">
              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M12 3 2.5 20h19L12 3Z" /><path d="M12 9v5M12 17.5h.01" /></svg>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-100">
                {lang === "tl" ? "“Mababa na ang baterya.”" : "“Battery is getting low.”"}
              </p>
              <p className="mt-0.5 text-[11px] text-solar-muted">
                {lang === "tl" ? "Halimbawa ng sinasabi ng voice alert" : "Example of what the voice alert says"}
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (step === "values") {
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {["PV kW", "Battery %", "Battery kW", "Battery status", "Load kW", "Grid kW", "Grid status", "Time"].map((label) => (
            <span key={label} className="rounded-full border border-solar-cyan/30 bg-solar-cyan/10 px-2 py-0.5 text-[10px] font-semibold text-solar-cyan">
              + {label}
            </span>
          ))}
        </div>
        <div className="rounded-lg border border-white/[0.06] bg-white/[0.03] p-3 text-[11px]">
          <p className="text-solar-muted">{lang === "tl" ? "Mensahe" : "Message"}</p>
          <p className="mt-0.5 text-slate-200">Battery is {'{batterySoc}'} and load is {'{loadKw}'}.</p>
          <p className="mt-2 border-t border-white/[0.06] pt-2 text-solar-mint">
            {lang === "tl" ? "Sinasabi:" : "Plays as:"} Battery is 78 percent and load is 1.3 kilowatts.
          </p>
          <p className="mt-1 text-[10px] text-solar-muted">
            {lang === "tl"
              ? "Awtomatikong idinagdag ang percent at kilowatts."
              : "Percent and kilowatts are added for you."}
          </p>
        </div>
      </div>
    );
  }

  if (step === "rules") {
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-3">
          <MockPill label="Rules" activeCyan />
          <span className="text-[11px] text-solar-muted">{lang === "tl" ? "← buksan para gumawa ng alert" : "← open to create an alert"}</span>
        </div>
        <div className="rounded-lg border border-white/[0.06] bg-white/[0.03] p-3 text-[11px]">
          <div className="flex items-center justify-between gap-2 text-solar-muted">
            <span>{lang === "tl" ? "Kundisyon" : "Condition"}</span>
            <span className="rounded bg-white/[0.06] px-2 py-0.5 text-slate-200">Battery &lt; 20%</span>
          </div>
          <div className="mt-2 flex items-center justify-between gap-2 text-solar-muted">
            <span>{lang === "tl" ? "Mensahe" : "Message"}</span>
            <span className="rounded bg-white/[0.06] px-2 py-0.5 text-slate-200">
              {lang === "tl" ? "“Mababa ang baterya”" : "“Battery is low”"}
            </span>
          </div>
        </div>
      </div>
    );
  }

  // refresh
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <MockPill label="Refresh" active />
        <span className="text-[11px] text-solar-muted">
          {lang === "tl" ? "← i-tap para kumuha ng bagong data" : "← tap to fetch latest data"}
        </span>
      </div>
      <div className="rounded-lg border border-white/[0.06] bg-white/[0.03] p-3">
        <div className="flex items-center justify-between text-[11px]">
          <span className="text-solar-muted">{lang === "tl" ? "Huling update" : "Last updated"}</span>
          <span className="font-medium text-solar-mint">{lang === "tl" ? "Ngayon lang" : "Just now"}</span>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/[0.07]">
          <div className="h-full w-2/3 rounded-full bg-gradient-to-r from-solar-gold to-solar-mint" />
        </div>
        <p className="mt-2 text-[10px] text-solar-muted/80">
          {lang === "tl" ? "Naglo-load ng pinakabagong solar data..." : "Loading the latest solar data..."}
        </p>
      </div>
    </div>
  );
}

function MockPill({
  label,
  active,
  activeGreen,
  activeCyan,
}: {
  label: string;
  active?: boolean;
  activeGreen?: boolean;
  activeCyan?: boolean;
}) {
  const cls = activeGreen
    ? "border-solar-mint/40 bg-solar-mint/10 text-solar-mint"
    : activeCyan
      ? "border-solar-cyan/40 bg-solar-cyan/10 text-solar-cyan"
      : active
        ? "border-solar-gold/40 bg-solar-gold/10 text-solar-gold"
        : "border-white/10 bg-white/[0.03] text-slate-300";
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-semibold ${cls}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${activeGreen ? "bg-solar-mint" : activeCyan ? "bg-solar-cyan" : active ? "bg-solar-gold" : "bg-slate-500"}`} />
      {label}
    </span>
  );
}
