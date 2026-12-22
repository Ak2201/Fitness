// Builds the "FitPlan Health" Shortcut (save workouts logged on the phone to Apple Health) and signs it so anyone can add
// it with one tap. macOS only (uses Apple's `shortcuts sign` and `plutil`). Output: public/shortcuts/FitPlan-Health.shortcut
//   node scripts/make-health-shortcut.mjs [https://your-fitplan-site]
// Re-run whenever the site address or the steps change. When added, the Shortcut asks once for a personal access key
// (fp_…, More → Shortcuts); it's kept inside the Shortcut on the phone.
//
// Steps: Get pending (GET /api/shortcuts/health/pending with the key) → Repeat with each workout → Log Workout
// (Traditional Strength Training, start date, duration in minutes, estimated kcal) → POST /api/shortcuts/health/saved { id }
// right after each one (a run that stops half-way never saves a workout twice) → notification with the server's message.
//
// Action identifiers and parameter keys were checked against the strings in this Mac's Shortcuts frameworks
// (is.workflow.actions.health.workout.log, WFWorkoutReadableActivityType, WFWorkoutDate, WFWorkoutDuration,
// WFWorkoutCaloriesQuantity). Log Workout takes a start date and a duration, not an end date. The exact value formats
// (quantity fields, text → date coercion) could not be checked without an iPhone: open the Log Workout step once after
// adding the Shortcut and check the type, date and duration before the first run.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";

const BASE = (process.argv[2] ?? "https://fitness-pink-kappa.vercel.app").replace(/\/$/, "");
const OUT = "public/shortcuts";
const NAME = "FitPlan-Health";
/** Must match HEALTH_WORKOUT_TYPE in src/lib/health/healthSave.ts (the Health sync's gym-session rule relies on it). */
const HEALTH_WORKOUT_TYPE = "Traditional Strength Training";
const uuid = () => randomUUID().toUpperCase();
const OBJ = "￼"; // where a variable sits inside a text field

const ref = (r) => (r.variable ? { Type: "Variable", VariableName: r.variable } : { Type: "ActionOutput", OutputUUID: r.output, OutputName: r.name });
/** Text with variables: parts are strings or { output, name } / { variable } references. */
function text(...parts) {
  let string = "";
  const attachmentsByRange = {};
  for (const p of parts) {
    if (typeof p === "string") {
      string += p;
      continue;
    }
    attachmentsByRange[`{${string.length}, 1}`] = ref(p);
    string += OBJ;
  }
  return { Value: { string, attachmentsByRange }, WFSerializationType: "WFTextTokenString" };
}
const attachment = (r) => ({ Value: ref(r), WFSerializationType: "WFTextTokenAttachment" });
const quantity = (r, unit) => ({ Value: { Magnitude: attachment(r), Unit: unit }, WFSerializationType: "WFQuantityFieldValue" });
const action = (id, params) => ({ WFWorkflowActionIdentifier: `is.workflow.actions.${id}`, WFWorkflowActionParameters: params });
const dictField = (items) => ({
  Value: { WFDictionaryFieldValueItems: items.map(([k, v]) => ({ WFItemType: 0, WFKey: text(k), WFValue: typeof v === "string" ? text(v) : v })) },
  WFSerializationType: "WFDictionaryFieldValue",
});

/** A request to FitPlan with the key from the first action. */
function request(path, keyUUID, reqUUID, body) {
  return action("downloadurl", {
    UUID: reqUUID,
    WFURL: `${BASE}${path}`,
    WFHTTPMethod: body ? "POST" : "GET",
    ShowHeaders: true,
    WFHTTPHeaders: dictField([["Authorization", text("Bearer ", { output: keyUUID, name: "Text" })]]),
    ...(body ? { WFHTTPBodyType: "JSON", WFJSONValues: dictField(body) } : {}),
  });
}
const valueOf = (input, key, out) => action("getvalueforkey", { UUID: out, WFInput: attachment(input), WFDictionaryKey: key });

function healthShortcut() {
  const key = uuid();
  const get = uuid(),
    list = uuid(),
    msg = uuid(),
    loop = uuid();
  const start = uuid(),
    minutes = uuid(),
    kcal = uuid(),
    id = uuid(),
    saved = uuid();
  const url = (u) => ({ output: u, name: "Contents of URL" });
  const dv = (u) => ({ output: u, name: "Dictionary Value" });
  const item = { variable: "Repeat Item" };
  return {
    WFWorkflowClientVersion: "2605.0.5",
    WFWorkflowMinimumClientVersion: 900,
    WFWorkflowMinimumClientVersionString: "900",
    WFWorkflowIcon: { WFWorkflowIconStartColor: 4282601983, WFWorkflowIconGlyphNumber: 59446 },
    WFWorkflowTypes: [],
    WFWorkflowInputContentItemClasses: [],
    WFWorkflowHasShortcutInputVariables: false,
    // The key lives in the first action; Shortcuts asks for it once, when the Shortcut is added.
    WFWorkflowImportQuestions: [
      {
        ActionIndex: 0,
        Category: "Parameter",
        DefaultValue: "",
        ParameterKey: "WFTextActionText",
        Text: "Paste your FitPlan key (fp_…). Make one in FitPlan: More → Shortcuts → Make a key.",
      },
    ],
    WFWorkflowActions: [
      action("gettext", { UUID: key, WFTextActionText: "" }),
      request("/api/shortcuts/health/pending", key, get),
      valueOf(url(get), "message", msg),
      valueOf(url(get), "workouts", list),
      action("repeat.each", { GroupingIdentifier: loop, WFControlFlowMode: 0, WFInput: attachment(dv(list)) }),
      valueOf(item, "start", start),
      valueOf(item, "minutes", minutes),
      valueOf(item, "kcal", kcal),
      valueOf(item, "id", id),
      action("health.workout.log", {
        WFWorkoutReadableActivityType: HEALTH_WORKOUT_TYPE,
        WFWorkoutDate: text(dv(start)),
        WFWorkoutDuration: quantity(dv(minutes), "min"),
        WFWorkoutCaloriesQuantity: quantity(dv(kcal), "kcal"),
      }),
      request("/api/shortcuts/health/saved", key, saved, [["id", text(dv(id))]]),
      action("repeat.each", { GroupingIdentifier: loop, WFControlFlowMode: 2 }),
      action("notification", { WFNotificationActionTitle: "FitPlan", WFNotificationActionBody: text(dv(msg)), WFNotificationActionSound: false }),
    ],
  };
}

mkdirSync(OUT, { recursive: true });
const work = mkdtempSync(join(tmpdir(), "fitplan-health-shortcut-"));
try {
  const json = join(work, `${NAME}.json`);
  const unsigned = join(work, `${NAME}.shortcut`);
  writeFileSync(json, JSON.stringify(healthShortcut()));
  execFileSync("plutil", ["-convert", "binary1", "-o", unsigned, json]);
  execFileSync("shortcuts", ["sign", "--mode", "anyone", "--input", unsigned, "--output", join(OUT, `${NAME}.shortcut`)]);
  console.log("wrote", join(OUT, `${NAME}.shortcut`));
} finally {
  rmSync(work, { recursive: true, force: true });
}
