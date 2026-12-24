// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const createPlan = vi.fn();
vi.mock("./actions", () => ({ createPlan: (...args: unknown[]) => createPlan(...args) }));

const { OnboardingWizard } = await import("./OnboardingWizard");

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 1, 10, 0, 0)); // 1 Dec 2026, local time
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  createPlan.mockReset();
  createPlan.mockResolvedValue(undefined); // real action redirects on success
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

/** The confirm step ignores submits in its first half second; move the frozen clock past that. */
const settle = () => vi.setSystemTime(new Date(2026, 11, 1, 10, 0, 2));
const heading = () => screen.getByRole("heading", { level: 1 }).textContent;
const next = (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole("button", { name: /next/i }));

async function completeAboutAndBody(user: ReturnType<typeof userEvent.setup>) {
  fireEvent.change(screen.getByLabelText("Date of birth"), { target: { value: "1996-06-15" } });
  await user.click(screen.getByRole("radio", { name: "Male" }));
  await user.type(screen.getByLabelText("Height"), "180");
  await user.click(screen.getByRole("radio", { name: /Moderately active/ }));
  await next(user);
  await waitFor(() => expect(heading()).toBe("Your body now"));

  await user.type(screen.getByLabelText("Current weight"), "80");
  await next(user);
  await waitFor(() => expect(heading()).toBe("Your goal"));
}

