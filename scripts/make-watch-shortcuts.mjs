// Builds the "FitPlan" Apple Watch Shortcut (a menu: Log next set, What's next) and signs it so anyone can add it
// with one tap. macOS only (uses Apple's `shortcuts sign` and `plutil`). Output: public/shortcuts/*.shortcut
//   node scripts/make-watch-shortcuts.mjs [https://your-fitplan-site]
// Re-run whenever the site address or the Shortcut steps change. When added, each Shortcut asks once for the
// watch key, which the web page has just copied (More → Apple Watch); it's kept inside the Shortcut on the phone.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";

const BASE = (process.argv[2] ?? "https://fitness-pink-kappa.vercel.app").replace(/\/$/, "");
const OUT = "public/shortcuts";
const uuid = () => randomUUID().toUpperCase();
const OBJ = "￼"; // where a variable sits inside a text field

/** Text with variables: parts are strings or { output, name } / { variable } references. */
function text(...parts) {
  let string = "";
  const attachmentsByRange = {};
  for (const p of parts) {
    if (typeof p === "string") {
      string += p;
      continue;
    }
    attachmentsByRange[`{${string.length}, 1}`] = p.variable
      ? { Type: "Variable", VariableName: p.variable }
      : { Type: "ActionOutput", OutputUUID: p.output, OutputName: p.name };
    string += OBJ;
  }
  return { Value: { string, attachmentsByRange }, WFSerializationType: "WFTextTokenString" };
}
const attachment = (ref) => ({
  Value: ref.variable ? { Type: "Variable", VariableName: ref.variable } : { Type: "ActionOutput", OutputUUID: ref.output, OutputName: ref.name },
  WFSerializationType: "WFTextTokenAttachment",
});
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
const value = (fromUUID, key, out) => action("getvalueforkey", { UUID: out, WFInput: attachment({ output: fromUUID, name: "Contents of URL" }), WFDictionaryKey: key });

function shortcut(actions) {
  return {
    WFWorkflowClientVersion: "2605.0.5",
    WFWorkflowMinimumClientVersion: 900,
    WFWorkflowMinimumClientVersionString: "900",
    WFWorkflowIcon: { WFWorkflowIconStartColor: 4282601983, WFWorkflowIconGlyphNumber: 59446 },
    WFWorkflowTypes: ["Watch"],
    WFWorkflowInputContentItemClasses: [],
    WFWorkflowHasShortcutInputVariables: false,
    // The key lives in the first action; Shortcuts asks for it once, when the Shortcut is added.
    WFWorkflowImportQuestions: [
      {
        ActionIndex: 0,
        Category: "Parameter",
        DefaultValue: "",
        ParameterKey: "WFTextActionText",
        Text: "Tap here and choose Paste: FitPlan copied your watch key when you tapped Add.",
      },
    ],
    WFWorkflowActions: actions,
  };
}

/**
 * One Shortcut, "FitPlan": a menu with Log next set and What's next.
 * Log next set: start the plan's session if needed, show the next set, Done / Change reps / Cancel, log it, then
 * start the rest timer and show what's next. What's next: show the next set.
 */
