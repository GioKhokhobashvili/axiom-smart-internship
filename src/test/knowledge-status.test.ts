import { describe, expect, it } from "vitest";
import { sourceDisplayStatus, summarizeSources } from "@/lib/knowledge-status";
import { resolveTestFault } from "@/lib/test-faults";

describe("Knowledge source status shown to the manager", () => {
  it("shows a first upload as processing until it is ready", () => {
    expect(sourceDisplayStatus({ status: "uploading" })).toBe("processing");
    expect(sourceDisplayStatus({ status: "processing" })).toBe("processing");
    expect(sourceDisplayStatus({ status: "ready", update_status: null })).toBe("ready");
  });

  it("flags a failed first upload and a failed update as needing attention", () => {
    expect(sourceDisplayStatus({ status: "failed" })).toBe("attention");
    expect(sourceDisplayStatus({ status: "ready", update_status: "failed" })).toBe("attention");
  });

  it("offers the robot test only once a source is ready", () => {
    expect(summarizeSources([]).canTest).toBe(false);
    expect(summarizeSources([{ status: "processing" }, { status: "failed" }]).canTest).toBe(false);
    expect(summarizeSources([{ status: "processing" }, { status: "ready" }]).canTest).toBe(true);
  });

  it("keeps the robot test available when an update failed, because the last guide is still searchable", () => {
    const summary = summarizeSources([{ status: "ready", update_status: "failed" }]);
    expect(summary).toMatchObject({ attention: 1, ready: 1, canTest: true });
  });
});

describe("Controlled failure for test runs", () => {
  it("is honoured on the development server only when the test header asks for it", () => {
    expect(resolveTestFault({ dev: true, header: "embedding" })).toBe("embedding");
    expect(resolveTestFault({ dev: true, header: null })).toBeNull();
    expect(resolveTestFault({ dev: true, header: "anything-else" })).toBeNull();
  });

  it("is never honoured in a published build", () => {
    expect(resolveTestFault({ dev: false, header: "embedding" })).toBeNull();
  });
});
