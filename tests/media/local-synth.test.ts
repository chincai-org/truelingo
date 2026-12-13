import { describe, expect, it, vi } from "vitest";
import type {
  SpeechController,
  SpeechDependencies,
} from "../../src/media/speech";
import { createSpeechController } from "../../src/media/speech";
import {
  createLocalSynth,
  espeakVoiceCandidates,
  type LocalSynth,
  primaryEspeakVoice,
} from "../../src/media/synth";

const createSpeech = (dependencies: SpeechDependencies): SpeechController =>
  createSpeechController(dependencies);

function fakeAudio(completeOnPlay = true) {
  const listeners = new Map<string, () => void>();
  const element = {
    src: "",
    playbackRate: 1,
    paused: true,
    play: vi.fn(async () => {
      if (completeOnPlay) listeners.get("ended")?.();
    }),
    pause: vi.fn(() => {
      element.paused = true;
    }),
    removeAttribute: vi.fn(),
    addEventListener: (type: string, listener: () => void) => {
      listeners.set(type, listener);
    },
    finish: () => listeners.get("ended")?.(),
  };
  return element as unknown as HTMLAudioElement & typeof element;
}

function fakeEngine(options: { readonly failVoice?: boolean } = {}) {
  return {
    sampleRate: 22050,
    synthesize: vi.fn(() => ({
      samples: new Int16Array([0, 100, -100, 0]),
      sampleRate: 22050,
      duration: 0.1,
      events: [],
    })),
    loadVoice: vi.fn(async (voice: string) => {
      if (options.failVoice === true) {
        throw new Error(`no voice ${voice}`);
      }
    }),
    dispose: vi.fn(),
  };
}

describe("eSpeak NG voice selection", () => {
  it("keeps an exact tag first", () => {
    expect(espeakVoiceCandidates("ja")[0]).toBe("ja");
    expect(primaryEspeakVoice("ja")).toBe("ja");
  });

  it("falls back from a regional variant to the base language", () => {
    expect(espeakVoiceCandidates("pt-BR")).toEqual(["pt-br", "pt"]);
    expect(espeakVoiceCandidates("de_AT")).toEqual(["de-at", "de"]);
  });

  it("maps script and register variants to real eSpeak voices", () => {
    expect(primaryEspeakVoice("zh-HK")).toBe("yue");
    expect(espeakVoiceCandidates("zh-TW")).toEqual(["cmn", "zh-tw", "zh"]);
    expect(primaryEspeakVoice("no")).toBe("nb");
  });

  it("defaults to English for an unknown or empty tag", () => {
    expect(primaryEspeakVoice("")).toBe("en");
  });
});

describe("local synth playback", () => {
  it("is unavailable on file:// where the engine cannot be fetched", () => {
    expect(
      createLocalSynth({ protocol: "file:", enabled: undefined }).available,
    ).toBe(false);
  });

  it("loads the engine from the generated synth assets and plays wav audio", async () => {
    const engine = fakeEngine();
    const element = fakeAudio();
    const createEspeak = vi.fn(
      async (_options: {
        readonly dataUrl: string;
        readonly wasmUrl: string;
      }) => engine,
    );
    const synth = createLocalSynth({
      enabled: true,
      baseUri: () => "https://example.test/app/",
      loadModule: async () => ({
        createEspeak,
        encodeWav: vi.fn(() => new Uint8Array([82, 73, 70, 70])),
      }),
      createObjectUrl: () => "blob:test",
      revokeObjectUrl: vi.fn(),
      createAudio: () => element,
    });

    await synth.speak("こんにちは", "ja", 3);

    expect(createEspeak).toHaveBeenCalledTimes(1);
    const options = createEspeak.mock.calls[0]?.[0] as {
      readonly dataUrl: string;
      readonly wasmUrl: string;
    };
    expect(options.dataUrl).toBe(
      "https://example.test/app/synth/espeak-ng-data/",
    );
    expect(options.wasmUrl.endsWith("espeak-ng.wasm")).toBe(true);
    expect(engine.loadVoice).toHaveBeenCalledWith("ja");
    expect(engine.synthesize).toHaveBeenCalledWith("こんにちは", {
      voice: "ja",
      endPause: true,
    });
    expect(element.playbackRate).toBe(2);
    expect(element.play).toHaveBeenCalled();
  });

  it("cancels active playback when a new phrase starts", async () => {
    const engine = fakeEngine();
    const firstElement = fakeAudio(false);
    const secondElement = fakeAudio(false);
    const elements = [firstElement, secondElement];
    const revokeObjectUrl = vi.fn();
    const synth = createLocalSynth({
      enabled: true,
      loadModule: async () => ({
        createEspeak: async () => engine,
        encodeWav: () => new Uint8Array([1]),
      }),
      createObjectUrl: () => "blob:test",
      revokeObjectUrl,
      createAudio: () => elements.shift() ?? fakeAudio(false),
    });

    const first = synth.speak("最初", "ja");
    await vi.waitFor(() => expect(engine.synthesize).toHaveBeenCalledTimes(1));
    const second = synth.speak("次", "ja");
    await expect(first).rejects.toMatchObject({ name: "AbortError" });
    // The old clip must stop sounding, not just settle its promise.
    expect(firstElement.pause).toHaveBeenCalled();
    expect(firstElement.removeAttribute).toHaveBeenCalledWith("src");
    await vi.waitFor(() => expect(engine.synthesize).toHaveBeenCalledTimes(2));
    synth.cancel();
    await expect(second).rejects.toMatchObject({ name: "AbortError" });
    expect(secondElement.pause).toHaveBeenCalled();
    expect(revokeObjectUrl).toHaveBeenCalled();
  });

  it("reports an actionable error when no voice matches", async () => {
    const synth = createLocalSynth({
      enabled: true,
      baseUri: () => "https://example.test/",
      loadModule: async () => ({
        createEspeak: async () => fakeEngine({ failVoice: true }),
        encodeWav: () => new Uint8Array(),
      }),
      createObjectUrl: () => "blob:test",
      revokeObjectUrl: vi.fn(),
      createAudio: () => fakeAudio(),
    });

    await expect(synth.speak("こんにちは", "ja")).rejects.toThrow(
      "No offline voice is available for ja",
    );
  });

  it("ignores blank text", async () => {
    const engine = fakeEngine();
    const synth = createLocalSynth({
      enabled: true,
      loadModule: async () => ({
        createEspeak: async () => engine,
        encodeWav: () => new Uint8Array(),
      }),
      createAudio: () => fakeAudio(),
    });

    await synth.speak("   ", "ja");
    expect(engine.synthesize).not.toHaveBeenCalled();
  });
});

