import espeakWasmUrl from "@spelling-creator/spellophone/wasm/espeak-ng.wasm?url";
import { espeakVoiceCandidates } from "./voices";

/** The slice of the engine instance this module uses. */
export interface SynthEngine {
  readonly sampleRate: number;
  synthesize(
    text: string,
    options: { readonly voice: string; readonly endPause: boolean },
  ): { readonly samples: Int16Array; readonly sampleRate?: number };
  loadVoice(voice: string): Promise<void>;
  dispose(): void;
}

/** The slice of the engine package this module depends on. */
export interface SynthModule {
  readonly createEspeak: (options: {
    readonly dataUrl: string;
    readonly wasmUrl: string;
  }) => Promise<SynthEngine>;
  readonly encodeWav: (
    samples: Int16Array,
    sampleRate: number,
  ) => Uint8Array<ArrayBuffer>;
}

export interface LocalSynthOptions {
  /** Base URI holding the generated `synth/` assets. Defaults to `document.baseURI`. */
  readonly baseUri?: () => string;
  /** Location protocol override, for tests. Defaults to `window.location.protocol`. */
  readonly protocol?: string;
  /** Module loader override, for tests. */
  readonly loadModule?: () => Promise<SynthModule>;
  readonly createObjectUrl?: (blob: Blob) => string;
  readonly revokeObjectUrl?: (url: string) => void;
  readonly createAudio?: () => HTMLAudioElement;
  /** Availability override, for tests. */
  readonly enabled?: boolean;
}

export interface LocalSynth {
  /** Whether this environment can run the offline engine at all. */
  readonly available: boolean;
  /** Human-readable engine name shown in the interface. */
  readonly engine: string;
  /** Synthesizes and plays the text. Rejects when the engine cannot run. */
  speak(text: string, languageId: string, rate?: number): Promise<void>;
  cancel(): void;
  dispose(): void;
}

const ENGINE_NAME = "eSpeak NG (offline)";
const DEFAULT_RATE = 1;

function defaultBaseUri(): string {
  if (typeof document === "undefined") {
    return "http://localhost/";
  }
  return document.baseURI;
}

function defaultProtocol(): string {
  if (typeof window === "undefined") {
    return "http:";
  }
  return window.location.protocol;
}

/**
 * Offline pronunciation through eSpeak NG compiled to WebAssembly. It covers
 * far more languages than any device voice list, but the voice is deliberately
 * robotic: it is a spelling aid, not a model recording.
 */
