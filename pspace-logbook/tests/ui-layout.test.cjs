/* global __dirname */
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const { test } = require("node:test");
const vm = require("node:vm");
const React = require("react");
const ts = require("typescript");

let dimensions = { width: 411, height: 914, fontScale: 1 };
let keyboardVisible = false;
let offline = false;
let dismissals = 0;
const native = {
  StyleSheet: { create: (styles) => styles },
  View: "View", Text: "Text", TextInput: "TextInput", TouchableOpacity: "TouchableOpacity",
  ScrollView: "ScrollView", KeyboardAvoidingView: "KeyboardAvoidingView", Modal: "Modal",
  Image: "Image", ActivityIndicator: "ActivityIndicator", Platform: { OS: "android" },
  Keyboard: { isVisible: () => keyboardVisible, dismiss: () => { dismissals++; } },
  useWindowDimensions: () => dimensions,
};
const modules = {
  react: { ...React, useMemo: (create) => create(), useState: (value) => [value, () => {}], useEffect: () => {}, useRef: (value) => ({ current: value }) },
  "react-native": native,
  "react-native-gesture-handler": {
    GestureDetector: "GestureDetector",
    Gesture: { Pan: () => {
      const gesture = {};
      for (const key of ["enabled", "minDistance", "maxPointers", "runOnJS", "onBegin", "onUpdate", "onFinalize"]) {
        gesture[key] = (value) => { gesture[key] = value; return gesture; };
      }
      return gesture;
    } },
  },
  "@expo/vector-icons": { Ionicons: "Ionicons" },
  "expo-router": { useRouter: () => ({}), usePathname: () => "/flights", useLocalSearchParams: () => ({ id: "ui-aircraft" }) },
  "expo-status-bar": { StatusBar: "StatusBar" },
  "react-native-safe-area-context": { SafeAreaView: "SafeAreaView", useSafeAreaInsets: () => ({ top: 24, bottom: 24, left: 0, right: 0 }) },
  "@/components/layout/five-icon-nav": { __esModule: true, default: "FiveIconNav" },
  "@/components/layout/sidebar": { __esModule: true, default: "Sidebar" },
  "@/context/auth-context": { useAuth: () => ({ offline }) },
  "@/hooks/use-keyboard-layout": { useKeyboardBackHandler: () => {}, useKeyboardVisible: () => keyboardVisible },
};
function load(path) {
  const result = { exports: {} };
  const code = ts.transpileModule(readFileSync(resolve(__dirname, "..", path), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React, esModuleInterop: true },
  }).outputText;
  vm.runInNewContext(code, { module: result, exports: result.exports, require: (name) => {
    if (name.startsWith("@/assets/")) return 1;
    if (!(name in modules)) throw new Error("Missing UI test module: " + name);
    return modules[name];
  } });
  return result.exports;
}
modules["@/constants/ui"] = load("constants/ui.ts");
const { AppScreen, AppButton, FormField, FormRow, SelectField, InfoBox } = load("components/ui/app-ui.tsx");
const { AppModal } = load("components/ui/app-modal.tsx");
modules["@/components/ui/app-ui"] = { AppScreen, AppButton, InfoBox, EmptyState: "EmptyState" };
modules["@/components/ui/app-modal"] = { AppModal: "AppModal" };
modules["@/components/record-actions"] = { RecordActions: "RecordActions" };
modules["@/utils/responsive-layout"] = load("utils/responsive-layout.ts");
const { DecisionModal } = load("components/ui/decision-modal.tsx");
const { default: FiveIconNav } = load("components/layout/five-icon-nav.tsx");
modules["@/context/aircraft-context"] = { useAircraft: () => ({ aircraft: [{ id: "ui-aircraft", registration: "N123AB" }] }) };
modules["@/context/flight-context"] = { useFlights: () => ({ flights: [] }) };
modules["@/services/aircraft-pdf"] = { shareAircraftPdf: () => {} };
modules["@/utils/flight-format"] = { formatHours: () => "0", formatFlightDate: () => "19 Nov 2026" };
modules["@/utils/aircraft-details"] = {
  aircraftName: () => "Demo aircraft", findAircraft: (items) => items[0],
  getAircraftFlightSummary: () => ({ durationMinutes: 0, flightCount: 0 }),
  getAircraftDetails: () => [{ label: "Manufacturer / Make", value: "Cessna Aircraft Company" }],
};
const { default: AircraftDetailsScreen } = load("app/aircraft_details.tsx");
const { default: FlightCard } = load("components/flight-card.tsx");
modules["expo-image-picker"] = {};
modules["react-native-svg"] = { __esModule: true, default: "Svg", Circle: "Circle", Ellipse: "Ellipse", Path: "Path" };
modules["@/utils/signature"] = load("utils/signature.ts");
const { SignaturePad } = load("components/ui/signature-pad.tsx");
modules["@/context/profile-context"] = { useProfile: () => ({ profile: { fullName: "Alexandra Montgomery-Reyes", email: "android-audit@example.test", role: "instructor" } }) };
modules["@/context/logbook-records-context"] = { useLogbookRecords: () => ({ pilotDetails: {} }) };
modules["@/components/ui/decision-modal"] = { DecisionModal: "DecisionModal" };
modules["@/components/ui/date-field"] = { DateField: "DateField" };
const { default: ProfileScreen } = load("app/profile.tsx");
function style(value) { return Object.assign({}, ...[value].flat(Infinity).filter(Boolean)); }
function find(element, type) {
  if (!element || typeof element !== "object") return null;
  if (element.type === type) return element;
  for (const child of React.Children.toArray(element.props?.children)) {
    const found = find(child, type);
    if (found) return found;
  }
  return null;
}
function all(element, type) {
  if (!element || typeof element !== "object") return [];
  return [...(element.type === type ? [element] : []), ...React.Children.toArray(element.props?.children).flatMap((child) => all(child, type))];
}