describe("speech controller with the offline engine", () => {
  function localSynth(overrides: Partial<LocalSynth> = {}): LocalSynth {
    return {
      available: true,
      engine: "eSpeak NG (offline)",
      speak: vi.fn(async () => undefined),
      cancel: vi.fn(),
      dispose: vi.fn(),
      ...overrides,
    };
  }

  it("uses the offline engine before the device voice", async () => {
    const local = localSynth();
    const synthesis = {
      getVoices: () => [],
      cancel: vi.fn(),
      speak: vi.fn(),
    } as unknown as SpeechSynthesis;
    const controller = createSpeech({
      synthesis,
      Utterance: class {} as unknown as typeof SpeechSynthesisUtterance,
      local,
    });

    await controller.speak("こんにちは", "ja");

    expect(local.speak).toHaveBeenCalledWith("こんにちは", "ja", 1);
    expect(synthesis.speak).not.toHaveBeenCalled();
    expect(controller.engine).toBe("eSpeak NG (offline)");
  });

  it("falls back to the device voice when the offline engine fails", async () => {
    const local = localSynth({
      speak: vi.fn(async () => {
        throw new Error("engine failed");
      }),
    });
    class Utterance {
      lang = "";
      rate = 1;
      voice: SpeechSynthesisVoice | null = null;
      onend: (() => void) | null = null;
      onerror: ((event: { error: string }) => void) | null = null;
      constructor(readonly text: string) {}
    }
    const speak = vi.fn((utterance: Utterance) => utterance.onend?.());
    const synthesis = {
      getVoices: () => [{ lang: "ja-JP" }],
      cancel: vi.fn(),
      speak,
    } as unknown as SpeechSynthesis;
    const controller = createSpeech({
      synthesis,
      Utterance: Utterance as unknown as typeof SpeechSynthesisUtterance,
      local,
      voiceTimeoutMs: 0,
    });

    await expect(controller.speak("こんにちは", "ja")).resolves.toBeUndefined();
    expect(speak).toHaveBeenCalled();
  });

  it("does not fall back to the device voice after the offline phrase is canceled", async () => {
    const canceled = new Error("Speech playback was canceled.");
    canceled.name = "AbortError";
    const local = localSynth({
      speak: vi.fn(async () => {
        throw canceled;
      }),
    });
    const speak = vi.fn();
    const synthesis = {
      getVoices: () => [{ lang: "ja-JP" }],
      cancel: vi.fn(),
      speak,
    } as unknown as SpeechSynthesis;
    const controller = createSpeech({
      synthesis,
      Utterance: class {} as unknown as typeof SpeechSynthesisUtterance,
      local,
      voiceTimeoutMs: 0,
    });

    await expect(controller.speak("こんにちは", "ja")).rejects.toMatchObject({
      name: "AbortError",
    });
    expect(speak).not.toHaveBeenCalled();
  });

  it("works with the offline engine even when the device has no voices", async () => {
    const local = localSynth();
    const controller = createSpeech({
      synthesis: undefined,
      Utterance: undefined,
      local,
    });

    expect(controller.supported).toBe(true);
    await controller.speak("こんにちは", "ja");
    expect(local.speak).toHaveBeenCalled();
  });
});
