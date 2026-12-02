import { describe, expect, it } from "vitest";
import { initials } from "./ExerciseCard";

describe("initials", () => {
  it("takes the first letters of the first two words", () => {
    expect(initials("Barbell Bench Press")).toBe("BB");
    expect(initials("Pull-Up")).toBe("PU");
    expect(initials("Squat")).toBe("SQ");
    expect(initials("Lat Pulldown (Cable)")).toBe("LP");
  });
});