test("the pad locks scrolling only while drawing and commits completed strokes only", () => {
  const strokes = [], drawing = [];
  const pad = SignaturePad({ label: "Pilot", value: "M1 2 L3 4", onChange: (path) => strokes.push(path), onDrawingChange: (active) => drawing.push(active) });
  const box = all(pad, "View").find((item) => item.props.onLayout).props;
  box.onLayout({ nativeEvent: { layout: { width: 160, height: 70 } } });
  const { gesture } = find(pad, "GestureDetector").props;
  const point = (x, y) => ({ x, y, numberOfPointers: 1 });
  assert.equal(gesture.minDistance, 0);
  assert.equal(gesture.maxPointers, 1);
  gesture.onBegin(point(10, 20));
  gesture.onFinalize(point(10, 20), true);
  gesture.onBegin(point(10, 20));
  gesture.onUpdate(point(30, 40));
  gesture.onFinalize(point(30, 40), false);
  assert.deepEqual(strokes, []);
  gesture.onBegin(point(10, 20));
  gesture.onUpdate(point(30, 40));
  gesture.onFinalize(point(200, -1), true);
  assert.deepEqual(strokes, ["M1 2 L3 4 M20 40 L60 80 L320 0"]);
  assert.deepEqual(drawing, [true, false, true, false, true, false]);
  assert.equal(find(AppScreen({ title: "Sign", scrollEnabled: false }), "ScrollView").props.scrollEnabled, false);
});

test("form input groups keep their intrinsic height instead of collapsing inside a row", () => {
  const field = FormField({ label: "Manufacturer", layout: "row" });
  const group = field.props.children;
  assert.equal(style(group.props.style).flex, undefined);
  assert.ok(style(group.props.children[0].props.style).minHeight >= 48);
  assert.equal(group.props.children[0].props.numberOfLines, 1);
});

test("remarks remain multiline while ordinary input hints stay on one line", () => {
  const field = FormField({ label: "Remarks", multiline: true });
  const input = find(field, "TextInput");
  assert.equal(input.props.multiline, true);
  assert.equal(input.props.numberOfLines, undefined);
});

test("stacked form rows do not use a zero-height flex basis on narrow screens or large text", () => {
  for (const value of [{ width: 320, fontScale: 1 }, { width: 411, fontScale: 1.3 }]) {
    dimensions = { ...dimensions, ...value };
    const row = FormRow({ label: "Departure", children: "input" });
    assert.equal(style(row.props.style).flexDirection, "column");
    assert.equal(style(row.props.children[1].props.style).flex, undefined);
  }
  dimensions = { width: 411, height: 914, fontScale: 1 };
  assert.equal(style(FormRow({ label: "Departure", children: "input" }).props.children[1].props.style).flex, 1);
});

test("button text can wrap within its touch target rather than overflow beside an icon", () => {
  const button = AppButton({ label: "Export as PDF", icon: "document-text-outline", onPress() {} });
  const label = find(button, "Text");
  assert.equal(style(label.props.style).flexShrink, 1);
  assert.equal(style(label.props.style).textAlign, "center");
  assert.ok(style(button.props.style).minHeight >= 48);
});

test("Android screens reserve keyboard space and hide the bottom navigation while typing", () => {
  keyboardVisible = true;
  const screen = AppScreen({ title: "Flight List", tab: "flights", children: "content" });
  assert.equal(find(screen, "KeyboardAvoidingView").props.behavior, "height");
  assert.equal(find(screen, "FiveIconNav"), null);
  keyboardVisible = false;
  assert.ok(find(AppScreen({ title: "Flight List", tab: "flights", children: "content" }), "FiveIconNav"));
});

test("screens without a bottom navbar protect their content from Android's system navigation area", () => {
  const form = AppScreen({ title: "Registration", children: "form" });
  assert.ok(find(form, "SafeAreaView").props.edges.includes("bottom"));
  const list = AppScreen({ title: "Aircrafts", tab: "aircrafts", children: "list" });
  assert.equal(find(list, "SafeAreaView").props.edges.includes("bottom"), false);
});

test("selecting a field dismisses the keyboard before opening a native picker or sheet", () => {
  let selected = false;
  dismissals = 0;
  const field = SelectField({ label: "Aircraft", value: "Choose aircraft", onPress: () => { selected = true; } });
  find(field, "TouchableOpacity").props.onPress();
  assert.equal(dismissals, 1);
  assert.equal(selected, true);
});