describe("OnboardingWizard", () => {
  it("in lb: shows and takes pounds, but the plan uses kg", async () => {
    const user = userEvent.setup();
    render(<OnboardingWizard initial={{ weightKg: 80 }} today="2026-12-01" unit="lb" />);
    fireEvent.change(screen.getByLabelText("Date of birth"), { target: { value: "1996-06-15" } });
    await user.click(screen.getByRole("radio", { name: "Male" }));
    await user.type(screen.getByLabelText("Height"), "180");
    await user.click(screen.getByRole("radio", { name: /Moderately active/ }));
    await next(user);
    await waitFor(() => expect(heading()).toBe("Your body now"));
    expect((screen.getByLabelText("Current weight") as HTMLInputElement).value).toBe("176.4"); // 80 kg
    await next(user);
    await waitFor(() => expect(heading()).toBe("Your goal"));
    await user.click(screen.getByRole("radio", { name: /Lose fat/ }));
    await user.type(screen.getByLabelText("Target weight"), "158.7"); // ≈ 72 kg
    await user.type(screen.getByLabelText("Timeline"), "16");
    expect(screen.getByText(/1\.10 lb per week/)).toBeTruthy();
  });

  it("walks all five steps and submits the answers", async () => {
    const user = userEvent.setup();
    render(<OnboardingWizard initial={{}} today="2026-12-01" />);
    expect(heading()).toBe("About you");
    expect(screen.getByText("Step 1 of 5")).toBeTruthy();

    await completeAboutAndBody(user);

    await user.click(screen.getByRole("radio", { name: /Lose fat/ }));
    await user.type(screen.getByLabelText("Target weight"), "72");
    await user.type(screen.getByLabelText("Timeline"), "16");
    expect(screen.getByText(/0\.50 kg per week/)).toBeTruthy();
    expect(screen.getByText("Sustainable pace.")).toBeTruthy();
    await next(user);
    await waitFor(() => expect(heading()).toBe("Training"));

    await user.click(screen.getByRole("radio", { name: /Intermediate/ }));
    // Training focus (Phase 19): Muscle is picked by default; choose Strength.
    expect((screen.getByRole("radio", { name: /^Muscle/ }) as HTMLInputElement).checked).toBe(true);
    await user.click(screen.getByRole("radio", { name: /^Strength/ }));
    // Gym days: Mon, Tue, Thu, Fri by default → swap Friday for Saturday.
    const gym = within(screen.getByRole("group", { name: /Which days can you go to the gym/ }));
    await user.click(gym.getByRole("checkbox", { name: "Friday" }));
    await user.click(gym.getByRole("checkbox", { name: "Saturday" }));
    await user.click(screen.getByRole("checkbox", { name: "Badminton" }));
    const badminton = within(screen.getByRole("group", { name: "Badminton days" }));
    await user.click(badminton.getByRole("checkbox", { name: "Saturday" }));
    await user.click(badminton.getByRole("checkbox", { name: "Sunday" }));
    await next(user);
    await waitFor(() => expect(heading()).toBe("Confirm"));

    // Client-side preview uses the same pure functions as the server.
    expect(screen.getByText(/2,209 kcal/)).toBeTruthy();
    expect(screen.getByText(/Protein 144 g · Fat 61 g · Carbs 271 g/)).toBeTruthy();
    expect(screen.getByText("This is not medical advice.")).toBeTruthy();
    expect(screen.getByText(/Mon, Tue, Thu, Sat · 60 min/)).toBeTruthy();
    expect(screen.getByText("Badminton (Sat, Sun)")).toBeTruthy();
    expect(screen.getByText("Strength")).toBeTruthy();

    // A tap right as the step appears is ignored (no accidental skip past review)…
    await user.click(screen.getByRole("button", { name: "Generate my plan" }));
    expect(createPlan).not.toHaveBeenCalled();
    // …a deliberate tap after a moment submits.
    settle();
    await user.click(screen.getByRole("button", { name: "Generate my plan" }));
    await waitFor(() => expect(createPlan).toHaveBeenCalledTimes(1));
    const [values, today] = createPlan.mock.calls[0];
    expect(today).toBe("2026-12-01");
    expect(values).toMatchObject({
      dateOfBirth: "1996-06-15",
      sex: "male",
      heightCm: 180,
      activityLevel: "moderate",
      weightKg: 80,
      goal: "lose",
      targetType: "weight",
      targetWeightKg: 72,
      timelineWeeks: 16,
      trainingDays: 4,
      minutesPerSession: 60,
      experienceLevel: "intermediate",
      trainingFocus: "strength",
      cardioTypes: ["badminton"],
      gymDays: [1, 2, 4, 6],
      cardioDays: { badminton: [6, 7] },
    });
  });

  it("needs at least one gym day", async () => {
    const user = userEvent.setup();
    render(
      <OnboardingWizard
        today="2026-12-01"
        initial={{ dateOfBirth: "1996-06-15", sex: "male", heightCm: 180, activityLevel: "moderate", weightKg: 80, goal: "maintain", experienceLevel: "beginner", gymDays: [3], trainingDays: 1 }}
      />,
    );
    for (const title of ["Your body now", "Your goal", "Training"]) {
      await next(user);
      await waitFor(() => expect(heading()).toBe(title));
    }
    await user.click(screen.getByRole("checkbox", { name: "Wednesday" }));
    await next(user);
    await waitFor(() => expect(screen.getByText("Pick at least one gym day")).toBeTruthy());
    expect(heading()).toBe("Training");
  });

  it("blocks Next and shows errors when step 1 is empty", async () => {
    const user = userEvent.setup();
    render(<OnboardingWizard initial={{}} today="2026-12-01" />);
    await next(user);
    await waitFor(() => expect(screen.getAllByRole("alert").length).toBeGreaterThan(0));
    expect(heading()).toBe("About you");
  });

  it("rejects an under-13 date of birth on step 1", async () => {
    const user = userEvent.setup();
    render(<OnboardingWizard initial={{}} today="2026-12-01" />);
    fireEvent.change(screen.getByLabelText("Date of birth"), { target: { value: "2020-01-01" } });
    await next(user);
    await waitFor(() => expect(screen.getByText("Age must be between 13 and 100")).toBeTruthy());
  });

  it("catches a 'lose' target above current weight on the goal step", async () => {
    const user = userEvent.setup();
    render(<OnboardingWizard initial={{}} today="2026-12-01" />);
    await completeAboutAndBody(user);
    await user.click(screen.getByRole("radio", { name: /Lose fat/ }));
    await user.type(screen.getByLabelText("Target weight"), "85");
    await user.type(screen.getByLabelText("Timeline"), "10");
    await next(user);
    await waitFor(() => expect(screen.getByText("Target must be below your current weight")).toBeTruthy());
    expect(heading()).toBe("Your goal");
  });

  it("warns about an aggressive rate and blocks an unrealistic one", async () => {
    const user = userEvent.setup();
    render(<OnboardingWizard initial={{}} today="2026-12-01" />);
    await completeAboutAndBody(user);
    await user.click(screen.getByRole("radio", { name: /Lose fat/ }));
    await user.type(screen.getByLabelText("Target weight"), "72");
    await user.type(screen.getByLabelText("Timeline"), "8"); // 1 kg/week > 1% of 80 kg
    expect(screen.getByText(/hard to sustain/)).toBeTruthy();

    await user.clear(screen.getByLabelText("Timeline"));
    await user.type(screen.getByLabelText("Timeline"), "3"); // 2.67 kg/week
    expect(screen.getByText(/isn't realistic/)).toBeTruthy();
    await next(user);
    await waitFor(() =>
      expect(document.getElementById("timelineWeeks-error")?.textContent).toMatch(/Choose a longer timeline/),
    );
    expect(heading()).toBe("Your goal");
  });

  it("maintain needs no target or timeline", async () => {
    const user = userEvent.setup();
    render(<OnboardingWizard initial={{}} today="2026-12-01" />);
    await completeAboutAndBody(user);
    await user.click(screen.getByRole("radio", { name: /Maintain/ }));
    expect(screen.queryByLabelText("Target weight")).toBeNull();
    await next(user);
    await waitFor(() => expect(heading()).toBe("Training"));
  });

  it("shows a server error and jumps back to the field's step", async () => {
    createPlan.mockResolvedValue({ error: "Some answers need another look.", fieldErrors: { heightCm: "Height must be at least 100" } });
    const user = userEvent.setup();
    render(
      <OnboardingWizard
        today="2026-12-01"
        initial={{
          dateOfBirth: "1996-06-15",
          sex: "male",
          heightCm: 180,
          activityLevel: "moderate",
          weightKg: 80,
          goal: "maintain",
          experienceLevel: "beginner",
        }}
      />,
    );
    for (const title of ["Your body now", "Your goal", "Training", "Confirm"]) {
      await next(user);
      await waitFor(() => expect(heading()).toBe(title));
    }
    settle();
    await user.click(screen.getByRole("button", { name: "Generate my plan" }));
    await waitFor(() => expect(heading()).toBe("About you"));
    expect(screen.getByText("Height must be at least 100")).toBeTruthy();
    expect(screen.getByText("Some answers need another look.")).toBeTruthy();
  });
});
