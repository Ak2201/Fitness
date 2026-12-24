// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { bodyEstimates, type BodyEstimateInput } from "@/lib/progress/bodyEstimates";
import type { MeasurementRow } from "@/lib/progress/measurements";
import { BodyEstimatesCard } from "./BodyEstimatesCard";

afterEach(cleanup);

const row = (date: string, v: Partial<Omit<MeasurementRow, "date">>): MeasurementRow => ({
  date,
  waist: null,
  chest: null,
  hips: null,
  arm: null,
  thigh: null,
  neck: null,
  shoulders: null,
  forearm: null,
  calf: null,
  ...v,
});
const input: BodyEstimateInput = {
  sex: "male",
  heightCm: 180,
  ageYears: 30,
  weighIns: [{ date: "2026-12-20", weightKg: 80, bodyFatPct: null }],
  measurements: [row("2026-11-01", { waist: 92, neck: 40 }), row("2026-12-10", { waist: 90, neck: 40 })],
};
const show = (i: Partial<BodyEstimateInput>, unit: "kg" | "lb" = "kg") =>
  render(<BodyEstimatesCard estimates={bodyEstimates({ ...input, ...i })} unit={unit} />);

describe("BodyEstimatesCard", () => {
  it("shows all three estimates, the body-fat trend table and the disclaimer", () => {
    show({});
    expect(screen.getByRole("heading", { name: "Body estimates" })).toBeTruthy();
    expect(screen.getAllByText("18.4 %")).toHaveLength(2); // the estimate and the newest trend row
    expect(screen.getByText(/often ±3–4 %/)).toBeTruthy();
    expect(screen.getByText("24.7")).toBeTruthy();
    expect(screen.getByText(/Healthy range for your height: 59\.9 kg–80\.7 kg/)).toBeTruthy();
    expect(screen.getByText(/BMI ignores muscle/)).toBeTruthy();
    expect(screen.getByText(/from the Navy estimate \(18\.4 %, 10 Dec 2026\)/)).toBeTruthy();
    expect(screen.getByText("Body fat over time")).toBeTruthy();
    expect(screen.getAllByRole("row")).toHaveLength(3);
    expect(screen.getByText(/This is not medical advice\./)).toBeTruthy();
    expect(screen.queryByText(/Below the usual healthy range/)).toBeNull();
  });

  it("shows weights in the user's unit", () => {
    show({}, "lb");
    expect(screen.getByText(/Healthy range for your height: 132\.1 lb–177\.9 lb/)).toBeTruthy();
  });

  it("empty states: what to add, and where", () => {
    show({ measurements: [], weighIns: [] });
    expect(screen.getByText("Add waist and neck to your measurements to see this.")).toBeTruthy();
    expect(screen.getAllByText("Log a weigh-in to see this.")).toHaveLength(2);
    expect(screen.queryByText("Body fat over time")).toBeNull();
    cleanup();

    show({ heightCm: null, sex: null });
    expect(screen.getByText(/Add your height and sex in/)).toBeTruthy();
    expect(screen.getAllByRole("link", { name: "Profile" })[0].getAttribute("href")).toBe("/more/profile");
    cleanup();

    show({ sex: "female" });
    expect(screen.getByText("Add hips to your measurements to see this.")).toBeTruthy();
    cleanup();

    show({ measurements: [row("2026-12-01", { waist: 90 }), row("2026-12-02", { neck: 40 })] });
    expect(screen.getByText("Measure waist and neck on the same day to see this.")).toBeTruthy();
    expect(screen.getByText(/Needs a body-fat number/)).toBeTruthy();
  });

  it("flags low results instead of hiding them", () => {
    show({ measurements: [row("2026-12-10", { waist: 72, neck: 40 })], weighIns: [{ date: "2026-12-20", weightKg: 55, bodyFatPct: null }] });
    expect(screen.getAllByText(/Below the usual healthy range/)).toHaveLength(2);
    expect(screen.queryByText(/lower than a body can be/)).toBeNull();
    cleanup();
    show({ measurements: [row("2026-12-10", { waist: 68, neck: 42 })] });
    expect(screen.getAllByText(/lower than a body can be/)).toHaveLength(2); // the Navy row and the FFMI built on it
  });

  it("flags measurements that can't give an estimate", () => {
    show({ measurements: [row("2026-12-10", { waist: 38, neck: 40 })] });
    expect(screen.getByText(/isn't larger than your neck/)).toBeTruthy();
  });

  it("under 18: adult ranges don't apply and no FFMI", () => {
    show({ ageYears: 16 });
    expect(screen.getByText("Adult ranges don't apply under 18.")).toBeTruthy();
    expect(screen.queryByText(/Healthy range for your height/)).toBeNull();
    expect(screen.getByText("Not shown under 18.")).toBeTruthy();
    expect(screen.getByText(/made for adults/)).toBeTruthy();
  });
});
