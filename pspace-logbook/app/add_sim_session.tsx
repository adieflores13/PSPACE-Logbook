import { useRouter } from "expo-router";
import React, { useRef, useState } from "react";
import { Keyboard, StyleSheet, Text, View } from "react-native";
import { AppButton, AppScreen, FormField, InfoBox, SelectField } from "@/components/ui/app-ui";
import { DateField } from "@/components/ui/date-field";
import { DecisionModal } from "@/components/ui/decision-modal";
import { SelectionSheet } from "@/components/ui/selection-sheet";
import { palette, type } from "@/constants/ui";
import { useLogbookRecords } from "@/context/logbook-records-context";
import { useUnsavedChanges } from "@/hooks/use-unsaved-changes";
import { SIM_DEVICES, type AddSimSessionInput, type SimDevice } from "@/types/records";
import { formatDuration, formatFlightDate, parseDuration, todayISO } from "@/utils/flight-format";
import { simDeviceLabel } from "@/utils/logbook-table";
import { validateSimSessionInput } from "@/utils/logbook-validation";

const DEVICE_HELP: Record<SimDevice, string> = {
  "FNPT I": "Flight and navigation procedures trainer, level I", "FNPT II": "Flight and navigation procedures trainer, level II",
  FTD: "Flight training device: needs aircraft type and qualification number", FFS: "Full flight simulator: needs aircraft type and qualification number", Other: "Describe the device in Aircraft type",
};

export default function AddSimSessionScreen() {
  const router = useRouter();
  const { addSimSession } = useLogbookRecords();
  const initialDate = useRef(todayISO()).current;
  const [date, setDate] = useState(initialDate);
  const [device, setDevice] = useState<SimDevice>("FNPT II");
  const [aircraftType, setAircraftType] = useState("");
  const [qualificationNumber, setQualificationNumber] = useState("");
  const [duration, setDuration] = useState("");
  const [instructor, setInstructor] = useState("");
  const [exercise, setExercise] = useState("");
  const [picking, setPicking] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [error, setError] = useState("");
  const input: AddSimSessionInput = { date, device, aircraftType, qualificationNumber, duration, instructor, exercise };
  const dirty = date !== initialDate || device !== "FNPT II" || [aircraftType, qualificationNumber, duration, instructor, exercise].some((value) => value.length > 0);
  const guard = useUnsavedChanges(dirty, saving);
  const needsType = device === "FFS" || device === "FTD";
  const review = () => {
    Keyboard.dismiss();
    const message = validateSimSessionInput(input);
    setError(message ?? "");
    if (!message) setReviewing(true);
  };
  async function save() {
    if (savingRef.current) return;
    savingRef.current = true; setSaving(true); setError("");
    try {
      await addSimSession(input);
      setReviewing(false);
      guard.allowExit(() => router.back());
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to save this session."); }
    finally { savingRef.current = false; setSaving(false); }
  }
  return <AppScreen title="Add Simulator Session">
    <View style={styles.form}>
      <DateField layout="row" label="Date" value={date} onChange={setDate} disabled={saving} />
      <SelectField layout="row" label="Device" value={device} onPress={() => setPicking(true)} disabled={saving} />
      <FormField layout="row" label={needsType ? "Aircraft type" : "Aircraft type (optional)"} value={aircraftType} onChangeText={setAircraftType} placeholder={device === "Other" ? "Describe the device" : "e.g. B747-400"} autoCapitalize="characters" autoCorrect={false} editable={!saving} />
      <FormField layout="row" label={needsType ? "Qualification no." : "Qualification no. (optional)"} value={qualificationNumber} onChangeText={setQualificationNumber} placeholder="e.g. Q1234" autoCapitalize="characters" autoCorrect={false} editable={!saving} />
      <FormField layout="row" label="Total time" value={duration} onChangeText={setDuration} keyboardType="numbers-and-punctuation" placeholder="HH:MM or decimal, e.g. 1:30" editable={!saving} />
      <FormField layout="row" label="Instructor" value={instructor} onChangeText={setInstructor} placeholder="Optional" editable={!saving} />
      <FormField layout="row" label="Exercise" value={exercise} onChangeText={setExercise} placeholder="e.g. Revalidation proficiency check" multiline editable={!saving} />
    </View>
    <InfoBox>Total time includes every exercise in the device, including pre- and after-flight checks. The session appears in column 11 of your logbook table.</InfoBox>
    {error && !reviewing ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    <View style={styles.actions}><AppButton compact label="Save Session" disabled={saving} onPress={review} /><AppButton compact label="Cancel" variant="outline" disabled={saving} onPress={() => router.back()} /></View>
    <SelectionSheet visible={picking} title="Training device" selected={device} options={SIM_DEVICES.map((value) => ({ value, label: value, description: DEVICE_HELP[value] }))} onSelect={(value) => setDevice(value as SimDevice)} onClose={() => setPicking(false)} />
    <DecisionModal visible={reviewing} title="Confirm Simulator Session?" icon="desktop-outline" primaryLabel="Confirm" onPrimary={() => { void save(); }} secondaryLabel="Cancel" onSecondary={() => setReviewing(false)} loading={saving} error={error}>
      <Text style={styles.confirmText}>{formatFlightDate(date)}</Text><Text style={styles.confirmText}>{simDeviceLabel(input)}</Text><Text style={type.caption}>Total time: {formatDuration(parseDuration(duration) || 0)}</Text>
    </DecisionModal>
    <DecisionModal visible={guard.visible} title="Discard unsaved changes?" description="Your simulator session has not been saved." tone="warning" icon="warning-outline" primaryLabel="Keep Editing" onPrimary={guard.keepEditing} secondaryLabel="Discard Changes" onSecondary={guard.discard} onDismiss={guard.keepEditing} />
  </AppScreen>;
}
const styles = StyleSheet.create({
  form: { gap: 12, paddingTop: 12 }, actions: { gap: 12, marginTop: 8 }, error: { ...type.body, color: palette.danger }, confirmText: { ...type.label, textAlign: "center", fontSize: 12 },
});
