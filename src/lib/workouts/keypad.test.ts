import { describe, expect, it } from "vitest";
import { canStep, decimalsFor, nextCell, plateStep, pressKey, stepValue, type KeypadKind } from "./keypad";

const type = (kind: KeypadKind, keys: string[], start = "", fresh = true) => {
  let text = start;
  let f = fresh;
  for (const k of keys) {
    text = pressKey(text, k as Parameters<typeof pressKey>[1], kind, f);
    f = false;
  }
  return text;
};

describe("decimalsFor", () => {
  it("allows two decimals for weight and distance (0.25 lb, 1.25 kg), none for reps and time", () => {
    expect(decimalsFor("weight")).toBe(2);
    expect(decimalsFor("distance")).toBe(2);
    expect(decimalsFor("reps")).toBe(0);
    expect(decimalsFor("duration")).toBe(0);
  });
});

describe("pressKey", () => {
  it("replaces the value with the first key after opening, then appends", () => {
    expect(type("weight", ["1", "2"], "60")).toBe("12");
    expect(type("weight", ["1", "2"], "60", false)).toBe("6012");
  });
  it("types a decimal weight and stops at two decimals", () => {
    expect(type("weight", ["1", "2", ".", "5"])).toBe("12.5");
    expect(type("weight", ["1", ".", "2", "5", "7"])).toBe("1.25");
    expect(type("weight", [".", "5"])).toBe("0.5");
    expect(type("weight", ["1", ".", "."])).toBe("1.");
  });
  it("keeps reps whole", () => {
    expect(type("reps", ["1", ".", "2"])).toBe("12");
  });
  it("drops a leading zero", () => {
    expect(type("reps", ["0", "8"])).toBe("8");
    expect(type("weight", ["0", ".", "5"])).toBe("0.5");
  });
  it("caps the length", () => {
    expect(type("reps", ["1", "2", "3", "4", "5"])).toBe("1234");
    expect(type("weight", ["1", "2", "3", "4", "5", "6"]).length).toBeLessThanOrEqual(5);
  });
  it("backspace removes the last character down to empty", () => {
    expect(type("weight", ["backspace"], "12.5", false)).toBe("12.");
    expect(type("weight", ["backspace", "backspace", "backspace"], "1.", true)).toBe("");
  });
  it("types times with a colon and two-digit seconds", () => {
    expect(type("duration", ["1", ":", "3", "0"])).toBe("1:30");
    expect(type("duration", ["1", ":", "3", "0", "5"])).toBe("1:30");
    expect(type("duration", [":", "4", "5"])).toBe("0:45");
    expect(type("duration", ["1", ":", ":"])).toBe("1:");
    expect(type("duration", ["1", ":", "0", "2", ":", "0", "3"])).toBe("1:02:03");
    expect(type("duration", ["9", "0"])).toBe("90");
  });
  it("ignores a colon outside times and a decimal point in times", () => {
    expect(type("weight", ["1", ":"])).toBe("1");
    expect(type("duration", ["1", "."])).toBe("1");
  });
});

describe("plateStep", () => {
  it("is the smallest pair of plates", () => {
    expect(plateStep([25, 20, 15, 10, 5, 2.5, 1.25], "kg")).toBe(2.5);
    expect(plateStep([45, 35, 25, 10, 5, 2.5], "lb")).toBe(5);
    expect(plateStep([20, 0.5, 10], "kg")).toBe(1);
  });
  it("falls back to 2.5 kg / 5 lb", () => {
    expect(plateStep([], "kg")).toBe(2.5);
    expect(plateStep([0, -1], "lb")).toBe(5);
  });
});

describe("stepValue", () => {
  it("adds or takes off a step", () => {
    expect(stepValue("60", "", 2.5, "weight")).toBe("62.5");
    expect(stepValue("62.5", "", -2.5, "weight")).toBe("60");
    expect(stepValue("8", "", 1, "reps")).toBe("9");
  });
  it("starts from the target shown when the cell is empty", () => {
    expect(stepValue("", "60", 2.5, "weight")).toBe("62.5");
    expect(stepValue("", "", 1, "reps")).toBe("1");
  });
  it("never goes below zero", () => {
    expect(stepValue("1", "", -2.5, "weight")).toBe("0");
    expect(stepValue("0", "", -1, "reps")).toBe("0");
  });
  it("keeps reps whole and avoids float noise", () => {
    expect(stepValue("0.1", "", 0.2, "weight")).toBe("0.3");
    expect(stepValue("7.6", "", 1, "reps")).toBe("9");
  });
  it("only weight and reps have steps", () => {
    expect(canStep("weight")).toBe(true);
    expect(canStep("reps")).toBe(true);
    expect(canStep("distance")).toBe(false);
    expect(canStep("duration")).toBe(false);
  });
});

describe("nextCell", () => {
  it("moves to the following cell in reading order, null after the last", () => {
    expect(nextCell(["a", "b", "c"], "a")).toBe("b");
    expect(nextCell(["a", "b", "c"], "c")).toBeNull();
    expect(nextCell(["a", "b"], "x")).toBeNull();
  });
});
