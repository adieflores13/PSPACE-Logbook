import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useRef, useState } from "react";
import { Keyboard, StyleSheet, Text, View } from "react-native";
import { AppButton, AppScreen, FormField, InfoBox, SelectField } from "@/components/ui/app-ui";
import { DateField } from "@/components/ui/date-field";
import { DecisionModal } from "@/components/ui/decision-modal";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { SelectionSheet } from "@/components/ui/selection-sheet";
import { palette, surfaces, type } from "@/constants/ui";
import { useAircraft } from "@/context/aircraft-context";
import { useFlights } from "@/context/flight-context";
import { useUnsavedChanges } from "@/hooks/use-unsaved-changes";
import type { AddFlightInput, EngineCode, OperationCode, PicCapacity } from "@/types/records";
import { formatClockDuration, formatFlightDate, minutesBetween, parseOptionalDuration, todayISO } from "@/utils/flight-format";
import { engineFromAircraft, operationFromAircraft, pilotFunctionLabel } from "@/utils/flight-record";
import { validateFlightInput } from "@/utils/flight-validation";

type Role = "PIC" | "Dual" | "Co-pilot" | "Instructor" | "Split";
type Portion = "none" | "all" | "part";
const ROLE_OPTIONS = [{ value: "PIC", label: "PIC" }, { value: "Dual", label: "Dual" }, { value: "Co-pilot", label: "Co-pilot" }, { value: "Instructor", label: "Instructor" }, { value: "Split", label: "Split time" }] as const;
const PORTION_OPTIONS = [{ value: "none", label: "None" }, { value: "all", label: "Whole flight" }, { value: "part", label: "Part" }] as const;

/** Minutes for a None / Whole flight / Part choice. */
const portion = (mode: Portion, text: string, total: number) => (mode === "none" ? 0 : mode === "all" ? total : parseOptionalDuration(text));

