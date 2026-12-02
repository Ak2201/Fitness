// Builds the two Apple Watch Shortcuts ("Log next set", "What's next") and signs them so anyone can add them with
// one tap. macOS only (uses Apple's `shortcuts sign` and `plutil`). Output: public/shortcuts/*.shortcut
//   node scripts/make-watch-shortcuts.mjs [https://your-fitplan-site]
// Re-run whenever the site address or the Shortcut steps change. When added, each Shortcut asks once for the
// watch key (More → Apple Watch → Watch Shortcuts); it's kept inside the Shortcut on the user's phone.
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

/** Common start: the key (filled in when the Shortcut is added), then a request with it. */
function keyAndRequest(path, keyUUID, reqUUID, body) {
  return [
    action("gettext", { UUID: keyUUID, WFTextActionText: "" }),
    action("downloadurl", {
      UUID: reqUUID,
      WFURL: `${BASE}${path}`,
      WFHTTPMethod: body ? "POST" : "GET",
      ShowHeaders: true,
      WFHTTPHeaders: dictField([["Authorization", text("Bearer ", { output: keyUUID, name: "Text" })]]),
      ...(body ? { WFHTTPBodyType: "JSON", WFJSONValues: dictField(body) } : {}),
    }),
  ];
}
const value = (fromUUID, key, out) => action("getvalueforkey", { UUID: out, WFInput: attachment({ output: fromUUID, name: "Contents of URL" }), WFDictionaryKey: key });

function shortcut(actions, keyActionIndex) {
  return {
    WFWorkflowClientVersion: "2605.0.5",
    WFWorkflowMinimumClientVersion: 900,
    WFWorkflowMinimumClientVersionString: "900",
    WFWorkflowIcon: { WFWorkflowIconStartColor: 4282601983, WFWorkflowIconGlyphNumber: 59446 },
    WFWorkflowTypes: ["Watch"],
    WFWorkflowInputContentItemClasses: [],
    WFWorkflowHasShortcutInputVariables: false,
    WFWorkflowImportQuestions: [
      {
        ActionIndex: keyActionIndex,
        Category: "Parameter",
        DefaultValue: "",
        ParameterKey: "WFTextActionText",
        Text: "Paste your FitPlan watch key (FitPlan → More → Apple Watch → Watch Shortcuts → Copy key).",
      },
    ],
    WFWorkflowActions: actions,
  };
}

// "What's next": show the next set.
function whatsNext() {
  const key = uuid(), req = uuid(), msg = uuid();
  return shortcut([...keyAndRequest("/api/shortcuts/watch/next", key, req), value(req, "message", msg), action("showresult", { Text: text({ output: msg, name: "Dictionary Value" }) })], 0);
}

// "Log next set": start the plan's session if needed, show the next set, Done / Change reps / Cancel, log it,
// then start the rest timer and show what's next.
function logNextSet() {
  const key = uuid(), req = uuid(), state = uuid(), msg = uuid(), slug = uuid(), setNo = uuid();
  const ifSet = uuid(), menu = uuid(), askReps = uuid(), blank = uuid(), post = uuid(), postMsg = uuid(), rest = uuid(), ifRest = uuid();
  const dv = (id) => ({ output: id, name: "Dictionary Value" });
  return shortcut(
    [
      ...keyAndRequest("/api/shortcuts/watch/next?start=1", key, req),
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
      ...keyAndRequest("/api/shortcuts/watch/log-next", uuid(), post, [
        ["exerciseSlug", text(dv(slug))],
        ["setNumber", text(dv(setNo))],
        ["reps", text({ variable: "Reps" })],
      ]).slice(1), // reuse the key from the first step
      value(post, "message", postMsg),
      value(post, "restSeconds", rest),
      action("conditional", { GroupingIdentifier: ifRest, WFControlFlowMode: 0, WFCondition: 2, WFNumberValue: 0, WFInput: { Type: "Variable", Variable: attachment(dv(rest)) } }),
      action("timer.start", { WFDuration: { Value: { Magnitude: attachment(dv(rest)), Unit: "sec" }, WFSerializationType: "WFQuantityFieldValue" } }),
      action("conditional", { GroupingIdentifier: ifRest, WFControlFlowMode: 2 }),
      action("showresult", { Text: text(dv(postMsg)) }),
      action("conditional", { GroupingIdentifier: ifSet, WFControlFlowMode: 1 }),
      action("showresult", { Text: text(dv(msg)) }),
      action("conditional", { GroupingIdentifier: ifSet, WFControlFlowMode: 2 }),
    ],
    0,
  );
}

// The second request reuses the key from the first: point its Authorization header at the first Text action.
function fixKeyReference(wf) {
  const keyUUID = wf.WFWorkflowActions[0].WFWorkflowActionParameters.UUID;
  for (const a of wf.WFWorkflowActions) {
    if (a.WFWorkflowActionIdentifier !== "is.workflow.actions.downloadurl") continue;
    a.WFWorkflowActionParameters.WFHTTPHeaders = dictField([["Authorization", text("Bearer ", { output: keyUUID, name: "Text" })]]);
  }
  return wf;
}

mkdirSync(OUT, { recursive: true });
const work = mkdtempSync(join(tmpdir(), "fitplan-shortcuts-"));
try {
  for (const [name, wf] of [
    ["FitPlan-Log-next-set", fixKeyReference(logNextSet())],
    ["FitPlan-Whats-next", whatsNext()],
  ]) {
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
