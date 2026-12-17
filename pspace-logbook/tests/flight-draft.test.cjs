/* global __dirname */
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const { test } = require("node:test");
const vm = require("node:vm");
const React = require("react");
const ts = require("typescript");

// Keep hook state between renders to exercise navigation callbacks without a native runtime.
function screenHarness(path, params = {}, component = "default") {
  const slots = [];
  const effects = [];
  const calls = [];
  let cursor = 0;
  const aircraft = [];
  const created = { id: "new-aircraft", registration: "N555QA", make: "Cessna", model: "172S", variant: "", makeModelVariant: "Cessna / 172S", engineCategory: "Single-Engine", pilotOperation: "Single-pilot" };
  const router = Object.fromEntries(["push", "back", "replace", "dismissTo"].map((method) => [method, (...args) => calls.push({ method, args })]));
  router.canGoBack = () => true;
  router.setParams = (values) => Object.assign(params, values);
  const modules = {
    react: {
      ...React,
      useCallback: (callback) => callback,
      useState(initial) {
        const index = cursor++;
        if (!(index in slots)) slots[index] = typeof initial === "function" ? initial() : initial;
        return [slots[index], (value) => { slots[index] = typeof value === "function" ? value(slots[index]) : value; }];
      },
      useRef(initial) {
        const index = cursor++;
        return slots[index] ??= { current: initial };
      },
      useEffect: (callback) => effects.push(callback),
    },
    "react-native": { StyleSheet: { create: (styles) => styles }, Keyboard: { dismiss() {} }, Text: "Text", View: "View", TouchableOpacity: "TouchableOpacity", Platform: { OS: "android" }, ScrollView: "ScrollView", KeyboardAvoidingView: "KeyboardAvoidingView", ActivityIndicator: "ActivityIndicator" },
    "react-native-safe-area-context": { SafeAreaView: "SafeAreaView", useSafeAreaInsets: () => ({ top: 24, bottom: 24 }) },
    "expo-status-bar": { StatusBar: "StatusBar" },
    "@/context/auth-context": { useAuth: () => ({ session: { user: { email: "sample@example.test" } }, signOut: async () => calls.push({ method: "signOut" }) }) },
    "@/services/local-records": {
      loadSetting: async () => params.receipt ?? null,
      saveSetting: async (key, input, owner) => {
        if (params.failSave) throw new Error("Storage full");
        calls.push({ method: "saveSetting", key, input, owner });
      },
    },
    "react-native-gesture-handler": { GestureHandlerRootView: "GestureHandlerRootView" },
    "expo-router": { useRouter: () => router, useLocalSearchParams: () => params },
    "@expo/vector-icons": { Ionicons: "Ionicons" },
    "@/components/ui/app-ui": Object.fromEntries(["AppButton", "AppScreen", "FormField", "FormRow", "InfoBox", "SectionHeading", "SelectField"].map((name) => [name, name])),
    "@/components/ui/decision-modal": { DecisionModal: "DecisionModal" },
    "@/components/record-actions": { RecordActions: "RecordActions" },
    "@/components/ui/app-modal": { AppModal: "AppModal" },
    "@/components/ui/signature-pad": { SignaturePad: "SignaturePad", SignatureView: "SignatureView" },
    "@/components/ui/date-field": { DateField: "DateField" },
    "@/components/ui/selection-sheet": { SelectionSheet: "SelectionSheet" },
    "@/components/ui/segmented-control": { SegmentedControl: "SegmentedControl" },
    "@/components/registration-status-modal": { __esModule: true, default: "RegistrationStatusModal" },
    "@/constants/ui": { palette: {}, type: {}, surfaces: {} },
    "@/context/aircraft-context": { useAircraft: () => ({
      aircraft, addAircraft: async () => { aircraft.push(created); return created; },
      updateAircraft: async (original, input) => calls.push({ method: "updateAircraft", original, input }),
    }) },
    "@/context/flight-context": { useFlights: () => ({
      flights: [{ id: "flight-1", date: "2026-03-01", picCapacity: "SPIC", instructor: "Instructor", durationMinutes: 90,
        aircraftId: created.id, aircraftType: "Cessna 172S", aircraftRegistration: created.registration, departure: "KAPA", destination: "KDEN",
        blockOff: "23:30", blockOn: "01:00", engine: "SE", operation: "SP", picName: "SELF", picMinutes: 60, dualMinutes: 30,
        copilotMinutes: 0, instructorMinutes: 0, ifrMinutes: 40, nightMinutes: 55, landingsNight: 2, takeoffsDay: 1 }],
      addFlight: async (input) => calls.push({ method: "addFlight", input }),
      updateFlight: async (original, input) => calls.push({ method: "updateFlight", original, input }),
    }) },
    "@/context/logbook-records-context": { useLogbookRecords: () => ({
      endorsements: [], simSessions: [{ id: "sim-1", device: "FNPT II", date: "2026-03-01", durationMinutes: 95 }],
      updateSimSession: async (original, input) => calls.push({ method: "updateSimSession", original, input }),
      addEndorsement: async (input) => calls.push({ method: "countersign", input }),
      certifyPage: async (input) => calls.push({ method: "certify", input }),
    }) },
    "@/hooks/use-unsaved-changes": { useUnsavedChanges: () => ({ allowExit: (callback) => callback(), visible: false }) },
    "@/utils/aircraft-details": { aircraftName: () => "Cessna 172S", validateAircraftInput: () => ({}) },
  };
  for (const name of ["types/records", "utils/agreement", "utils/flight-format", "utils/flight-validation", "utils/flight-record", "utils/signature", "utils/logbook-table", "utils/logbook-validation"]) {
    modules["@/" + name] = load(name + ".ts");
  }
  function load(file) {
    const result = { exports: {} };
    const code = ts.transpileModule(readFileSync(resolve(__dirname, "..", file), "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React, esModuleInterop: true },
    }).outputText;
    vm.runInNewContext(code, { module: result, exports: result.exports, require: (name) => {
      if (!(name in modules)) throw new Error("Missing draft test module: " + name);
      return modules[name];
    } });
    return result.exports;
  }
  const Screen = load(path)[component];
  return {
    aircraft, created, calls, params,
    render() {
      cursor = 0;
      const tree = Screen(params);
      effects.splice(0).forEach((callback) => callback());
      return tree;
    },
  };
}
function find(tree, component, label) {
  if (!tree || typeof tree !== "object") return null;
  if ((tree.type === component || tree.type?.name === component) && (!label || tree.props.label === label)) return tree;
  for (const child of React.Children.toArray(tree.props?.children)) {
    const result = find(child, component, label);
    if (result) return result;
  }
  return null;
}

