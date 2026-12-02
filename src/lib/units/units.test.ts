import { describe, expect, it } from "vitest";
import {
  displayDistance,
  displayWeight,
  distanceInputToM,
  formatDistance,
  formatDuration,
  formatPace,
  formatVolume,
  formatWeight,
  kgToUnit,
  parseDuration,
  unitToKgIncrement,
  weightInputToKg,
  weightLabel,
} from "./index";

describe("weights", () => {
  it("kg values pass through, rounded to 2 dp", () => {
    expect(weightInputToKg(62.5, "kg")).toBe(62.5);
    expect(weightInputToKg(62.555, "kg")).toBe(62.56);
    expect(displayWeight(62.5, "kg")).toBe(62.5);
  });

  it("lb inputs snap to 0.25 lb and are stored as kg to 2 dp", () => {
    expect(weightInputToKg(135, "lb")).toBe(61.23);
    expect(weightInputToKg(45, "lb")).toBe(20.41);
    expect(weightInputToKg(2.6, "lb")).toBe(weightInputToKg(2.5, "lb"));
  });

  it("lb round-trips without drift for every 0.25 lb step up to 1000 lb", () => {
    for (let q = 0; q <= 4000; q++) {
      const lb = q / 4;
      expect(displayWeight(weightInputToKg(lb, "lb"), "lb")).toBe(lb);
    }
  });

  it("kg values shown in lb land on the 0.25 lb grid", () => {
    expect(displayWeight(60, "lb")).toBe(132.25);
    expect(displayWeight(20, "lb")).toBe(44);
    expect(kgToUnit(1, "lb")).toBeCloseTo(2.20462, 4);
  });

  it("formats with the unit and an optional sign", () => {
    expect(formatWeight(61.23, "lb")).toBe("135 lb");
    expect(formatWeight(62.5, "kg")).toBe("62.5 kg");
    expect(formatWeight(10, "kg", { sign: "+" })).toBe("+10 kg");
    expect(formatWeight(20, "kg", { sign: "-" })).toBe("−20 kg");
    expect(weightLabel("lb")).toBe("lb");
  });

  it("volume is a whole number in the chosen unit", () => {
    expect(formatVolume(1000, "kg")).toBe("1,000 kg");
    expect(formatVolume(1000, "lb")).toBe("2,205 lb");
  });

  it("converts a weight step typed in lb to kg", () => {
    expect(unitToKgIncrement(5, "lb")).toBe(2.27);
    expect(unitToKgIncrement(2.5, "kg")).toBe(2.5);
  });
});

describe("distances", () => {
  it("long distances in km or mi; stored in metres", () => {
    expect(distanceInputToM(5, "km")).toBe(5000);
    expect(distanceInputToM(3.1, "mi")).toBe(4988.97);
    expect(displayDistance(4988.97, "mi")).toBe(3.1);
    expect(displayDistance(5000, "km")).toBe(5);
    expect(formatDistance(5000, "km")).toBe("5 km");
    expect(formatDistance(1609.34, "mi")).toBe("1 mi");
  });

  it("short distances in m or yd (carries, sled pushes)", () => {
    expect(distanceInputToM(50, "km", "short")).toBe(50);
    expect(distanceInputToM(50, "mi", "short")).toBe(45.72);
    expect(displayDistance(45.72, "mi", "short")).toBe(50);
    expect(formatDistance(40, "km", "short")).toBe("40 m");
    expect(formatDistance(45.72, "mi", "short")).toBe("50 yd");
  });

  it("pace per km or per mile", () => {
    expect(formatPace(5000, 1500, "km")).toBe("5:00 /km");
    expect(formatPace(1609.344, 480, "mi")).toBe("8:00 /mi");
    expect(formatPace(0, 100, "km")).toBe("–");
  });
});

describe("durations", () => {
  it("formats seconds as m:ss or h:mm:ss", () => {
    expect(formatDuration(90)).toBe("1:30");
    expect(formatDuration(5)).toBe("0:05");
    expect(formatDuration(3723)).toBe("1:02:03");
  });

  it("parses m:ss, h:mm:ss or plain seconds", () => {
    expect(parseDuration("1:30")).toBe(90);
    expect(parseDuration("90")).toBe(90);
    expect(parseDuration("1:02:03")).toBe(3723);
    expect(parseDuration(" 0:45 ")).toBe(45);
    expect(parseDuration("")).toBeNull();
    expect(parseDuration("1:75")).toBeNull();
    expect(parseDuration("abc")).toBeNull();
    expect(parseDuration("-5")).toBeNull();
  });
});

describe("body weight", () => {
  it("shows kg as stored and lb to 1 dp, without the plate grid", async () => {
    const { displayBodyWeight, formatBodyWeight, bodyWeightInputToKg, bodyWeightDelta } = await import("./index");
    expect(displayBodyWeight(79.35, "kg")).toBe(79.35);
    expect(displayBodyWeight(79.35, "lb")).toBe(174.9);
    expect(formatBodyWeight(80, "lb")).toBe("176.4 lb");
    expect(formatBodyWeight(80, "kg")).toBe("80 kg");
    expect(bodyWeightInputToKg(165, "lb")).toBe(74.84);
    expect(displayBodyWeight(bodyWeightInputToKg(165, "lb"), "lb")).toBe(165);
    expect(bodyWeightInputToKg(79.456, "kg")).toBe(79.46);
    expect(bodyWeightDelta(0.5, "lb")).toBe("1.10");
    expect(bodyWeightDelta(-0.25, "kg")).toBe("-0.25");
  });
});
