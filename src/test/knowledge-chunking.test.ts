import { describe, expect, it } from "vitest";
import { chunkText } from "@/lib/ai-service";

describe("Knowledge chunking", () => {
  it("returns no chunks for unreadable empty content", () => {
    expect(chunkText("  \n\n ")).toEqual([]);
  });

  it("keeps short business knowledge intact", () => {
    expect(chunkText("Breakfast is served from 07:30 to 11:00.")).toEqual([
      "Breakfast is served from 07:30 to 11:00.",
    ]);
  });

  it("splits long content into bounded, overlapping searchable chunks", () => {
    const chunks = chunkText("A".repeat(2400), 1000, 100);
    expect(chunks.length).toBe(3);
    expect(chunks.every((chunk) => chunk.length <= 1000)).toBe(true);
    expect(chunks[0]?.slice(-100)).toBe(chunks[1]?.slice(0, 100));
  });
});
