import { createLocalSynth, type LocalSynth } from "./synth";

export interface SpeechController {
  readonly supported: boolean;
  /** Name of the preferred voice source, for status text. */
  readonly engine: string;
  speak(text: string, languageId: string, rate?: number): Promise<void>;
  cancel(): void;
}

export interface SpeechDependencies {
  readonly synthesis?: SpeechSynthesis;
  readonly Utterance?: typeof SpeechSynthesisUtterance;
  /** How long to wait for asynchronously populated browser voices. */
  readonly voiceTimeoutMs?: number;
  /** Offline engine tried before the device voice. */
  readonly local?: LocalSynth;
}

const DEFAULT_VOICE_TIMEOUT_MS = 1000;

function voiceMatchesLanguage(
  voice: SpeechSynthesisVoice,
  languageId: string,
): boolean {
  const language = voice.lang.replace("_", "-").toLowerCase();
  const target = languageId.toLowerCase();
  return language === target || language.startsWith(`${target}-`);
}

function voiceFor(
  synthesis: SpeechSynthesis,
  languageId: string,
): SpeechSynthesisVoice | undefined {
  return synthesis
    .getVoices()
    .find((voice) => voiceMatchesLanguage(voice, languageId));
}

function failureMessage(error: string | undefined): string {
  switch (error) {
    case "not-allowed":
      return "The browser blocked speech playback.";
    case "synthesis-unavailable":
      return "No system speech service is available. Install a system voice and try again.";
    case "language-unavailable":
      return "No system voice for this language is installed. Install one and try again.";
    case "voice-unavailable":
      return "The selected system voice is unavailable.";
    case "synthesis-failed":
      return "The system speech voice could not play this text.";
    case "audio-busy":
      return "Audio is busy. Stop other playback and try again.";
    case "network":
      return "The system voice needs a network connection.";
    default:
      return "Speech playback failed.";
  }
}

/**
 * Pronunciation uses the bundled offline engine first and the device voice
 * second, so a device with no matching system voice still has audio. Both are
 * aids, not verified model recordings: no pronunciation is scored.
 */
export function createSpeechController(
  dependencies: SpeechDependencies = {},
): SpeechController {
  const local = dependencies.local ?? createLocalSynth();
  const synthesis =
    dependencies.synthesis ??
    (typeof window === "undefined" ? undefined : window.speechSynthesis);
  const Utterance =
    dependencies.Utterance ??
    (typeof SpeechSynthesisUtterance === "undefined"
      ? undefined
      : SpeechSynthesisUtterance);
  const voiceTimeoutMs =
    dependencies.voiceTimeoutMs ?? DEFAULT_VOICE_TIMEOUT_MS;

  if (synthesis === undefined || Utterance === undefined) {
    if (!local.available) {
      return {
        supported: false,
        engine: local.engine,
        async speak() {
          throw new Error("Speech synthesis is not available in this browser.");
        },
        cancel() {
          local.cancel();
        },
      };
    }
    return {
      supported: true,
      engine: local.engine,
      speak: (text, languageId, rate) => local.speak(text, languageId, rate),
      cancel: () => local.cancel(),
    };
  }

  const deviceSynthesis = synthesis;
  const DeviceUtterance = Utterance;

  const waitForVoices = (): Promise<void> => {
    if (deviceSynthesis.getVoices().length > 0) {
      return Promise.resolve();
    }

    return new Promise((resolve) => {
      let settled = false;
      let timer: ReturnType<typeof setTimeout>;
      const finish = (): void => {
        if (settled) {
          return;
        }
        settled = true;
        clearTimeout(timer);
        deviceSynthesis.removeEventListener?.("voiceschanged", onVoicesChanged);
        resolve();
      };
      const onVoicesChanged = (): void => {
        if (deviceSynthesis.getVoices().length > 0) {
          finish();
        }
      };
      timer = setTimeout(finish, voiceTimeoutMs);
      deviceSynthesis.addEventListener?.("voiceschanged", onVoicesChanged);
    });
  };

  const speakWithDeviceVoice = async (
    text: string,
    languageId: string,
    rate: number,
  ): Promise<void> => {
    deviceSynthesis.cancel();
    await waitForVoices();
    if (deviceSynthesis.getVoices().length === 0) {
      throw new Error(
        "No system speech voices are installed. The offline voice could not load, so install a system voice and try again.",
      );
    }

    return new Promise((resolve, reject) => {
      let utterance: SpeechSynthesisUtterance;
      try {
        utterance = new DeviceUtterance(text);
      } catch (error) {
        reject(error);
        return;
      }
      utterance.lang = languageId;
      utterance.rate = Math.min(2, Math.max(0.5, rate));
      const voice = voiceFor(deviceSynthesis, languageId);
      if (voice !== undefined) {
        utterance.voice = voice;
      }
      utterance.onend = () => resolve();
      utterance.onerror = (event) => {
        reject(new Error(failureMessage(event.error)));
      };
      deviceSynthesis.speak(utterance);
    });
  };

  return {
    supported: true,
    engine: local.available ? local.engine : "Device voice",
    async speak(text, languageId, rate = 1) {
      const trimmed = text.trim();
      if (trimmed.length === 0) {
        return;
      }
      let offlineFailure: Error | undefined;
      if (local.available) {
        try {
          await local.speak(trimmed, languageId, rate);
          return;
        } catch (error) {
          offlineFailure =
            error instanceof Error
              ? error
              : new Error("Offline speech failed.");
          console.warn("Offline speech failed", error);
        }
      }
      try {
        await speakWithDeviceVoice(trimmed, languageId, rate);
      } catch (error) {
        if (offlineFailure instanceof Error) {
          throw new Error(
            `Offline pronunciation failed: ${offlineFailure.message} ${error instanceof Error ? error.message : "Device speech failed."}`,
          );
        }
        throw error;
      }
    },
    cancel() {
      local.cancel();
      deviceSynthesis.cancel();
    },
  };
}
