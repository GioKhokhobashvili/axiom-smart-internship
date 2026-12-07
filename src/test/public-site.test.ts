import { describe, expect, it } from "vitest";
import { customerOrigin, PUBLISHED_ORIGIN } from "@/lib/public-site";

const at = (origin: string) => customerOrigin({ origin, hostname: new URL(origin).hostname });

describe("address printed on the customer QR code", () => {
  it("uses the published address when the manager works in a preview or locally", () => {
    for (const origin of [
      "http://localhost:8080",
      "https://id-preview--2d1712dc-f23f-4fa9-b8f2-272bb235e633.lovable.app",
      "https://id-preview-6--2d1712dc-f23f-4fa9-b8f2-272bb235e633.lovable.app",
      "https://preview--axiom-smart-internship.lovable.app",
      "https://project--2d1712dc-f23f-4fa9-b8f2-272bb235e633-dev.lovable.app",
      "https://2d1712dc-f23f-4fa9-b8f2-272bb235e633.lovableproject.com",
    ])
      expect(at(origin)).toBe(PUBLISHED_ORIGIN);
  });
  it("keeps the address of a public site, including the business's own domain", () => {
    expect(at(PUBLISHED_ORIGIN)).toBe(PUBLISHED_ORIGIN);
    expect(at("https://chat.grandhotel.ge")).toBe("https://chat.grandhotel.ge");
  });
});
