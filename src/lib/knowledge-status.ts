/** What the manager sees for a knowledge source: still being prepared, usable, or waiting on them. */
export type SourceDisplayStatus = "processing" | "ready" | "attention";

type SourceState = { status: string; update_status?: string | null };

export function sourceDisplayStatus(source: SourceState): SourceDisplayStatus {
  if (source.status === "ready") {
    if (source.update_status === "failed") return "attention";
    if (source.update_status === "processing") return "processing";
    return "ready";
  }
  return source.status === "failed" ? "attention" : "processing";
}

/** A source can answer questions once any version of it has been activated, even while an update is pending or failed. */
export function isSearchable(source: SourceState): boolean {
  return source.status === "ready";
}

/** Counts for the builder: `ready` is every source the assistant can answer from, including one whose latest update failed. */
export function summarizeSources(
  sources: SourceState[],
): Record<SourceDisplayStatus, number> & { canTest: boolean } {
  const summary = { processing: 0, ready: 0, attention: 0, canTest: false };
  for (const source of sources) {
    const display = sourceDisplayStatus(source);
    if (isSearchable(source)) summary.ready += 1;
    if (display !== "ready") summary[display] += 1;
  }
  summary.canTest = summary.ready > 0;
  return summary;
}