function fitplan() {
  const key = uuid();
  const top = uuid();
  const dv = (id) => ({ output: id, name: "Dictionary Value" });
  // Log next set
  const req = uuid(), state = uuid(), msg = uuid(), slug = uuid(), setNo = uuid();
  const ifSet = uuid(), menu = uuid(), askReps = uuid(), blank = uuid(), post = uuid(), postMsg = uuid(), rest = uuid(), ifRest = uuid();
  // What's next
  const peek = uuid(), peekMsg = uuid();
  return shortcut([
    action("gettext", { UUID: key, WFTextActionText: "" }),
    action("choosefrommenu", { GroupingIdentifier: top, WFControlFlowMode: 0, WFMenuPrompt: "FitPlan", WFMenuItems: ["Log next set", "What's next"] }),

    action("choosefrommenu", { GroupingIdentifier: top, WFControlFlowMode: 1, WFMenuItemTitle: "Log next set" }),
    request("/api/shortcuts/watch/next?start=1", key, req),
    value(req, "state", state),
    value(req, "message", msg),
    value(req, "exerciseSlug", slug),
    value(req, "setNumber", setNo),
    action("conditional", { GroupingIdentifier: ifSet, WFControlFlowMode: 0, WFCondition: 4, WFConditionalActionString: "set", WFInput: { Type: "Variable", Variable: attachment(dv(state)) } }),
    action("choosefrommenu", { GroupingIdentifier: menu, WFControlFlowMode: 0, WFMenuPrompt: text(dv(msg)), WFMenuItems: ["Done", "Change reps", "Cancel"] }),
    action("choosefrommenu", { GroupingIdentifier: menu, WFControlFlowMode: 1, WFMenuItemTitle: "Done" }),
    action("gettext", { UUID: blank, WFTextActionText: "" }),
    action("setvariable", { WFVariableName: "Reps", WFInput: attachment({ output: blank, name: "Text" }) }),
    action("choosefrommenu", { GroupingIdentifier: menu, WFControlFlowMode: 1, WFMenuItemTitle: "Change reps" }),
    action("ask", { UUID: askReps, WFAskActionPrompt: "Reps", WFInputType: "Number" }),
    action("setvariable", { WFVariableName: "Reps", WFInput: attachment({ output: askReps, name: "Provided Input" }) }),
    action("choosefrommenu", { GroupingIdentifier: menu, WFControlFlowMode: 1, WFMenuItemTitle: "Cancel" }),
    action("exit", {}),
    action("choosefrommenu", { GroupingIdentifier: menu, WFControlFlowMode: 2 }),
    request("/api/shortcuts/watch/log-next", key, post, [
      ["exerciseSlug", text(dv(slug))],
      ["setNumber", text(dv(setNo))],
      ["reps", text({ variable: "Reps" })],
    ]),
    value(post, "message", postMsg),
    value(post, "restSeconds", rest),
    action("conditional", { GroupingIdentifier: ifRest, WFControlFlowMode: 0, WFCondition: 2, WFNumberValue: 0, WFInput: { Type: "Variable", Variable: attachment(dv(rest)) } }),
    action("timer.start", { WFDuration: { Value: { Magnitude: attachment(dv(rest)), Unit: "sec" }, WFSerializationType: "WFQuantityFieldValue" } }),
    action("conditional", { GroupingIdentifier: ifRest, WFControlFlowMode: 2 }),
    action("showresult", { Text: text(dv(postMsg)) }),
    action("conditional", { GroupingIdentifier: ifSet, WFControlFlowMode: 1 }),
    action("showresult", { Text: text(dv(msg)) }),
    action("conditional", { GroupingIdentifier: ifSet, WFControlFlowMode: 2 }),

    action("choosefrommenu", { GroupingIdentifier: top, WFControlFlowMode: 1, WFMenuItemTitle: "What's next" }),
    request("/api/shortcuts/watch/next", key, peek),
    value(peek, "message", peekMsg),
    action("showresult", { Text: text(dv(peekMsg)) }),

    action("choosefrommenu", { GroupingIdentifier: top, WFControlFlowMode: 2 }),
  ]);
}

mkdirSync(OUT, { recursive: true });
const work = mkdtempSync(join(tmpdir(), "fitplan-shortcuts-"));
try {
  for (const [name, wf] of [["FitPlan", fitplan()]]) {
    const json = join(work, `${name}.json`);
    const unsigned = join(work, `${name}.shortcut`);
    writeFileSync(json, JSON.stringify(wf));
    execFileSync("plutil", ["-convert", "binary1", "-o", unsigned, json]);
    execFileSync("shortcuts", ["sign", "--mode", "anyone", "--input", unsigned, "--output", join(OUT, `${name}.shortcut`)]);
    console.log("wrote", join(OUT, `${name}.shortcut`));
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
