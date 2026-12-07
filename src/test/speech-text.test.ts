import { describe, expect, it } from "vitest";
import { speechText } from "@/lib/speech-text";

describe("spoken answers", () => {
  it("keeps Georgian facts and removes visual citations", () => {
    expect(speechText("**საუზმე** მთავრდება 11:00-ზე [2]. ტრანსფერი ღირს 85 ლარი [1].")).toBe(
      "საუზმე მთავრდება 11:00-ზე . ტრანსფერი ღირს 85 ლარი .",
    );
  });
  it("removes grouped citations so no source numbers are spoken", () => {
    expect(
      speechText(
        "საუზმე 11:00-მდეა, ტრანსფერი 85 ლარი ღირს [1, 2]. ჩექაუთი 12:00-ზეა [2][3] [4,5,6].",
      ),
    ).toBe("საუზმე 11:00-მდეა, ტრანსფერი 85 ლარი ღირს . ჩექაუთი 12:00-ზეა  .");
  });
  it("keeps English answers intact", () => {
    expect(speechText("Breakfast ends at 11:00.")).toBe("Breakfast ends at 11:00.");
  });
});