test("the agreement blocks access on missing or unsaved consent and accepts a saved receipt on reopen", async () => {
  const gate = (props) => screenHarness("components/logbook-agreement.tsx", { owner: "pilot", children: "private", ...props }, "AgreementGate");
  const screen = gate({ failSave: true });
  assert.equal(find(screen.render(), "ActivityIndicator").type, "ActivityIndicator");
  await new Promise(setImmediate);
  const accept = () => find(screen.render(), "AppButton", "Accept and Continue").props;
  assert.equal(accept().disabled, true);
  for (const id of ["responsibility", "signatures", "recognition"]) {
    find(screen.render(), "Clauses").props.toggle(id);
  }
  assert.equal(accept().disabled, false);
  accept().onPress();
  await new Promise(setImmediate);
  assert.ok(find(screen.render(), "AppButton", "Accept and Continue"));
  screen.params.failSave = false;
  accept().onPress();
  await new Promise(setImmediate);
  assert.equal(screen.render().props.children, "private");
  assert.equal(screen.calls[0].owner, "pilot");
  const restored = gate({ receipt: screen.calls[0].input });
  restored.render();
  await new Promise(setImmediate);
  assert.equal(restored.render().props.children, "private");
  const stale = gate({ receipt: { ...screen.calls[0].input, version: "old" } });
  stale.render();
  await new Promise(setImmediate);
  find(stale.render(), "AppButton", "Decline and Sign Out").props.onPress();
  assert.deepEqual(stale.calls.map((call) => call.method), ["signOut"]);
});

