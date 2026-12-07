import { describe, expect, it } from "vitest";
import { createSpeechDetector, type SpeechVerdict } from "@/lib/voice-activity";

/** Feeds level segments in 50 ms steps and returns the verdict after each segment. */
function run(segments: [level: number, ms: number][]) {
  const detector = createSpeechDetector(0);
  let now = 0;
  const verdicts: SpeechVerdict[] = [];
  for (const [level, ms] of segments) {
    let verdict: SpeechVerdict = "waiting";
    for (let elapsed = 0; elapsed < ms; elapsed += 50) {
      now += 50;
      verdict = detector.push(level, now);
    }
    verdicts.push(verdict);
  }
  return { verdicts, detector };
}

describe("hands-free end of question", () => {
  it("ends the question after 1.5 seconds of continuous silence once speech has begun", () => {
    const { verdicts } = run([
      [0.002, 500],
      [0.1, 1000],
      [0.002, 1450],
      [0.002, 100],
    ]);
    expect(verdicts).toEqual(["waiting", "speaking", "speaking", "ended"]);
  });
  it("does not cut a sentence at a short pause", () => {
    const { verdicts } = run([
      [0.1, 800],
      [0.002, 1000],
      [0.1, 800],
      [0.002, 1000],
    ]);
    expect(verdicts).toEqual(["speaking", "speaking", "speaking", "speaking"]);
  });
  it("never treats silence as a question, and gives up after 20 seconds", () => {
    const { verdicts, detector } = run([
      [0.002, 19_900],
      [0.002, 100],
    ]);
    expect(verdicts).toEqual(["waiting", "timeout"]);
    expect(detector.started()).toBe(false);
  });
  it("ignores a click shorter than speech", () => {
    const { verdicts } = run([
      [0.002, 500],
      [0.2, 50],
      [0.002, 3000],
    ]);
    expect(verdicts).toEqual(["waiting", "waiting", "waiting"]);
  });
});
