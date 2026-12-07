import { describe, expect, it } from "vitest";
import { acceptsNewPassword, MIN_PASSWORD_LENGTH } from "@/lib/password-policy";

describe("simple account passwords", () => {
  it("accepts simple six-character passwords without mixed character classes", () => {
    expect(acceptsNewPassword("123456")).toBe(true);
    expect(acceptsNewPassword("aaaaaa")).toBe(true);
    expect(acceptsNewPassword("abcdef")).toBe(true);
  });
  it("retains the service minimum of six characters", () => {
    expect(MIN_PASSWORD_LENGTH).toBe(6);
    expect(acceptsNewPassword("12345")).toBe(false);
    expect(acceptsNewPassword("")).toBe(false);
  });
});