export default function AddFlightEntryScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ period?: string }>();
  const { aircraft } = useAircraft();
  const { addFlight } = useFlights();
  const initial = useRef({ date: todayISO(), night: (params.period === "Night" ? "all" : "none") as Portion }).current;
  const [date, setDate] = useState(initial.date);
  const [departure, setDeparture] = useState("");
  const [destination, setDestination] = useState("");
  const [blockOff, setBlockOff] = useState("");
  const [blockOn, setBlockOn] = useState("");
  const [aircraftId, setAircraftId] = useState("");
  const [operation, setOperation] = useState<OperationCode>("SP");
  const [engine, setEngine] = useState<EngineCode>("");
  const [picName, setPicName] = useState("SELF");
  const [instructor, setInstructor] = useState("");
  const [role, setRole] = useState<Role>("PIC");
  const [split, setSplit] = useState({ pic: "", copilot: "", dual: "", instructor: "" });
  const [picCapacity, setPicCapacity] = useState<PicCapacity>("");
  const [nightMode, setNightMode] = useState<Portion>(initial.night);
  const [nightText, setNightText] = useState("");
  const [ifrMode, setIfrMode] = useState<Portion>("none");
  const [ifrText, setIfrText] = useState("");
  const [counts, setCounts] = useState({ takeoffsDay: "0", takeoffsNight: "0", landingsDay: "0", landingsNight: "0" });
  const [remarks, setRemarks] = useState("");
  const [weather, setWeather] = useState("");
  const [picker, setPicker] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [error, setError] = useState("");
  const selected = aircraft.find((item) => item.id === aircraftId);

  const total = minutesBetween(blockOff, blockOn);
  const known = Number.isFinite(total) && total > 0 ? total : 0;
  const fn = role === "Split"
    ? { pic: parseOptionalDuration(split.pic), copilot: parseOptionalDuration(split.copilot), dual: parseOptionalDuration(split.dual), instructor: parseOptionalDuration(split.instructor) }
    // AMC1 FCL.050 (i)(8)(iii): instructor time is also entered as PIC.
    : { pic: role === "PIC" || role === "Instructor" ? known : 0, copilot: role === "Co-pilot" ? known : 0, dual: role === "Dual" ? known : 0, instructor: role === "Instructor" ? known : 0 };
  const input: AddFlightInput = {
    date, aircraftId, departure, destination, blockOff, blockOn, engine, operation, picName, picCapacity: fn.pic > 0 ? picCapacity : "", instructor, remarks, weather,
    nightMinutes: portion(nightMode, nightText, known), ifrMinutes: portion(ifrMode, ifrText, known),
    picMinutes: fn.pic, copilotMinutes: fn.copilot, dualMinutes: fn.dual, instructorMinutes: fn.instructor, ...counts,
  };
  const dirty = date !== initial.date || nightMode !== initial.night || picName !== "SELF" || role !== "PIC" || ifrMode !== "none" || !!picCapacity
    || [departure, destination, blockOff, blockOn, aircraftId, instructor, remarks, weather, nightText, ifrText, ...Object.values(split)].some((value) => value.length > 0)
    || Object.values(counts).some((value) => value !== "0");
  const guard = useUnsavedChanges(dirty, saving);

  const chooseAircraft = (id: string) => {
    const item = aircraft.find((entry) => entry.id === id);
    setAircraftId(id);
    // Prefill from the aircraft record; the pilot can still change both.
    setEngine(engineFromAircraft(item));
    setOperation(operationFromAircraft(item));
  };
  const chooseRole = (value: Role) => {
    setRole(value);
    if (value === "Dual" && picName === "SELF") setPicName(instructor);
    if ((value === "PIC" || value === "Instructor") && !picName.trim()) setPicName("SELF");
  };
  const review = () => {
    Keyboard.dismiss();
    const message = validateFlightInput(input, aircraft);
    setError(message ?? "");
    if (!message) setReviewing(true);
  };
  async function save() {
    if (savingRef.current) return;
    savingRef.current = true; setSaving(true); setError("");
    try {
      await addFlight(input);
      setReviewing(false);
      guard.allowExit(() => router.dismissTo("/flights"));
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to save this flight."); }
    finally { savingRef.current = false; setSaving(false); }
  }
  const count = (key: keyof typeof counts, label: string) => <View style={styles.countField}><FormField label={label} value={counts[key]} onChangeText={(value) => setCounts((current) => ({ ...current, [key]: value }))} keyboardType="number-pad" maxLength={3} selectTextOnFocus editable={!saving} /></View>;
  const splitField = (key: keyof typeof split, label: string) => <FormField layout="row" label={label} value={split[key]} onChangeText={(value) => setSplit((current) => ({ ...current, [key]: value }))} keyboardType="numbers-and-punctuation" placeholder="H:MM" editable={!saving} />;

  return <AppScreen title="Add Flight Entry">
    <Section title="Route and time" icon="navigate-outline">
      <DateField layout="row" label="Date" value={date} onChange={setDate} disabled={saving} />
      <FormField layout="row" label="Departure" value={departure} onChangeText={setDeparture} placeholder="ICAO code, e.g. RPLL" autoCapitalize="characters" autoCorrect={false} editable={!saving} />
      <FormField layout="row" label="Dep. time UTC" value={blockOff} onChangeText={setBlockOff} placeholder="HH:MM" keyboardType="numbers-and-punctuation" maxLength={5} editable={!saving} />
      <FormField layout="row" label="Arrival" value={destination} onChangeText={setDestination} placeholder="ICAO code, e.g. RPLC" autoCapitalize="characters" autoCorrect={false} editable={!saving} />
      <FormField layout="row" label="Arr. time UTC" value={blockOn} onChangeText={setBlockOn} placeholder="HH:MM" keyboardType="numbers-and-punctuation" maxLength={5} editable={!saving} />
      <View style={styles.total}><Ionicons name="time-outline" size={18} color={palette.navy} /><Text style={type.label}>Total time of flight: {known ? formatClockDuration(known) : "enter both times"}</Text></View>
    </Section>

    <Section title="Aircraft" icon="airplane-outline">
      <SelectField layout="row" label="Aircraft" value={selected ? selected.registration + " - " + selected.makeModelVariant.replaceAll(" / ", " ") : aircraft.length ? "Select an aircraft" : "No saved aircrafts"} onPress={() => setPicker(true)} disabled={!aircraft.length || saving} />
      {!aircraft.length && <><InfoBox>Add an aircraft before recording a flight.</InfoBox><AppButton compact label="Add Aircraft" variant="outline" onPress={() => router.push("/aircraft_registration")} /></>}
      <SegmentedControl label="Operation" value={operation} onChange={setOperation} disabled={saving} options={[{ value: "SP", label: "Single-pilot" }, { value: "MP", label: "Multi-pilot" }]} />
      {operation === "SP" && <SegmentedControl label="Engine" value={engine} onChange={setEngine} disabled={saving} options={[{ value: "SE", label: "Single-engine (SE)" }, { value: "ME", label: "Multi-engine (ME)" }]} />}
    </Section>

    <Section title="Pilot function" icon="person-outline">
      <SegmentedControl label="Your role" value={role} onChange={chooseRole} disabled={saving} options={ROLE_OPTIONS} />
      {role === "Split" ? <>{splitField("pic", "PIC")}{splitField("copilot", "Co-pilot")}{splitField("dual", "Dual")}{splitField("instructor", "Instructor")}<Text style={type.caption}>Instructor time is also counted as PIC, so include it in PIC time too.</Text></>
        : <Text style={type.caption}>{known ? `${formatClockDuration(known)} logged as ${pilotFunctionLabel({ picMinutes: fn.pic, copilotMinutes: fn.copilot, dualMinutes: fn.dual, instructorMinutes: fn.instructor, picCapacity: "" })}.` : "The whole flight time is logged for this role."}</Text>}
      {fn.pic > 0 && <SegmentedControl label="PIC time flown as" value={picCapacity} onChange={setPicCapacity} disabled={saving} options={[{ value: "", label: "PIC" }, { value: "SPIC", label: "SPIC (student)" }, { value: "PICUS", label: "PICUS" }]} />}
      {!!picCapacity && <InfoBox>{picCapacity} time must be countersigned by the {picCapacity === "SPIC" ? "instructor" : "aircraft PIC"}. After saving, open the flight and choose Countersign.</InfoBox>}
      <FormField layout="row" label="Name(s) PIC" value={picName} onChangeText={setPicName} placeholder="SELF or the PIC's name" autoCapitalize="words" editable={!saving} />
      <FormField layout="row" label="Instructor" value={instructor} onChangeText={setInstructor} placeholder="Optional" autoCapitalize="words" editable={!saving} />
    </Section>

    <Section title="Operational conditions" icon="moon-outline">
      <SegmentedControl label="Night time" value={nightMode} onChange={setNightMode} disabled={saving} options={PORTION_OPTIONS} />
      {nightMode === "part" && <FormField layout="row" label="Night time" value={nightText} onChangeText={setNightText} placeholder="H:MM" keyboardType="numbers-and-punctuation" editable={!saving} />}
      <SegmentedControl label="IFR time" value={ifrMode} onChange={setIfrMode} disabled={saving} options={PORTION_OPTIONS} />
      {ifrMode === "part" && <FormField layout="row" label="IFR time" value={ifrText} onChangeText={setIfrText} placeholder="H:MM" keyboardType="numbers-and-punctuation" editable={!saving} />}
    </Section>

    <Section title="Takeoffs and landings" icon="swap-vertical-outline">
      <View style={styles.counts}>{count("takeoffsDay", "Takeoffs day")}{count("takeoffsNight", "Takeoffs night")}</View>
      <View style={styles.counts}>{count("landingsDay", "Landings day")}{count("landingsNight", "Landings night")}</View>
      <Text style={type.caption}>Count only the takeoffs and landings you made as pilot flying.</Text>
    </Section>

    <Section title="Remarks" icon="document-text-outline">
      <FormField label="Remarks" value={remarks} onChangeText={setRemarks} placeholder="Training, manoeuvres, instrument training, checks" multiline editable={!saving} />
      <FormField layout="row" label="Weather" value={weather} onChangeText={setWeather} placeholder="Optional" editable={!saving} />
    </Section>

    <InfoBox>Times are UTC. Total time runs from when the aircraft first moves for takeoff until it comes to rest. Times can be typed as H:MM or decimal hours.</InfoBox>
    {error && !reviewing ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    <View style={styles.actions}><AppButton compact label="Save Flight" disabled={!selected || saving} onPress={review} /><AppButton compact label="Cancel" variant="outline" disabled={saving} onPress={() => router.back()} /></View>
    <SelectionSheet visible={picker} title="Choose an aircraft" selected={aircraftId} options={aircraft.map((item) => ({ value: item.id, label: item.registration, description: [item.makeModelVariant.replaceAll(" / ", " "), item.engineCategory, item.pilotOperation].filter(Boolean).join(" · ") }))} onSelect={chooseAircraft} onClose={() => setPicker(false)} />
    <DecisionModal visible={reviewing} title="Confirm Flight Entry?" icon="airplane-outline" primaryLabel="Confirm" onPrimary={() => { void save(); }} secondaryLabel="Cancel" onSecondary={() => setReviewing(false)} loading={saving} error={error}>
      <Text style={styles.confirmText}>{formatFlightDate(date)}</Text>
      <Text style={styles.confirmText}>{selected?.registration} · {departure.trim().toUpperCase()} {blockOff} → {destination.trim().toUpperCase()} {blockOn} UTC</Text>
      <Text style={type.caption}>Total {formatClockDuration(known)} · {operation === "MP" ? "Multi-pilot" : `Single-pilot ${engine}`} · {pilotFunctionLabel({ picMinutes: input.picMinutes, copilotMinutes: input.copilotMinutes, dualMinutes: input.dualMinutes, instructorMinutes: input.instructorMinutes, picCapacity: input.picCapacity })}</Text>
      <Text style={type.caption}>PIC: {picName.trim()}{input.nightMinutes ? ` · Night ${formatClockDuration(input.nightMinutes)}` : ""}{input.ifrMinutes ? ` · IFR ${formatClockDuration(input.ifrMinutes)}` : ""}</Text>
    </DecisionModal>
    <DecisionModal visible={guard.visible} title="Discard unsaved changes?" description="Your flight entry has not been saved." tone="warning" icon="warning-outline" primaryLabel="Keep Editing" onPrimary={guard.keepEditing} secondaryLabel="Discard Changes" onSecondary={guard.discard} onDismiss={guard.keepEditing} />
  </AppScreen>;
}

function Section({ title, icon, children }: { title: string; icon: keyof typeof Ionicons.glyphMap; children: React.ReactNode }) {
  return <View style={[surfaces.card, styles.section]}>
    <View style={styles.sectionTitle}><Ionicons name={icon} size={20} color={palette.navy} /><Text style={type.heading}>{title}</Text></View>
    {children}
  </View>;
}
const styles = StyleSheet.create({
  section: { gap: 12 }, sectionTitle: { flexDirection: "row", alignItems: "center", gap: 8 },
  total: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: palette.soft, borderRadius: 5, padding: 10 },
  counts: { flexDirection: "row", gap: 10 }, countField: { flex: 1 },
  actions: { gap: 12, marginTop: 8 }, error: { ...type.body, color: palette.danger }, confirmText: { ...type.label, textAlign: "center", fontSize: 12 },
});
