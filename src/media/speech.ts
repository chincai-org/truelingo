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

let sharedSynth: LocalSynth | undefined;

/**
 * Loading the bundled engine compiles a WebAssembly module, so every view
 * shares one instance instead of starting a new engine whenever a view is
 * rendered again.
 */
export function sharedLocalSynth(): LocalSynth {
  sharedSynth ??= createLocalSynth();
  return sharedSynth;
}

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

function cancelledError(): Error {
  const error = new Error("Speech playback was canceled.");
  error.name = "AbortError";
  return error;
}

/**
 * Pronunciation uses the bundled offline engine first and the device voice
 * second, so a device with no matching system voice still has audio. Both are
 * aids, not verified model recordings: no pronunciation is scored.
 */
export function createSpeechController(
  dependencies: SpeechDependencies = {},
): SpeechController {
  const local = dependencies.local ?? sharedLocalSynth();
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
  let deviceAttempt = 0;
  let pendingDeviceReject:
    | { readonly attempt: number; readonly reject: (error: Error) => void }
    | undefined;

  const cancelDeviceSpeech = (): void => {
    deviceAttempt += 1;
    const pending = pendingDeviceReject;
    pendingDeviceReject = undefined;
    deviceSynthesis.cancel();
    pending?.reject(cancelledError());
  };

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
    const attempt = ++deviceAttempt;
    await waitForVoices();
    if (attempt !== deviceAttempt) {
      throw cancelledError();
    }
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
      const settle = (error?: Error): void => {
        if (attempt !== deviceAttempt) {
          return;
        }
        pendingDeviceReject = undefined;
        if (error === undefined) {
          resolve();
        } else {
          reject(error);
        }
      };
      utterance.lang = languageId;
      utterance.rate = Math.min(2, Math.max(0.5, rate));
      const voice = voiceFor(deviceSynthesis, languageId);
      if (voice !== undefined) {
        utterance.voice = voice;
      }
      utterance.onend = () => settle();
      utterance.onerror = (event) => {
        settle(
          event.error === "canceled" || event.error === "interrupted"
            ? cancelledError()
            : new Error(failureMessage(event.error)),
        );
      };
      pendingDeviceReject = { attempt, reject };
      try {
        deviceSynthesis.speak(utterance);
      } catch (error) {
        pendingDeviceReject = undefined;
        reject(error);
      }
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
      // The offline engine and the device voice share one audio context. Stop
      // any device utterance before the offline engine starts so the two
      // cannot play over each other, and reject the old promise as canceled.
      cancelDeviceSpeech();
      let offlineFailure: Error | undefined;
      if (local.available) {
        try {
          await local.speak(trimmed, languageId, rate);
          return;
        } catch (error) {
          // A newer request cancels the offline phrase through the shared
          // synth. Resuming with the device voice here would speak stale text
          // over the new phrase, so pass the cancellation through instead.
          if (error instanceof Error && error.name === "AbortError") {
            throw error;
          }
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
        // A canceled device utterance is also a cancellation, even when the
        // offline engine had already failed for an unrelated reason.
        if (error instanceof Error && error.name === "AbortError") {
          throw error;
        }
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
      cancelDeviceSpeech();
    },
  };
}
