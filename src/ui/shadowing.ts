import { createSpeechController } from "../media/speech";
import { createAudioPlayer } from "./audio-player";
import { el } from "./dom";

export interface ShadowingOptions {
  readonly languageId: string;
  /** Reading to speak. Absent when the content supplies no safe reading. */
  readonly speechText?: string;
  readonly referenceUrl?: string;
}

/**
 * Listen–repeat surface. It records locally for comparison but does not score
 * pronunciation. Nothing is uploaded or persisted.
 */
export function createShadowingPanel(options: ShadowingOptions): HTMLElement {
  const speech = createSpeechController();
  const referenceUrl = options.referenceUrl;
  const speechText = options.speechText;
  const status = el("p", {
    className: "muted",
    text: "Play the reference, then record your own voice and compare.",
    attributes: { role: "status", "aria-live": "polite" },
  });
  const error = el("p", {
    className: "form-error",
    attributes: { role: "alert" },
  });
  error.hidden = true;

  const speechButton = el("button", {
    className: "button button--secondary",
    text: "Play pronunciation",
    attributes: { type: "button" },
  });
  speechButton.hidden =
    speechText === undefined || !speech.supported || referenceUrl !== undefined;
  speechButton.addEventListener("click", () => {
    if (speechText === undefined) {
      return;
    }
    error.hidden = true;
    speechButton.disabled = true;
    status.textContent = speech.supported
      ? `Playing pronunciation with ${speech.engine}…`
      : "Speech playback is not available in this browser.";
    void speech
      .speak(speechText, options.languageId)
      .then(() => {
        status.textContent =
          "Pronunciation finished. Record your own voice next.";
      })
      .catch((reason: unknown) => {
        status.textContent = "";
        error.hidden = false;
        error.textContent =
          reason instanceof Error
            ? reason.message
            : "Speech playback failed on this device.";
      })
      .finally(() => {
        speechButton.disabled = false;
      });
  });

  const record = el("button", {
    className: "button",
    text: "Record my voice",
    attributes: { type: "button" },
  });
  const stop = el("button", {
    className: "button button--secondary",
    text: "Stop recording",
    attributes: { type: "button" },
  });
  stop.hidden = true;
  const ownAudio = el("audio", {
    className: "shadowing__playback",
    attributes: { controls: "", "aria-label": "My recording" },
  });
  ownAudio.hidden = true;
  const clear = el("button", {
    className: "button button--secondary",
    text: "Delete recording",
    attributes: { type: "button" },
  });
  clear.hidden = true;

  let recorder: MediaRecorder | undefined;
  let stream: MediaStream | undefined;
  let recordingUrl: string | undefined;
  let chunks: Blob[] = [];
  let disposed = false;

  const supported =
    typeof MediaRecorder !== "undefined" &&
    typeof navigator !== "undefined" &&
    navigator.mediaDevices?.getUserMedia !== undefined;
  const capabilityNote = el("p", { className: "muted" });
  const unavailable: string[] = [];
  if (!speech.supported && referenceUrl === undefined) {
    unavailable.push("speech playback");
  }
  if (!supported) {
    unavailable.push("microphone recording");
  }
  capabilityNote.hidden = unavailable.length === 0;
  capabilityNote.textContent = `This browser does not provide ${unavailable.join(" or ")}. Any available reference recording can still be played.`;
  if (!supported) {
    record.disabled = true;
    record.title = "Recording is not available in this browser.";
  }

  const cleanupRecording = (): void => {
    if (recordingUrl !== undefined) {
      URL.revokeObjectURL(recordingUrl);
      recordingUrl = undefined;
    }
    ownAudio.removeAttribute("src");
    ownAudio.hidden = true;
    clear.hidden = true;
    chunks = [];
  };

  const stopTracks = (): void => {
    for (const track of stream?.getTracks() ?? []) {
      track.stop();
    }
    stream = undefined;
  };

  const cleanup = (): void => {
    disposed = true;
    if (recorder?.state === "recording") {
      recorder.stop();
    }
    recorder = undefined;
    stopTracks();
    cleanupRecording();
    speech.cancel();
  };
  window.addEventListener("hashchange", cleanup, { once: true });

  record.addEventListener("click", () => {
    error.hidden = true;
    cleanupRecording();
    void navigator.mediaDevices
      .getUserMedia({ audio: true })
      .then((mediaStream) => {
        if (disposed) {
          for (const track of mediaStream.getTracks()) {
            track.stop();
          }
          return;
        }
        stream = mediaStream;
        chunks = [];
        try {
          recorder = new MediaRecorder(mediaStream);
        } catch {
          throw new Error("This browser cannot create an audio recording.");
        }
        recorder.addEventListener("dataavailable", (event) => {
          if (event.data.size > 0) {
            chunks.push(event.data);
          }
        });
        recorder.addEventListener("stop", () => {
          if (disposed) {
            stopTracks();
            return;
          }
          const blob = new Blob(chunks, {
            type: recorder?.mimeType || "audio/webm",
          });
          recordingUrl = URL.createObjectURL(blob);
          ownAudio.src = recordingUrl;
          ownAudio.hidden = false;
          clear.hidden = false;
          record.hidden = false;
          stop.hidden = true;
          status.textContent =
            "Recording ready. Play it back and compare with the reference.";
          stopTracks();
        });
        recorder.start();
        record.hidden = true;
        stop.hidden = false;
        status.textContent = "Recording… speak clearly, then stop.";
      })
      .catch((reason: unknown) => {
        if (disposed) {
          return;
        }
        stopTracks();
        record.hidden = false;
        stop.hidden = true;
        status.textContent = "";
        error.textContent =
          reason instanceof Error
            ? `Microphone access failed: ${reason.message}`
            : "Microphone access failed.";
        error.hidden = false;
      });
  });

  stop.addEventListener("click", () => {
    if (recorder?.state === "recording") {
      recorder.stop();
    } else {
      stop.hidden = true;
      record.hidden = false;
    }
  });

  clear.addEventListener("click", () => {
    cleanupRecording();
    status.textContent = "Recording deleted. You can record again.";
  });

  const children: HTMLElement[] = [
    el("h3", { className: "panel__title", text: "Shadowing" }),
    el("p", {
      className: "muted",
      text: "Listen, repeat aloud, and compare your recording. Recordings stay in this page and are never uploaded.",
    }),
  ];
  if (speechText !== undefined) {
    children.push(
      el("p", { className: "muted" }, [
        "Plays: ",
        el("span", {
          text: speechText,
          attributes: { lang: options.languageId },
        }),
      ]),
    );
  }
  if (referenceUrl !== undefined) {
    children.push(
      createAudioPlayer({
        sources: [referenceUrl],
        label: "Reference pronunciation",
        onError: () => {
          speechButton.hidden = speechText === undefined || !speech.supported;
        },
      }),
    );
  }
  if (speechText === undefined && referenceUrl === undefined) {
    children.push(
      el("p", {
        className: "muted",
        text: "This item has no reading the speech engine can speak. You can still record and compare.",
      }),
    );
  }
  children.push(
    el("div", { className: "button-row" }, [speechButton, record, stop, clear]),
    ownAudio,
    capabilityNote,
    status,
    error,
  );
  return el("section", { className: "panel shadowing" }, children);
}
