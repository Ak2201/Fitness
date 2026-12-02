import { describe, expect, it } from "vitest";
import { restNextLabel } from "./restNext";

describe("restNextLabel", () => {
  it("outside a superset: the same exercise's next set", () => {
    expect(restNextLabel([{ name: "Bench Press", next: "set 2 · 60 kg × 8" }], 0)).toBe("Next: set 2 · 60 kg × 8");
    expect(restNextLabel([{ name: "Bench Press", next: undefined }], 0)).toBeUndefined();
  });

  it("after the last exercise of a superset: back to the first one with sets left, named", () => {
    const group = [
      { name: "Bench Press", next: "set 2 · 60 kg × 8" },
      { name: "Barbell Row", next: "set 2 · 50 kg × 10" },
    ];
    expect(restNextLabel(group, 1)).toBe("Next: Bench Press set 2 · 60 kg × 8");
  });

  it("skips exercises in the group that are finished", () => {
    const group = [
      { name: "Bench Press", next: undefined },
      { name: "Fly", next: "set 3 · 12 kg × 12" },
      { name: "Barbell Row", next: "set 3 · 50 kg × 10" },
    ];
    expect(restNextLabel(group, 2)).toBe("Next: Fly set 3 · 12 kg × 12");
  });

  it("names the saved exercise itself when it's the only one with sets left", () => {
    const group = [
      { name: "Bench Press", next: undefined },
      { name: "Barbell Row", next: "set 4 · 50 kg × 10" },
    ];
    expect(restNextLabel(group, 1)).toBe("Next: Barbell Row set 4 · 50 kg × 10");
  });

  it("nothing left in the group: no hint", () => {
    expect(restNextLabel([{ name: "A", next: undefined }, { name: "B", next: undefined }], 1)).toBeUndefined();
  });
});