test("all app modal windows draw consistently across Android's status and navigation bars", () => {
  const modal = find(AppModal({ visible: true, transparent: true, children: "dialog" }), "Modal");
  assert.equal(modal.props.statusBarTranslucent, true);
  assert.equal(modal.props.navigationBarTranslucent, true);
  assert.equal(find(AppModal({ visible: false, children: "dialog" }), "StatusBar"), null);
});

test("Back dismisses a modal's keyboard before requesting that the editor close", () => {
  let closed = 0;
  dismissals = 0;
  const modal = find(AppModal({ visible: true, onRequestClose: () => { closed++; } }), "Modal");
  keyboardVisible = true;
  modal.props.onRequestClose({});
  assert.equal(dismissals, 1);
  assert.equal(closed, 0);
  keyboardVisible = false;
  modal.props.onRequestClose({});
  assert.equal(closed, 1);
});

test("light drawers and sheets can keep dark system-bar text without forwarding a custom native prop", () => {
  const dialog = AppModal({ visible: true, transparent: true, statusBarStyle: "dark" });
  assert.equal(find(dialog, "StatusBar").props.style, "dark");
  assert.equal(find(dialog, "Modal").props.statusBarStyle, undefined);
});

test("confirmation actions stay outside the scrolling content on short Android screens", () => {
  dimensions = { width: 320, height: 568, fontScale: 1.3 };
  const dialog = DecisionModal({ visible: true, title: "Confirm aircraft details?", primaryLabel: "Confirm", onPrimary() {}, secondaryLabel: "Cancel" });
  assert.equal(find(find(dialog, "ScrollView"), AppButton), null);
  assert.ok(find(dialog, AppButton));
  dimensions = { width: 411, height: 914, fontScale: 1 };
});

test("compact layouts account for both screen width and the user's font size", () => {
  const { isCompactWidth } = modules["@/utils/responsive-layout"];
  assert.equal(isCompactWidth(411, 1), false);
  assert.equal(isCompactWidth(320, 1), true);
  assert.equal(isCompactWidth(411, 1.3), true);
});

test("stacked aircraft details give their values intrinsic height instead of hiding them", () => {
  dimensions = { width: 320, height: 568, fontScale: 1.3 };
  const screen = AircraftDetailsScreen();
  const value = all(screen, "Text").find((element) => element.props.children === "Cessna Aircraft Company");
  assert.ok(value);
  assert.equal(style(value.props.style).flex, 0);
  dimensions = { width: 411, height: 914, fontScale: 1 };
});

test("navbar labels fit a single line and use the shared font rather than Android's synthesized weight", () => {
  const labels = all(FiveIconNav({ active: "dashboard" }), "Text");
  assert.equal(labels.length, 5);
  for (const label of labels) {
    assert.equal(label.props.numberOfLines, 1);
    assert.equal(label.props.adjustsFontSizeToFit, true);
  }
  assert.equal(style(labels[0].props.style).fontFamily, modules["@/constants/ui"].font.semibold);
  assert.equal(style(labels[0].props.style).fontWeight, undefined);
});

test("the offline notice is inside the screen's safe, scrolling content", () => {
  offline = true;
  const screen = AppScreen({ title: "Logbook", tab: "logbook", children: "journal" });
  assert.ok(find(find(find(screen, "SafeAreaView"), "ScrollView"), InfoBox));
  offline = false;
});

test("compact flight-card captions keep their natural height above the record badge", () => {
  dimensions = { width: 320, height: 568, fontScale: 1.3 };
  const card = FlightCard({ flight: { date: "2026-11-19", departure: "KAPA", destination: "KDEN", aircraftType: "Cessna 172S", aircraftRegistration: "N123AB", instructor: "Captain Christopher Montgomery-Reyes", landings: "1", period: "Day", durationMinutes: 150 }, onPress() {} });
  const caption = all(card, "Text").find((element) => element.props.children === "Instructor: Captain Christopher Montgomery-Reyes");
  assert.equal(style(caption.props.style).flex, undefined);
  const footer = all(card, "View").find((element) => style(element.props.style).minHeight === 36);
  assert.equal(style(footer.props.style).flexDirection, "column");
  assert.ok(all(card, "Text").some((element) => element.props.children === "1 landing"));
  dimensions = { width: 411, height: 914, fontScale: 1 };
});

test("compact profile cards give long identities the full card width without a collapsing vertical flex child", () => {
  dimensions = { width: 320, height: 568, fontScale: 1.3 };
  const card = all(ProfileScreen(), "TouchableOpacity").find((element) => element.props.accessibilityLabel === "Edit your profile");
  assert.equal(style(card.props.style).flexDirection, "column");
  const identity = React.Children.toArray(card.props.children)[1];
  assert.equal(style(identity.props.style).flex, undefined);
  dimensions = { width: 411, height: 914, fontScale: 1 };
  const standardCard = all(ProfileScreen(), "TouchableOpacity").find((element) => element.props.accessibilityLabel === "Edit your profile");
  assert.equal(style(standardCard.props.style).flexDirection, "row");
});