test("editing a flight keeps the overnight route, split time and partial conditions", async () => {
  const screen = screenHarness("app/add_flight_entry.tsx", { editId: "flight-1" });
  screen.aircraft.push(screen.created);
  const tree = screen.render();
  assert.equal(find(tree, "AppButton", "Save Changes").props.disabled, true);
  find(tree, "FormField", "Remarks").props.onChangeText("Corrected");
  find(screen.render(), "AppButton", "Save Changes").props.onPress();
  find(screen.render(), "DecisionModal").props.onPrimary();
  await new Promise(setImmediate);
  const { original, input } = screen.calls.find((call) => call.method === "updateFlight");
  for (const key of ["blockOff", "blockOn", "aircraftId", "picMinutes", "dualMinutes", "nightMinutes", "ifrMinutes", "picCapacity"]) {
    assert.equal(input[key], original[key]);
  }
  assert.equal(input.landingsNight, "2");
  assert.equal(input.remarks, "Corrected");
  assert.equal(screen.calls.at(-1).method, "back");
});

test("aircraft and simulator edits update the selected records instead of creating new ones", async () => {
  const plane = screenHarness("app/aircraft_registration.tsx", { editId: "new-aircraft" });
  plane.aircraft.push(plane.created);
  find(plane.render(), "FormField", "Model *").props.onChangeText("172R");
  find(plane.render(), "AppButton", "Save Changes").props.onPress();
  find(plane.render(), "DecisionModal").props.onPrimary();
  const sim = screenHarness("app/add_sim_session.tsx", { editId: "sim-1" });
  find(sim.render(), "FormField", "Exercise").props.onChangeText("Check");
  find(sim.render(), "AppButton", "Save Changes").props.onPress();
  find(sim.render(), "DecisionModal").props.onPrimary();
  await new Promise(setImmediate);
  assert.equal(plane.calls[0].method, "updateAircraft");
  assert.equal(plane.calls[0].input.model, "172R");
  assert.equal(sim.calls[0].method, "updateSimSession");
  assert.equal(sim.calls[0].input.duration, "1:35");
  assert.equal(sim.calls[0].input.exercise, "Check");
});

test("a flight countersigner must redraw after a change and confirm the final signature", async () => {
  const screen = screenHarness("app/countersign.tsx", { entryId: "flight-1", kind: "flight" });
  const pad = () => find(screen.render(), "SignaturePad").props;
  const confirm = () => find(screen.render(), "DecisionModal").props;
  const review = () => find(screen.render(), "AppButton", "Save Countersignature").props.onPress();
  assert.equal(pad().label, "FI signature");
  pad().onChange("M1 1 L2 2");
  find(screen.render(), "FormField", "Signer's name").props.onChangeText("Another Instructor");
  assert.equal(pad().value, "");
  review();
  assert.equal(confirm().visible, false);
  pad().onChange("M2 2 L10 10");
  review();
  assert.equal(confirm().visible, true);
  confirm().onSecondary();
  assert.equal(pad().value, "");
  assert.equal(screen.calls.length, 0);
  pad().onChange("M1 1 L92 65");
  review();
  confirm().onPrimary();
  await new Promise(setImmediate);
  const saved = screen.calls.find((call) => call.method === "countersign").input;
  assert.equal(saved.entryId, "flight-1");
  assert.equal(saved.signerName, "Another Instructor");
  assert.equal(saved.signature, "M1 1 L92 65");
});

