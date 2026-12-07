import { describe, expect, it } from "vitest";
import { fill, formatSeconds, normalizeLanguage, translate, translationKeys } from "@/lib/i18n";

const allKeys = translationKeys;
const sameInEveryLanguage = new Set<string>(["auth.emailPlaceholder", "channel.api"]);

const requiredKeys = [
  "nav.overview",
  "landing.title1",
  "demo.send",
  "auth.error",
  "knowledge.success",
  "knowledge.updateFailed",
  "knowledge.firstFailed",
  "knowledge.errTooLarge",
] as const;

describe("Bilingual interface", () => {
  it("defaults unknown or missing language values to Georgian", () => {
    expect(normalizeLanguage(undefined)).toBe("ka");
    expect(normalizeLanguage("fr")).toBe("ka");
  });

  it("preserves an explicit English or Russian choice", () => {
    expect(normalizeLanguage("en")).toBe("en");
    expect(normalizeLanguage("ru")).toBe("ru");
  });

  it("has Russian copy for every interface string, with the same placeholders as Georgian", () => {
    for (const key of allKeys) {
      const russian = translate("ru", key);
      expect(russian.length, key).toBeGreaterThan(0);
      expect(russian.match(/\{\w+\}/g) ?? [], key).toEqual(
        translate("ka", key).match(/\{\w+\}/g) ?? [],
      );
      if (!sameInEveryLanguage.has(key)) expect(/[\u0400-\u04FF]/u.test(russian), key).toBe(true);
    }
  });

  it.each(requiredKeys)("provides distinct Georgian and English copy for %s", (key) => {
    expect(translate("ka", key).length).toBeGreaterThan(0);
    expect(translate("en", key).length).toBeGreaterThan(0);
    expect(translate("ka", key)).not.toBe(translate("en", key));
  });

  it("shows a response time in seconds with the Georgian unit", () => {
    expect(formatSeconds("ka", 3700)).toBe("3.7 წმ");
    expect(formatSeconds("en", 3700)).toBe("3.7 s");
    expect(formatSeconds("ru", 3700)).toBe("3.7 с");
  });

  it("names a citation by its real number", () => {
    expect(fill(translate("ka", "robot.openCitation"), { n: 2 })).toBe(
      "წყარო 2 — ამონარიდის ნახვა",
    );
  });
});
