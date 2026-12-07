export type AuthErrorKey =
  "auth.weakPassword" | "auth.rateLimited" | "auth.emailNotConfirmed" | "auth.error";

/** Maps a sign-in or sign-up failure to the i18n key that names its real cause. */
export function authErrorKey(error: unknown): AuthErrorKey {
  const record =
    typeof error === "object" && error !== null ? (error as Record<string, unknown>) : {};
  const code = typeof record["code"] === "string" ? record["code"] : "";
  const status = typeof record["status"] === "number" ? record["status"] : 0;
  const message = typeof record["message"] === "string" ? record["message"].toLowerCase() : "";
  if (code === "weak_password" || message.includes("weak")) return "auth.weakPassword";
  if (code.includes("rate_limit") || status === 429) return "auth.rateLimited";
  if (code === "email_not_confirmed" || message.includes("not confirmed"))
    return "auth.emailNotConfirmed";
  return "auth.error";
}