test("a saved pilot signature is opt-in per page and never follows another name", async () => {
  const savedSignature = "M18 37 L53 47";
  const page = { number: 1, rows: [{ id: "s1", kind: "sim", date: "2026-03-02", simDate: "2026-03-02" }], previous: {}, thisPage: {}, total: {} };
  const screen = screenHarness("components/certify-page-modal.tsx", { page, defaultName: "Sam Pilot", savedSignature, onClose() {} }, "CertifyPageModal");
  const button = (name) => find(screen.render(), "AppButton", name);
  assert.equal(find(screen.render(), "SignaturePad").props.value, "");
  button("Certify Page").props.onPress();
  assert.equal(screen.calls.length, 0);
  find(screen.render(), "SignaturePad").props.onChange("M1 1 L2 2");
  assert.equal(button("Use Saved Signature").props.disabled, true, "keep the pad in place after the first stroke");
  find(screen.render(), "SignaturePad").props.onChange("");
  assert.equal(button("Use Saved Signature").props.disabled, false);
  button("Use Saved Signature").props.onPress();
  assert.equal(find(screen.render(), "SignatureView").props.path, savedSignature);
  find(screen.render(), "FormField", "Pilot's name").props.onChangeText("Other Pilot");
  assert.equal(button("Use Saved Signature"), null);
  assert.equal(find(screen.render(), "SignaturePad").props.value, "");
  find(screen.render(), "SignaturePad").props.onChange("M10 10 L20 20");
  button("Certify Page").props.onPress();
  await new Promise(setImmediate);
  assert.equal(screen.calls[0].input.signature, "M10 10 L20 20");
  assert.ok(screen.calls[0].input.snapshot);
});

test("adding an aircraft returns to the existing flight draft and selects it without resetting other fields", async () => {
  const screen = screenHarness("app/add_flight_entry.tsx", { period: "Night" });
  let tree = screen.render();
  for (const [label, value] of [["Departure", "KAPA"], ["Arrival", "KDEN"], ["Dep. time UTC", "23:00"], ["Arr. time UTC", "01:30"], ["Instructor", "Test instructor"], ["Landings night", "3"], ["Remarks", "Preserve this draft"]]) {
    find(tree, "FormField", label).props.onChangeText(value);
  }
  find(tree, "AppButton", "Add Aircraft").props.onPress();
  assert.equal(screen.calls[0].args[0].pathname, "/aircraft_registration");
  assert.equal(screen.calls[0].args[0].params.returnTo, "flight");
  screen.aircraft.push(screen.created);
  screen.params.selectedAircraftId = screen.created.id;
  screen.render();
  tree = screen.render();
  assert.equal(find(tree, "FormField", "Departure").props.value, "KAPA");
  assert.equal(find(tree, "FormField", "Remarks").props.value, "Preserve this draft");
  assert.match(find(tree, "SelectField", "Aircraft").props.value, /N555QA/);
  assert.equal(screen.params.selectedAircraftId, undefined);
  find(tree, "AppButton", "Save Flight").props.onPress();
  tree = screen.render();
  const confirmation = React.Children.toArray(tree.props.children).find((item) => item.type === "DecisionModal" && item.props.title === "Confirm Flight Entry?");
  assert.equal(confirmation.props.visible, true);
  confirmation.props.onPrimary();
  await new Promise(setImmediate);
  const saved = screen.calls.find((item) => item.method === "addFlight").input;
  assert.equal(saved.aircraftId, screen.created.id);
  assert.equal(saved.nightMinutes, 150);
  assert.equal(saved.engine, "SE");
  assert.equal(saved.operation, "SP");
  assert.equal(saved.picMinutes, 150);
  assert.equal(saved.instructor, "Test instructor");
  assert.equal(saved.landingsNight, "3");
});

for (const fromFlight of [true, false]) {
  test(`aircraft success ${fromFlight ? "returns to the flight" : "keeps the normal registration-details path"}`, async () => {
    const screen = screenHarness("app/aircraft_registration.tsx", fromFlight ? { returnTo: "flight" } : {});
    let tree = screen.render();
    find(tree, "RegistrationStatusModal").props.onConfirm();
    await new Promise(setImmediate);
    tree = screen.render();
    const modal = find(tree, "RegistrationStatusModal");
    assert.equal(modal.props.variant, "success");
    assert.equal(modal.props.successLabel, fromFlight ? "Return to Flight" : undefined);
    modal.props.onViewRegistration();
    const route = screen.calls.at(-1);
    assert.equal(route.method, fromFlight ? "dismissTo" : "replace");
    assert.equal(route.args[0].pathname, fromFlight ? "/add_flight_entry" : "/aircraft_details");
    assert.equal(route.args[0].params[fromFlight ? "selectedAircraftId" : "id"], screen.created.id);
  });
}
