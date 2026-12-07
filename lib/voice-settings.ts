export const VOICE_PREF_KEY = "helio-voice-pref";

export type VoicePreference =
  | { kind: "auto" }
  | { kind: "filipino" }
  | { kind: "voice"; voiceURI: string; name: string; lang: string };

export function loadVoicePreference(): VoicePreference {
  if (typeof window === "undefined") return { kind: "auto" };
  try {
    const raw = window.localStorage.getItem(VOICE_PREF_KEY);
    if (!raw) return { kind: "auto" };
    const parsed = JSON.parse(raw) as VoicePreference;
    if (parsed?.kind === "filipino") return { kind: "filipino" };
    if (parsed?.kind === "voice" && typeof parsed.voiceURI === "string") {
      return {
        kind: "voice",
        voiceURI: parsed.voiceURI,
        name: parsed.name ?? "",
        lang: parsed.lang ?? "",
      };
    }
    return { kind: "auto" };
  } catch {
    return { kind: "auto" };
  }
}

export function saveVoicePreference(pref: VoicePreference): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(VOICE_PREF_KEY, JSON.stringify(pref));
  } catch {
    // ignore
  }
}

export function voicePreferenceLabel(pref: VoicePreference): string {
  if (pref.kind === "filipino") return "Filipino / Tagalog (auto)";
  if (pref.kind === "voice") return pref.name || pref.voiceURI;
  return "Auto (female English)";
}

function normalizeLang(lang: string): string {
  return lang.toLowerCase().replace(/_/g, "-");
}

function isFilipinoVoice(voice: SpeechSynthesisVoice): boolean {
  const lang = normalizeLang(voice.lang || "");
  const name = (voice.name || "").toLowerCase();
  return (
    lang === "fil" ||
    lang.startsWith("fil-") ||
    lang === "tl" ||
    lang.startsWith("tl-") ||
    lang === "fil-ph" ||
    lang === "tl-ph" ||
    name.includes("filipino") ||
    name.includes("tagalog") ||
    name.includes("pilipino") ||
    (lang.endsWith("-ph") && (name.includes("filip") || name.includes("tagalog")))
  );
}

function isEnglishVoice(voice: SpeechSynthesisVoice): boolean {
  return voice.lang.toLowerCase().startsWith("en");
}

function filipinoVoiceScore(v: SpeechSynthesisVoice): number {
  const lang = normalizeLang(v.lang || "");
  const name = (v.name || "").toLowerCase();
  let score = 0;
  if (isFilipinoVoice(v)) score += 100;
  if (lang === "fil-ph" || lang === "tl-ph") score += 40;
  if (lang.startsWith("fil") || lang.startsWith("tl")) score += 20;
  if (name.includes("tagalog")) score += 15;
  if (name.includes("filipino") || name.includes("pilipino")) score += 10;
  if (name.includes("natural") || name.includes("online") || name.includes("neural")) score += 5;
  if (v.localService) score += 1;
  return score;
}

export function resolveVoice(
  voices: SpeechSynthesisVoice[],
  pref: VoicePreference,
): SpeechSynthesisVoice | undefined {
  if (voices.length === 0) return undefined;

  if (pref.kind === "voice") {
    const exact = voices.find((v) => v.voiceURI === pref.voiceURI);
    if (exact) return exact;
    const byNameLang = voices.find((v) => v.name === pref.name && v.lang === pref.lang);
    if (byNameLang) return byNameLang;
    // fall through to auto if saved voice missing
  }

  if (pref.kind === "filipino") {
    const filipinoCandidates = voices
      .filter(isFilipinoVoice)
      .sort((a, b) => filipinoVoiceScore(b) - filipinoVoiceScore(a));
    if (filipinoCandidates[0]) return filipinoCandidates[0];
    // fall through to auto
  }

  const english = voices.filter(isEnglishVoice);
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
  return english.find((voice) => voice.localService) ?? english[0] ?? voices[0];
}

export function pickFallbackLang(pref: VoicePreference, voice: SpeechSynthesisVoice | undefined): string {
  if (voice?.lang) return voice.lang;
  if (pref.kind === "filipino") return "fil-PH";
  return "en-US";
}
