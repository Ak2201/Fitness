// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { Scale } from "lucide-react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Sheet as WorkoutSheet } from "@/components/workout/Sheet";
import { Button, buttonVariants } from "./button";
import { Card } from "./card";
import { Chip } from "./chip";
import { EmptyState } from "./empty-state";
import { ListGroup, ListRow } from "./list";
import { ProgressBar, ProgressRing } from "./progress";
import { Segmented, segmentedItem } from "./segmented";
import { NativeSelect } from "./select";
import { Sheet } from "./sheet";
import { HeroNumber, StatGrid, StatTile } from "./stat";
import { StatusMessage } from "./status";

vi.mock("next/link", () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

afterEach(cleanup);

describe("Button", () => {
  it("is 44 px and orange with ink text by default; never white on orange", () => {
    const cls = buttonVariants();
    expect(cls).toContain("h-11");
    expect(cls).toContain("bg-brand");
    expect(cls).toContain("text-brand-foreground");
    expect(cls).not.toContain("text-white");
  });
  it("lets a link drop the box of whatever size it is given, and a className height win", () => {
    const link = buttonVariants({ variant: "link" }).split(" ");
    expect(link).toContain("h-auto");
    expect(link).not.toContain("h-11");
    expect(link).not.toContain("px-4");
    render(<Button className="h-12">Save</Button>);
    const btn = screen.getByRole("button", { name: "Save" });
    expect(btn.className.split(" ")).toContain("h-12");
    expect(btn.className.split(" ")).not.toContain("h-11");
  });
  it("has the new sizes and variants", () => {
    expect(buttonVariants({ size: "xl" })).toContain("h-14");
    expect(buttonVariants({ size: "lg" })).toContain("h-12");
    expect(buttonVariants({ size: "sm" })).toContain("h-9");
    expect(buttonVariants({ size: "icon-sm" })).toContain("after:-inset-1");
    expect(buttonVariants({ variant: "tonal" })).toContain("bg-brand-soft");
    expect(buttonVariants({ variant: "destructive-solid" })).toContain("text-destructive-foreground");
  });
});

describe("Card", () => {
  it("passes id and aria through and picks the tone of a tint card", () => {
    render(
      <Card variant="tint" tone="warning" id="note" aria-label="Heads up">
        Careful
      </Card>,
    );
    const card = screen.getByLabelText("Heads up");
    expect(card.id).toBe("note");
    expect(card.className).toContain("bg-warning-soft");
  });
});

describe("Segmented", () => {
  const options = [
    { value: 7, label: "7 days" },
    { value: 30, label: "30 days" },
    { value: 90, label: "90 days" },
  ] as const;

  it("is a radiogroup whose selected radio is checked and the only tab stop", () => {
    render(<Segmented label="Range" options={options} value={30} onChange={() => {}} />);
    const group = screen.getByRole("radiogroup", { name: "Range" });
    const radios = within(group).getAllByRole("radio");
    expect(radios.map((r) => r.getAttribute("aria-checked"))).toEqual(["false", "true", "false"]);
    expect(radios.map((r) => r.tabIndex)).toEqual([-1, 0, -1]);
    expect(screen.getByRole("radio", { name: "30 days" }).className).toContain("bg-card");
  });

  it("selects on click and with the arrow, Home and End keys (wrapping)", () => {
    const onChange = vi.fn();
    render(<Segmented label="Range" options={options} value={90} onChange={onChange} />);
    fireEvent.click(screen.getByRole("radio", { name: "7 days" }));
    expect(onChange).toHaveBeenLastCalledWith(7);
    const group = screen.getByRole("radiogroup");
    fireEvent.keyDown(group, { key: "ArrowRight" });
    expect(onChange).toHaveBeenLastCalledWith(7); // wraps from the last to the first
    expect(document.activeElement).toBe(screen.getByRole("radio", { name: "7 days" }));
    fireEvent.keyDown(group, { key: "ArrowLeft" });
    expect(onChange).toHaveBeenLastCalledWith(30);
    fireEvent.keyDown(group, { key: "Home" });
    expect(onChange).toHaveBeenLastCalledWith(7);
    fireEvent.keyDown(group, { key: "End" });
    expect(onChange).toHaveBeenLastCalledWith(90);
    onChange.mockClear();
    fireEvent.keyDown(group, { key: "a" });
    expect(onChange).not.toHaveBeenCalled();
  });

  it("gives class helpers for existing tabs and links", () => {
    expect(segmentedItem(true)).toContain("shadow-card");
    expect(segmentedItem(false)).toContain("text-muted-foreground");
  });
});

describe("Chip", () => {
  it("is a toggle button that reports its state and is ink when selected", () => {
    const onClick = vi.fn();
    render(
      <>
        <Chip selected onClick={onClick}>
          Chest
        </Chip>
        <Chip>Back</Chip>
      </>,
    );
    const chest = screen.getByRole("button", { name: "Chest" });
    expect(chest.getAttribute("aria-pressed")).toBe("true");
    expect(chest.className).toContain("bg-foreground");
    expect(screen.getByRole("button", { name: "Back" }).getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(chest);
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});

describe("ProgressRing", () => {
  const progress = (c: HTMLElement) => c.querySelector('[data-slot="ring-progress"]')!;
  const circumference = 2 * Math.PI * ((100 - 10) / 2);

  it("draws the value as a share of the circle and names itself", () => {
    const { container } = render(
      <ProgressRing value={0.25} size={100} stroke={10} label="Calories: 500 of 2,000">
        <span>1,500</span>
      </ProgressRing>,
    );
    const ring = screen.getByRole("img", { name: "Calories: 500 of 2,000" });
    expect(ring.textContent).toBe("1,500");
    expect(Number(progress(container).getAttribute("stroke-dasharray"))).toBeCloseTo(circumference, 5);
    expect(Number(progress(container).getAttribute("stroke-dashoffset"))).toBeCloseTo(circumference * 0.75, 5);
    expect(container.querySelector("svg")!.getAttribute("aria-hidden")).toBe("true");
  });

  it("clamps what it draws to 0–1 and treats a bad number as empty", () => {
    const over = render(<ProgressRing value={1.4} size={100} stroke={10} />);
    expect(Number(progress(over.container).getAttribute("stroke-dashoffset"))).toBeCloseTo(0, 5);
    const under = render(<ProgressRing value={-2} size={100} stroke={10} />);
    expect(Number(progress(under.container).getAttribute("stroke-dashoffset"))).toBeCloseTo(circumference, 5);
    const nan = render(<ProgressRing value={Number.NaN} size={100} stroke={10} />);
    expect(Number(progress(nan.container).getAttribute("stroke-dashoffset"))).toBeCloseTo(circumference, 5);
  });

  it("uses the tone colour, and the warning colour when over target; no role without a label", () => {
    const water = render(<ProgressRing value={0.5} tone="water" />);
    expect(progress(water.container).getAttribute("stroke")).toBe("var(--water)");
    expect(water.container.querySelector("[role]")).toBeNull();
    const over = render(<ProgressRing value={1.2} over />);
    expect(progress(over.container).getAttribute("stroke")).toBe("var(--warning)");
  });
});

describe("ProgressBar", () => {
  it("is a progressbar with a 0–100 value", () => {
    render(<ProgressBar value={0.426} label="Protein" />);
    const bar = screen.getByRole("progressbar", { name: "Protein" });
    expect(bar.getAttribute("aria-valuenow")).toBe("43");
    expect((bar.firstElementChild as HTMLElement).style.width).toBe("43%");
  });
  it("clamps, and has no role when decorative", () => {
    const { container } = render(<ProgressBar value={3} decorative />);
    expect(screen.queryByRole("progressbar")).toBeNull();
    expect((container.querySelector('[data-slot="bar-fill"]') as HTMLElement).style.width).toBe("100%");
  });
});

describe("ListGroup / ListRow", () => {
  it("renders links, buttons and plain rows as list items", () => {
    const onClick = vi.fn();
    render(
      <ListGroup label="Plan" aria-label="Plan links">
        <ListRow href="/coach" title="Coach" subtitle="Ask anything" icon={<Scale />} />
        <ListRow onClick={onClick} title="Rename" />
        <ListRow title="Version" value="v3" />
        <ListRow href="/gone" title="Delete" destructive />
      </ListGroup>,
    );
    const list = screen.getByRole("list", { name: "Plan links" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(4);
    expect(screen.getByRole("heading", { level: 2, name: "Plan" })).toBeTruthy();
    const coach = screen.getByRole("link", { name: "Coach Ask anything" });
    expect(coach.getAttribute("href")).toBe("/coach");
    expect(coach.querySelectorAll("svg")).toHaveLength(2); // the icon and the chevron
    fireEvent.click(screen.getByRole("button", { name: "Rename" }));
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(screen.getByText("v3").closest("a, button")).toBeNull();
    expect(screen.getByRole("link", { name: "Delete" }).querySelector("svg")).toBeNull(); // no chevron on destructive rows
  });
});

describe("StatGrid / StatTile / HeroNumber", () => {
  it("is a description list whose label and value share a parent", () => {
    const { container } = render(
      <StatGrid aria-label="Totals">
        <StatTile label="Volume" value="1,440 kg" hint="This week" />
        <StatTile label="Workouts" value={3} href="/workout/history" />
      </StatGrid>,
    );
    const dl = container.querySelector("dl")!;
    expect(dl.getAttribute("aria-label")).toBe("Totals");
    const dt = screen.getByText("Volume").closest("dt")!;
    expect(dt.parentElement!.querySelector("dd")!.textContent).toBe("1,440 kgThis week");
    expect(screen.getByRole("link", { name: "Workouts" }).getAttribute("href")).toBe("/workout/history");
  });
  it("shows a hero value with its unit and label", () => {
    const { container } = render(<HeroNumber value="1,240" unit="kcal" label="left today" />);
    expect(container.textContent).toBe("1,240kcalleft today");
  });
});

describe("StatusMessage / EmptyState / NativeSelect", () => {
  it("adds no role unless one is passed", () => {
    render(<StatusMessage tone="success">Saved.</StatusMessage>);
    expect(screen.queryByRole("status")).toBeNull();
    cleanup();
    render(
      <StatusMessage tone="success" role="status" id="saved">
        Saved.
      </StatusMessage>,
    );
    const status = screen.getByRole("status");
    expect(status.textContent).toBe("Saved.");
    expect(status.id).toBe("saved");
    cleanup();
    render(
      <StatusMessage tone="error" role="alert">
        Could not save.
      </StatusMessage>,
    );
    expect(screen.getByRole("alert").className).toContain("text-danger-text");
  });
  it("frames the screen's own sentence and action", () => {
    render(
      <EmptyState icon={Scale} action={<button type="button">Add</button>}>
        Finished workouts will show up here.
      </EmptyState>,
    );
    expect(screen.getByText("Finished workouts will show up here.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Add" })).toBeTruthy();
  });
  it("is a real select that keeps its id, label and value", () => {
    const onChange = vi.fn();
    render(
      <>
        <label htmlFor="folder">Folder</label>
        <NativeSelect id="folder" value="b" onChange={onChange}>
          <option value="a">A</option>
          <option value="b">B</option>
        </NativeSelect>
      </>,
    );
    const select = screen.getByLabelText("Folder") as HTMLSelectElement;
    expect(select.value).toBe("b");
    fireEvent.change(select, { target: { value: "a" } });
    expect(onChange).toHaveBeenCalledTimes(1);
  });
});

describe("Sheet", () => {
  it("is the same component from the old workout path", () => {
    expect(WorkoutSheet).toBe(Sheet);
  });

  it("is a dialog named by its title that shows content only while open and closes from the Close button", () => {
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
      this.setAttribute("open", "");
    };
    HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
      this.removeAttribute("open");
    };
    const onClose = vi.fn();
    const { rerender } = render(
      <WorkoutSheet open={false} onClose={onClose} title="Options">
        <p>Inside</p>
      </WorkoutSheet>,
    );
    expect(screen.queryByText("Inside")).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
    rerender(
      <WorkoutSheet open onClose={onClose} title="Options" description="Pick one">
        <p>Inside</p>
      </WorkoutSheet>,
    );
    const dialog = screen.getByRole("dialog", { name: "Options" });
    expect(within(dialog).getByText("Inside")).toBeTruthy();
    expect(within(dialog).getByText("Pick one")).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
