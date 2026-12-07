import { describe, expect, it } from "vitest";
import { authErrorKey } from "@/lib/auth-errors";

describe("authErrorKey", () => {
  it("names a weak password instead of a generic credentials error", () => {
    expect(
      authErrorKey({
        code: "weak_password",
        status: 422,
        message: "Password is known to be weak and easy to guess, please choose a different one.",
      }),
    ).toBe("auth.weakPassword");
  });
  it("names rate limiting", () => {
    expect(authErrorKey({ code: "over_email_send_rate_limit", status: 429, message: "x" })).toBe(
      "auth.rateLimited",
    );
  });
  it("names an unconfirmed email", () => {
    expect(
      authErrorKey({ code: "email_not_confirmed", status: 400, message: "Email not confirmed" }),
    ).toBe("auth.emailNotConfirmed");
  });
  it("falls back to the credentials message", () => {
    expect(
      authErrorKey({
        code: "invalid_credentials",
        status: 400,
        message: "Invalid login credentials",
      }),
    ).toBe("auth.error");
  });
});
