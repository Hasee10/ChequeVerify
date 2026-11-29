import { describe, expect, it } from "vitest";
import { guideAnswer, guideIntro } from "../src/components/ui/WorkspaceAssistant";
import { PIP_MOTION } from "../src/components/ui/GuideCharacter3D";

describe("Pip, the local field guide", () => {
  it("opens with guidance for the page it is on", () => {
    expect(guideIntro("/")).toContain("Pip");
    expect(guideIntro("/verify")).toContain("not authenticity");
    expect(guideIntro("/recognize")).toContain("ATHN");
    expect(guideIntro("/benchmarks")).toContain("CER");
    expect(guideIntro("/dashboard")).toContain("Amount recognition");
    expect(guideIntro("/verify")).toContain("full cheque");
  });
  it("answers locally and never claims authenticity or fraud detection", () => {
    const answer = guideAnswer("Is this cheque authentic?");
    expect(answer).toContain("does not establish cheque authenticity");
  });
  it("uses gentle idle timing: slow breathing and occasional blinks", () => {
    expect(PIP_MOTION.breathSeconds).toBeGreaterThanOrEqual(3);
    expect(PIP_MOTION.blinkMinMs).toBeGreaterThanOrEqual(2000);
    expect(PIP_MOTION.blinkMaxMs).toBeGreaterThan(PIP_MOTION.blinkMinMs);
    expect(PIP_MOTION.greetSeconds).toBeLessThanOrEqual(3);
  });
});
