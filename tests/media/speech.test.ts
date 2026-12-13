import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createSpeechController,
  sharedLocalSynth,
} from "../../src/media/speech";

class FakeUtterance {
  readonly text: string;
  lang = "";
  rate = 1;
  voice: SpeechSynthesisVoice | null = null;
  onend: ((event: SpeechSynthesisEvent) => void) | null = null;
  onerror: ((event: SpeechSynthesisErrorEvent) => void) | null = null;

  constructor(text: string) {
    this.text = text;
  }
}

const Utterance = FakeUtterance as unknown as typeof SpeechSynthesisUtterance;

const japaneseVoice = {
  default: true,
  lang: "ja-JP",
  localService: true,
  name: "Test Japanese",
  voiceURI: "test-ja",
} as SpeechSynthesisVoice;

function fakeSynthesis(options: {
  readonly voices?: readonly SpeechSynthesisVoice[];
  readonly error?: string;
}) {
  let voices = [...(options.voices ?? [])];
  const listeners = new Set<() => void>();
  const synthesis = {
    getVoices: () => voices,
    cancel: vi.fn(),
    speak: vi.fn((utterance: SpeechSynthesisUtterance) => {
      if (options.error !== undefined) {
        utterance.onerror?.({
          error: options.error,
        } as SpeechSynthesisErrorEvent);
        return;
      }
      utterance.onend?.({} as SpeechSynthesisEvent);
    }),
    addEventListener: (type: string, listener: EventListener) => {
      if (type === "voiceschanged") {
        listeners.add(listener as unknown as () => void);
      }
    },
    removeEventListener: (type: string, listener: EventListener) => {
      if (type === "voiceschanged") {
        listeners.delete(listener as unknown as () => void);
      }
    },
  } as unknown as SpeechSynthesis;

  return {
    synthesis,
    setVoices(next: readonly SpeechSynthesisVoice[]) {
      voices = [...next];
    },
    emitVoicesChanged() {
      for (const listener of listeners) {
        listener();
      }
    },
  };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("speech controller", () => {
  it("reuses one offline engine for every view", () => {
    expect(sharedLocalSynth()).toBe(sharedLocalSynth());
  });

  it("reports unsupported when the API is missing", async () => {
    const controller = createSpeechController({
      synthesis: undefined,
      Utterance: undefined,
    });

    expect(controller.supported).toBe(false);
    await expect(controller.speak("あ", "ja")).rejects.toThrow(
      "Speech synthesis is not available",
    );
  });

  it("speaks with the matching language voice", async () => {
    const fake = fakeSynthesis({ voices: [japaneseVoice] });
    const controller = createSpeechController({
      synthesis: fake.synthesis,
      Utterance,
      voiceTimeoutMs: 0,
    });

    await controller.speak(" あ ", "ja", 5);

    const utterance = vi.mocked(fake.synthesis.speak).mock
      .calls[0]?.[0] as FakeUtterance;
    expect(utterance.text).toBe("あ");
    expect(utterance.lang).toBe("ja");
    expect(utterance.rate).toBe(2);
    expect(utterance.voice).toBe(japaneseVoice);
  });

  it("waits for asynchronously populated voices", async () => {
    vi.useFakeTimers();
    const fake = fakeSynthesis({ voices: [] });
    const controller = createSpeechController({
      synthesis: fake.synthesis,
      Utterance,
      voiceTimeoutMs: 1000,
    });

    const promise = controller.speak("あ", "ja");
    fake.setVoices([japaneseVoice]);
    fake.emitVoicesChanged();

    await expect(promise).resolves.toBeUndefined();
  });

  it("explains that no system voices are installed", async () => {
    vi.useFakeTimers();
    const fake = fakeSynthesis({ voices: [] });
    const controller = createSpeechController({
      synthesis: fake.synthesis,
      Utterance,
      voiceTimeoutMs: 1000,
    });

    const promise = controller.speak("あ", "ja");
    const assertion = expect(promise).rejects.toThrow(
      "No system speech voices are installed",
    );
    await vi.advanceTimersByTimeAsync(1000);
    await assertion;
  });

  it("reports the actual offline failure when device speech also has no voices", async () => {
    const local = {
      available: true,
      engine: "eSpeak NG (offline)",
      speak: vi.fn(async () => {
        throw new Error("Japanese voice data failed to load.");
      }),
      cancel: vi.fn(),
      dispose: vi.fn(),
    };
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const fake = fakeSynthesis({ voices: [] });
    const controller = createSpeechController({
      synthesis: fake.synthesis,
      Utterance,
      local,
      voiceTimeoutMs: 0,
    });

    await expect(controller.speak("あ", "ja")).rejects.toThrow(
      "Offline pronunciation failed: Japanese voice data failed to load. No system speech voices are installed.",
    );
  });
  it("maps browser speech errors to actionable messages", async () => {
    const cases: readonly [string, string][] = [
      ["not-allowed", "blocked speech playback"],
      ["synthesis-unavailable", "No system speech service"],
      ["language-unavailable", "No system voice for this language"],
      ["voice-unavailable", "selected system voice is unavailable"],
      ["synthesis-failed", "could not play this text"],
      ["audio-busy", "Audio is busy"],
      ["network", "needs a network connection"],
      ["unknown", "Speech playback failed"],
    ];

    for (const [error, message] of cases) {
      const fake = fakeSynthesis({
        voices: [japaneseVoice],
        error,
      });
      const controller = createSpeechController({
        synthesis: fake.synthesis,
        Utterance,
        voiceTimeoutMs: 0,
      });
      await expect(controller.speak("あ", "ja")).rejects.toThrow(message);
    }
  });

  it("cancels device speech before the offline engine starts", async () => {
    const local = {
      available: true,
      engine: "eSpeak NG (offline)",
      speak: vi.fn(async () => {}),
      cancel: vi.fn(),
      dispose: vi.fn(),
    };
    const fake = fakeSynthesis({ voices: [japaneseVoice] });
    const controller = createSpeechController({
      synthesis: fake.synthesis,
      Utterance,
      local,
      voiceTimeoutMs: 0,
    });

    await controller.speak("あ", "ja");

    expect(fake.synthesis.cancel).toHaveBeenCalled();
    expect(local.speak).toHaveBeenCalledWith("あ", "ja", 1);
  });

  it("rejects an interrupted device utterance as canceled", async () => {
    const utterances: SpeechSynthesisUtterance[] = [];
    const synthesis = {
      getVoices: () => [japaneseVoice],
      cancel: vi.fn(),
      speak: vi.fn((utterance: SpeechSynthesisUtterance) => {
        utterances.push(utterance);
      }),
    } as unknown as SpeechSynthesis;
    const local = {
      available: false,
      engine: "eSpeak NG (offline)",
      speak: vi.fn(),
      cancel: vi.fn(),
      dispose: vi.fn(),
    };
    const controller = createSpeechController({
      synthesis,
      Utterance,
      local,
      voiceTimeoutMs: 0,
    });

    const first = controller.speak("あ", "ja");
    const firstRejects = expect(first).rejects.toMatchObject({
      name: "AbortError",
    });
    await vi.waitFor(() => expect(utterances).toHaveLength(1));

    const second = controller.speak("い", "ja");
    await firstRejects;
    await vi.waitFor(() => expect(utterances).toHaveLength(2));

    utterances[1]?.onend?.({} as SpeechSynthesisEvent);
    await expect(second).resolves.toBeUndefined();
  });

  it("does nothing for blank text", async () => {
    const fake = fakeSynthesis({ voices: [japaneseVoice] });
    const controller = createSpeechController({
      synthesis: fake.synthesis,
      Utterance,
      voiceTimeoutMs: 0,
    });

    await expect(controller.speak("   ", "ja")).resolves.toBeUndefined();
    expect(fake.synthesis.speak).not.toHaveBeenCalled();
  });
});
