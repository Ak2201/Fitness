import { describe, expect, it } from "vitest";
import { goalIssues, makeOnboardingSchema, type OnboardingValues } from "./onboarding";

const TODAY = "2026-12-01";
const schema = makeOnboardingSchema(TODAY);

const valid: OnboardingValues = {
  displayName: "Arun",
  dateOfBirth: "1996-06-15",
  sex: "male",
  heightCm: 180,
  activityLevel: "moderate",
  weightKg: 80,
  bodyFatPct: 22,
  goal: "lose",
  targetType: "weight",
  targetWeightKg: 72,
  timelineWeeks: 16,
  trainingDays: 4,
  gymDays: [1, 2, 4, 5],
  minutesPerSession: 60,
  experienceLevel: "intermediate",
  trainingFocus: "muscle",
  cardioTypes: ["walking", "badminton"],
};

function issuesFor(values: unknown) {
  const r = schema.safeParse(values);
  if (r.success) return [];
  return r.error.issues.map((i) => i.path.join("."));
}

describe("onboarding schema", () => {
  it("accepts a complete valid cut", () => {
    expect(schema.safeParse(valid).success).toBe(true);
  });

  it("accepts maintain without target or timeline", () => {
    const maintain = { ...valid, goal: "maintain", targetWeightKg: undefined, timelineWeeks: undefined };
    expect(schema.safeParse(maintain).success).toBe(true);
  });

  it("accepts a body-fat target with a current body-fat value", () => {
    expect(
      schema.safeParse({ ...valid, targetType: "bodyFat", targetWeightKg: undefined, targetBodyFatPct: 15 })
        .success,
    ).toBe(true);
  });

  it("training focus (Phase 19): missing means 'muscle', the four values pass, anything else is rejected", () => {
    const parsed = schema.safeParse({ ...valid, trainingFocus: undefined });
    expect(parsed.success && parsed.data.trainingFocus).toBe("muscle");
    for (const f of ["muscle", "strength", "fat_loss", "general"]) expect(schema.safeParse({ ...valid, trainingFocus: f }).success).toBe(true);
    expect(issuesFor({ ...valid, trainingFocus: "cardio" })).toEqual(["trainingFocus"]);
  });

  it("allows an empty display name and no cardio", () => {
    expect(schema.safeParse({ ...valid, displayName: undefined, cardioTypes: [] }).success).toBe(true);
  });

  it.each([
    ["dateOfBirth", { dateOfBirth: "2027-01-01" }],
    ["dateOfBirth", { dateOfBirth: "2014-01-01" }], // age 12
    ["dateOfBirth", { dateOfBirth: "1920-01-01" }], // age 106
    ["dateOfBirth", { dateOfBirth: "15/06/1996" }],
    ["heightCm", { heightCm: 99 }],
    ["heightCm", { heightCm: 251 }],
    ["weightKg", { weightKg: 24 }],
    ["weightKg", { weightKg: Number.NaN }],
    ["bodyFatPct", { bodyFatPct: 71 }],
    ["trainingDays", { trainingDays: 3.5 }],
    ["trainingDays", { trainingDays: 8 }],
    ["minutesPerSession", { minutesPerSession: 10 }],
    ["timelineWeeks", { timelineWeeks: 0 }],
    ["sex", { sex: "other" }],
    ["cardioTypes.0", { cardioTypes: ["skydiving"] }],
  ])("rejects bad %s", (path, patch) => {
    expect(issuesFor({ ...valid, ...patch })).toContain(path);
  });

  it("needs gym days that match the number of training days", () => {
    expect(issuesFor({ ...valid, gymDays: [] })).toContain("gymDays");
    expect(issuesFor({ ...valid, gymDays: [1, 1, 2, 3] })).toContain("gymDays");
    expect(issuesFor({ ...valid, gymDays: [1, 2, 3] })).toContain("gymDays"); // 3 days but trainingDays is 4
    expect(issuesFor({ ...valid, gymDays: [1, 2, 3, 8] })).toContain("gymDays.3");
  });

  it("accepts chosen cardio days per type and rejects bad days", () => {
    expect(issuesFor({ ...valid, cardioDays: { badminton: [6, 7] } })).toEqual([]);
    expect(issuesFor({ ...valid, cardioDays: { badminton: [0] } })).toContain("cardioDays.badminton.0");
  });

  it("rejects duplicate cardio types", () => {
    expect(issuesFor({ ...valid, cardioTypes: ["walking", "walking"] })).toContain("cardioTypes");
  });

  it("requires a timeline for lose/gain", () => {
    expect(issuesFor({ ...valid, timelineWeeks: undefined })).toContain("timelineWeeks");
  });

  it("requires a target weight when target type is weight", () => {
    expect(issuesFor({ ...valid, targetWeightKg: undefined })).toContain("targetWeightKg");
  });

  it("rejects a 'lose' target that is not below current weight", () => {
    expect(issuesFor({ ...valid, targetWeightKg: 85 })).toContain("targetWeightKg");
    expect(issuesFor({ ...valid, targetWeightKg: 80 })).toContain("targetWeightKg");
  });

  it("rejects a 'gain' target that is not above current weight", () => {
    expect(issuesFor({ ...valid, goal: "gain", targetWeightKg: 75 })).toContain("targetWeightKg");
  });

  it("body-fat target needs current body fat", () => {
    expect(
      issuesFor({
        ...valid,
        bodyFatPct: undefined,
        targetType: "bodyFat",
        targetWeightKg: undefined,
        targetBodyFatPct: 15,
      }),
    ).toContain("bodyFatPct");
  });

  it("body-fat target must move in the goal's direction", () => {
    expect(
      issuesFor({ ...valid, targetType: "bodyFat", targetWeightKg: undefined, targetBodyFatPct: 25 }),
    ).toContain("targetBodyFatPct");
  });
});

describe("field-level age check", () => {
  it("reports age even when other steps are still empty", () => {
    const r = schema.safeParse({ dateOfBirth: "2020-01-01" });
    expect(r.success).toBe(false);
    if (!r.success) {
      const dob = r.error.issues.find((i) => i.path[0] === "dateOfBirth");
      expect(dob?.message).toMatch(/between 13 and 100/);
    }
  });
});

describe("goalIssues", () => {
  it("is empty for maintain", () => {
    expect(goalIssues({ weightKg: 80, goal: "maintain", targetType: "weight" })).toEqual([]);
  });
  it("reports missing timeline and target together", () => {
    const paths = goalIssues({ weightKg: 80, goal: "lose", targetType: "weight" }).map((i) => i.path);
    expect(paths).toEqual(["timelineWeeks", "targetWeightKg"]);
  });
});

describe("unrealistic rate", () => {
  it("rejects more than 2 kg/week", () => {
    expect(issuesFor({ ...valid, targetWeightKg: 60, timelineWeeks: 8 })).toContain("timelineWeeks"); // 2.5/wk
  });
  it("allows exactly 2 kg/week (flagged later, not rejected)", () => {
    expect(issuesFor({ ...valid, targetWeightKg: 64, timelineWeeks: 8 })).toEqual([]);
  });
});
