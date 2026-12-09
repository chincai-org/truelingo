/**
 * eSpeak NG speaks a language through a named voice. Most BCP 47 tags map to
 * their primary subtag, but a few scripts and regional variants have their own
 * voice, and a wrong pick silently reads the wrong language.
 */
const VOICE_OVERRIDES: Readonly<Record<string, string>> = {
  zh: "cmn",
  "zh-cn": "cmn",
  "zh-sg": "cmn",
  "zh-tw": "cmn",
  "zh-hk": "yue",
  "zh-yue": "yue",
  yue: "yue",
  "pt-pt": "pt-pt",
  "es-419": "es-419",
  "es-mx": "es-419",
  "es-ar": "es-419",
  no: "nb",
  nn: "nb",
};

function normalize(languageId: string): string {
  return languageId.trim().toLowerCase().replace(/_/g, "-");
}

/**
 * Ordered voice names to try for a language. The first entry is the most
 * specific; later entries are fallbacks for variants eSpeak NG does not ship
 * on their own.
 */
export function espeakVoiceCandidates(languageId: string): readonly string[] {
  const normalized = normalize(languageId);
  if (normalized === "") {
    return ["en"];
  }
  const candidates: string[] = [];
  const add = (voice: string | undefined): void => {
    if (voice !== undefined && voice !== "" && !candidates.includes(voice)) {
      candidates.push(voice);
    }
  };

  add(VOICE_OVERRIDES[normalized]);
  add(normalized);
  const base = normalized.split("-")[0];
  add(base);
  add(VOICE_OVERRIDES[base ?? ""]);
  return candidates;
}

/** The voice name used for display and diagnostics. */
export function primaryEspeakVoice(languageId: string): string {
  return espeakVoiceCandidates(languageId)[0] ?? "en";
}
