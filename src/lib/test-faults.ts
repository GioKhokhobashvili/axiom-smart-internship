/** Request header a test run sets to make one knowledge update fail on purpose. */
export const TEST_FAULT_HEADER = "x-axiom-test-fault";
export type TestFault = "embedding";

/**
 * Controlled failures exist only on the development server used for Preview checks.
 * A published build never honours the header, and no screen offers it.
 */
export function resolveTestFault(input: {
  dev: boolean;
  header: string | null | undefined;
}): TestFault | null {
  if (!input.dev) return null;
  return input.header === "embedding" ? "embedding" : null;
}
