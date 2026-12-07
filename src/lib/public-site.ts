/** The published address customers use. Printed QR codes must never point at a preview. */
export const PUBLISHED_ORIGIN = "https://axiom-smart-internship.lovable.app";

const PREVIEW_SUFFIXES = [".lovable.app", ".gpt-eng.com", ".gptengineer.run"];
const LIVE_PREVIEW_SUFFIXES = [".lovableproject.com", ".lovableproject-dev.com"];

/** True for local development and preview builds, which visitors cannot be sent to. */
export function isPreviewHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (host === "localhost" || host === "127.0.0.1" || host === "[::1]") return true;
  if (LIVE_PREVIEW_SUFFIXES.some((suffix) => host.endsWith(suffix))) return true;
  if (!PREVIEW_SUFFIXES.some((suffix) => host.endsWith(suffix))) return false;
  const first = host.split(".")[0] ?? "";
  return (
    /^(?:id-preview|preview)(?:-[a-z0-9]+)?--.+$/.test(first) ||
    /^live--[0-9a-f-]{36}(?:-thr[_-][a-z0-9]+)?$/.test(first) ||
    /^project--.+-dev$/.test(first)
  );
}

/** The origin a customer link is built on: the page's own when it is public, otherwise the published one. */
export function customerOrigin(location: { hostname: string; origin: string }): string {
  return isPreviewHost(location.hostname) ? PUBLISHED_ORIGIN : location.origin;
}
