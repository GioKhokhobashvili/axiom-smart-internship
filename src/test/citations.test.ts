import { describe, expect, it } from "vitest";
import { keepCitedSources, splitCitations } from "@/lib/citations";

describe("Citations in a reply", () => {
  it("links each marker to the passage with the same number", () => {
    expect(
      splitCitations("Breakfast ends at 10:30. [1] The transfer costs 90 GEL. [2]", 2),
    ).toEqual([
      { type: "text", text: "Breakfast ends at 10:30. " },
      { type: "citation", index: 0, label: "[1]" },
      { type: "text", text: " The transfer costs 90 GEL. " },
      { type: "citation", index: 1, label: "[2]" },
    ]);
  });

  it("splits a grouped marker into one link per passage", () => {
    expect(
      splitCitations("Both. [1, 3]", 3).filter((segment) => segment.type === "citation"),
    ).toEqual([
      { type: "citation", index: 0, label: "[1]" },
      { type: "citation", index: 2, label: "[3]" },
    ]);
  });

  it("never links a marker that has no matching passage", () => {
    expect(splitCitations("Ends at 10:30. [4]", 2)).toEqual([
      { type: "text", text: "Ends at 10:30. [4]" },
    ]);
    expect(splitCitations("Ends at 10:30. [0]", 2)).toEqual([
      { type: "text", text: "Ends at 10:30. [0]" },
    ]);
    expect(splitCitations("Ends at 10:30. [1]", 0)).toEqual([
      { type: "text", text: "Ends at 10:30. [1]" },
    ]);
  });
});

describe("passages sent to a guest", () => {
  it("keeps only cited passages and renumbers the markers to match", () => {
    const result = keepCitedSources("Breakfast ends at 11:00 [3]. Transfer costs 85 GEL [1, 3].", [
      "transfer",
      "staff rota",
      "breakfast",
    ]);
    expect(result.sources).toEqual(["breakfast", "transfer"]);
    expect(result.content).toBe("Breakfast ends at 11:00 [1]. Transfer costs 85 GEL [2, 1].");
  });
  it("sends no passage when the reply cites none, and drops markers that point nowhere", () => {
    const result = keepCitedSources("I do not know [7].", ["internal note"]);
    expect(result.sources).toEqual([]);
    expect(result.content).toBe("I do not know.");
  });
});
