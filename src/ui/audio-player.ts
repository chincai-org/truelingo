import {
  AUDIO_PLAYBACK_RATES,
  getPlaybackRate,
  normalizePlaybackRate,
  setPlaybackRate,
} from "../media/playback";
import { el } from "./dom";

export interface AudioPlayerOptions {
  readonly sources: readonly string[];
  readonly label?: string;
  readonly showRate?: boolean;
  /** Called when the element cannot load or play the source. */
  readonly onError?: () => void;
}

const playingAudios = new Set<HTMLAudioElement>();

/**
 * Stops every player that is still audible. Route changes and new exercise
 * cards call this so a detached audio element cannot keep playing.
 */
export function pauseAllAudio(): void {
  for (const audio of [...playingAudios]) {
    audio.pause();
  }
  playingAudios.clear();
}

/**
 * Small audio surface shared by listening exercises, item references, and
 * shadowing. Playback speed is a session preference rather than content data.
 */
export function createAudioPlayer(options: AudioPlayerOptions): HTMLElement {
  const label = options.label ?? "Audio";
  const audio = el("audio", {
    className: "audio-player__element",
    attributes: {
      controls: "",
      // Defer metadata and media requests until the learner presses play.
      // Object URLs are created on demand by the media resolver.
      preload: "none",
      loading: "lazy",
      "aria-label": label,
    },
  });
  const source = options.sources[0];
  if (source !== undefined) {
    audio.src = source;
  }
  audio.playbackRate = getPlaybackRate();

  // Only one clip should speak at a time. This also makes the shared playback
  // speed controls predictable when a page contains several references.
  audio.addEventListener("play", () => {
    for (const other of playingAudios) {
      if (other !== audio) {
        other.pause();
      }
    }
    playingAudios.add(audio);
  });
  audio.addEventListener("pause", () => {
    playingAudios.delete(audio);
  });
  audio.addEventListener("ended", () => {
    playingAudios.delete(audio);
  });

  const status = el("p", {
    className: "form-error audio-player__error",
    attributes: { role: "alert" },
  });
  status.hidden = true;
  audio.addEventListener("error", () => {
    status.textContent = "This audio could not be played on this device.";
    status.hidden = false;
    options.onError?.();
  });

  const replay = el("button", {
    className: "button button--secondary audio-player__replay",
    text: "Replay",
    attributes: { type: "button" },
  });
  replay.addEventListener("click", () => {
    status.hidden = true;
    try {
      audio.currentTime = 0;
      void audio.play().catch(() => {
        status.textContent = "Playback was blocked. Press play in the player.";
        status.hidden = false;
      });
    } catch {
      status.textContent = "This audio could not be played on this device.";
      status.hidden = false;
    }
  });

  const controls: HTMLElement[] = [replay];
  if (options.showRate !== false) {
    const select = el("select", {
      className: "form-input audio-player__rate",
      attributes: { "aria-label": `${label} playback speed` },
    });
    for (const rate of AUDIO_PLAYBACK_RATES) {
      const rateOption = el("option", {
        text: `${rate}×`,
        attributes: { value: String(rate) },
      });
      if (rate === getPlaybackRate()) {
        rateOption.selected = true;
      }
      select.append(rateOption);
    }
    select.addEventListener("change", () => {
      const rate = setPlaybackRate(normalizePlaybackRate(select.value));
      audio.playbackRate = rate;
    });
    controls.push(
      el("label", { className: "audio-player__speed" }, [
        el("span", { text: "Speed" }),
        select,
      ]),
    );
  }

  return el("div", { className: "audio-player" }, [
    audio,
    el("div", { className: "audio-player__controls" }, controls),
    status,
  ]);
}
