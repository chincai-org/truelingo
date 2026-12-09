export const AUDIO_PLAYBACK_RATES = [0.5, 0.75, 1, 1.25, 1.5] as const;

export type AudioPlaybackRate = (typeof AUDIO_PLAYBACK_RATES)[number];

const DEFAULT_RATE: AudioPlaybackRate = 1;
let currentRate: AudioPlaybackRate = DEFAULT_RATE;

export function normalizePlaybackRate(value: unknown): AudioPlaybackRate {
  if (typeof value === "number") {
    return AUDIO_PLAYBACK_RATES.find((rate) => rate === value) ?? DEFAULT_RATE;
  }
  if (typeof value === "string") {
    const parsed = Number(value);
    return AUDIO_PLAYBACK_RATES.find((rate) => rate === parsed) ?? DEFAULT_RATE;
  }
  return DEFAULT_RATE;
}

export function getPlaybackRate(): AudioPlaybackRate {
  return currentRate;
}

export function setPlaybackRate(value: unknown): AudioPlaybackRate {
  currentRate = normalizePlaybackRate(value);
  return currentRate;
}