export function createLocalSynth(options: LocalSynthOptions = {}): LocalSynth {
  const baseUri = options.baseUri ?? defaultBaseUri;
  const protocol = options.protocol ?? defaultProtocol();
  const loadModule =
    options.loadModule ??
    (() => import("@spelling-creator/spellophone/browser"));
  const createObjectUrl =
    options.createObjectUrl ?? ((blob: Blob) => URL.createObjectURL(blob));
  const revokeObjectUrl =
    options.revokeObjectUrl ?? ((url: string) => URL.revokeObjectURL(url));
  const createAudio =
    options.createAudio ??
    (() => {
      const audio = document.createElement("audio");
      audio.preload = "auto";
      return audio;
    });

  // `file://` still exposes WebAssembly, but the engine and its dictionaries
  // cannot be fetched from disk, so the standalone build reports the engine as
  // unavailable instead of failing on every press.
  const available =
    options.enabled ??
    (typeof document !== "undefined" &&
      protocol !== "file:" &&
      typeof WebAssembly !== "undefined");

  let modulePromise: Promise<SynthModule> | undefined;
  let operation = 0;
  let stopPlayback: (() => void) | undefined;
  let enginePromise: Promise<SynthEngine> | undefined;
  let audio: HTMLAudioElement | undefined;
  let objectUrl: string | undefined;
  let disposed = false;

  const releaseObjectUrl = (): void => {
    if (objectUrl !== undefined) {
      revokeObjectUrl(objectUrl);
      objectUrl = undefined;
    }
  };

  const cancelPlayback = (): void => {
    operation += 1;
    stopPlayback?.();
    stopPlayback = undefined;
    if (audio !== undefined) {
      audio.pause();
      audio.removeAttribute("src");
      audio = undefined;
    }
    releaseObjectUrl();
  };

  const ensureModule = (): Promise<SynthModule> => {
    modulePromise ??= loadModule().catch((error: unknown) => {
      modulePromise = undefined;
      throw error;
    });
    return modulePromise;
  };

  const ensureEngine = async (): Promise<SynthEngine> => {
    if (enginePromise === undefined) {
      enginePromise = (async () => {
        const module = await ensureModule();
        return module.createEspeak({
          dataUrl: new URL("synth/espeak-ng-data/", baseUri()).href,
          wasmUrl: new URL(espeakWasmUrl, baseUri()).href,
        });
      })();
    }
    const pending = enginePromise;
    return pending.catch((error: unknown) => {
      // A failed load must not poison every later attempt.
      enginePromise = undefined;
      throw error;
    });
  };

  const selectVoice = async (
    engine: SynthEngine,
    languageId: string,
  ): Promise<string> => {
    for (const voice of espeakVoiceCandidates(languageId)) {
      try {
        await engine.loadVoice(voice);
        return voice;
      } catch {
        // Try the next, less specific candidate.
      }
    }
    throw new Error(`No offline voice is available for ${languageId}.`);
  };

  const play = (url: string, rate: number, id: number): Promise<void> =>
    new Promise((resolve, reject) => {
      const element = createAudio();
      audio = element;
      stopPlayback = () => {
        audio = undefined;
        stopPlayback = undefined;
        // Pausing and unloading here is what actually stops the sound. Setting
        // the reference to undefined alone leaves the old clip audible under
        // the next phrase.
        element.pause();
        element.removeAttribute("src");
        const error = new Error("Speech playback was canceled.");
        error.name = "AbortError";
        reject(error);
      };
      const finish = (error?: Error): void => {
        if (id !== operation) {
          return;
        }
        audio = undefined;
        stopPlayback = undefined;
        if (error === undefined) resolve();
        else reject(error);
      };
      element.src = url;
      element.playbackRate = Math.min(2, Math.max(0.5, rate));
      element.addEventListener("ended", () => finish(), { once: true });
      element.addEventListener(
        "error",
        () => finish(new Error("The offline voice could not play this text.")),
        { once: true },
      );
      void element.play().catch((error: unknown) => {
        finish(
          error instanceof Error
            ? error
            : new Error("The offline voice could not play this text."),
        );
      });
    });
  return {
    available,
    engine: ENGINE_NAME,
    async speak(text, languageId, rate = DEFAULT_RATE) {
      const id = ++operation;
      stopPlayback?.();
      stopPlayback = undefined;
      const trimmed = text.trim();
      if (trimmed === "" || disposed) {
        return;
      }
      if (!available) {
        throw new Error("The offline voice needs an HTTP-hosted page.");
      }

      const engine = await ensureEngine();
      const voice = await selectVoice(engine, languageId);
      const result = engine.synthesize(trimmed, { voice, endPause: true });
      const module = await ensureModule();
      if (id !== operation || disposed) {
        return;
      }
      const wav = module.encodeWav(
        result.samples,
        result.sampleRate ?? engine.sampleRate,
      );
      if (id !== operation || disposed) {
        return;
      }
      releaseObjectUrl();
      objectUrl = createObjectUrl(new Blob([wav], { type: "audio/wav" }));
      try {
        await play(objectUrl, rate, id);
      } finally {
        if (id === operation) {
          releaseObjectUrl();
        }
      }
    },
    cancel: cancelPlayback,
    dispose() {
      disposed = true;
      cancelPlayback();
      void enginePromise
        ?.then((engine) => engine.dispose())
        .catch(() => undefined);
      enginePromise = undefined;
      modulePromise = undefined;
    },
  };
}
