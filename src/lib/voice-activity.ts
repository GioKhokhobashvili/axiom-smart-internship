/** Once the speaker has started, this much unbroken silence ends the question. */
export const SILENCE_END_MS = 1500;
/** With no speech at all for this long, listening gives up instead of waiting forever. */
export const NO_SPEECH_TIMEOUT_MS = 20_000;
/** A recording that never rises above this level carried no usable microphone signal. */
export const SIGNAL_FLOOR = 0.003;

const MIN_START_LEVEL = 0.012;
const MAX_START_LEVEL = 0.08;
const START_HOLD_MS = 120;

export type SpeechVerdict = "waiting" | "speaking" | "ended" | "timeout";

/** Decides from input levels (RMS, 0–1) when a spoken question starts and ends. Silence alone never yields "ended". */
export function createSpeechDetector(startedAt: number) {
  let floor = SIGNAL_FLOOR;
  let gate = MIN_START_LEVEL;
  let loudSince: number | null = null;
  let quietSince: number | null = null;
  let started = false;
  let peak = 0;
  return {
    push(level: number, now: number): SpeechVerdict {
      peak = Math.max(peak, level);
      if (!started) {
        const threshold = Math.min(MAX_START_LEVEL, Math.max(MIN_START_LEVEL, floor * 3));
        if (level >= threshold) {
          loudSince ??= now;
          if (now - loudSince >= START_HOLD_MS) {
            started = true;
            gate = threshold * 0.6;
            return "speaking";
          }
        } else {
          loudSince = null;
          floor = floor * 0.9 + level * 0.1;
        }
        return now - startedAt >= NO_SPEECH_TIMEOUT_MS ? "timeout" : "waiting";
      }
      if (level >= gate) {
        quietSince = null;
        return "speaking";
      }
      quietSince ??= now;
      return now - quietSince >= SILENCE_END_MS ? "ended" : "speaking";
    },
    peak: () => peak,
    started: () => started,
  };
}
