// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { KG_PER_LB } from "@/lib/units";
import { PlateSettingsProvider } from "./PlateSettings";
import { PlatesSheet } from "./PlatesSheet";

afterEach(cleanup);
const noop = () => {};
const bars = () => within(screen.getByRole("group", { name: "Bar weight" })).getAllByRole("button").map((b) => b.textContent);

describe("PlatesSheet", () => {
  it("without settings uses the standard plates and bars", () => {
    render(<PlatesSheet open onClose={noop} weightKg={100} unit="kg" />);
    expect(bars()).toEqual(["20 kg bar", "15 kg bar", "10 kg bar"]);
    expect(screen.getByText("Each side: 25 + 15 kg")).toBeTruthy();
  });

  it("uses your plates and bars from the provider (first bar is the default)", () => {
    render(
      <PlateSettingsProvider kit={{ plates: { kg: [5, 20], lb: [45] }, bars: { kg: [15, 20], lb: [45] } }}>
        <PlatesSheet open onClose={noop} weightKg={75} unit="kg" />
      </PlateSettingsProvider>,
    );
    expect(bars()).toEqual(["15 kg bar", "20 kg bar"]);
    expect(screen.getByText("Each side: 20 + 5 + 5 kg")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "20 kg bar" }));
    expect(screen.getByText("Each side: 20 + 5 kg")).toBeTruthy();
    expect(screen.getByText("5 kg can't be made with your plates.")).toBeTruthy();
  });

  it("props win over the provider, and the lb lists are used in pounds", () => {
    render(
      <PlateSettingsProvider kit={{ plates: { kg: [20], lb: [45, 25] }, bars: { kg: [20], lb: [35] } }}>
        <PlatesSheet open onClose={noop} weightKg={135 * KG_PER_LB} unit="lb" />
        <PlatesSheet open onClose={noop} weightKg={135 * KG_PER_LB} unit="lb" plates={[45]} bars={[45]} />
      </PlateSettingsProvider>,
    );
    expect(screen.getByText("Each side: 25 + 25 lb")).toBeTruthy();
    expect(screen.getByText("Each side: 45 lb")).toBeTruthy();
  });
});
