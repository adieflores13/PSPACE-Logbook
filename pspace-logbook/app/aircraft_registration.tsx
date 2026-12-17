import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useRef, useState } from "react";
import { Keyboard, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import RegistrationStatusModal from "@/components/registration-status-modal";
import { AppButton, AppScreen, FormField, InfoBox, SectionHeading } from "@/components/ui/app-ui";
import { DecisionModal } from "@/components/ui/decision-modal";
import { palette, type } from "@/constants/ui";
import { useAircraft } from "@/context/aircraft-context";
import { useUnsavedChanges } from "@/hooks/use-unsaved-changes";
import { ENGINE_CATEGORIES, PILOT_OPERATIONS, type AddAircraftInput, type Aircraft } from "@/types/records";
import { type AircraftFormErrors, aircraftName, validateAircraftInput } from "@/utils/aircraft-details";

export default function AircraftRegistrationScreen() {
  const router = useRouter();
  const { returnTo, editId } = useLocalSearchParams<{ returnTo?: string; editId?: string }>();
  const returnToFlight = returnTo === "flight";
  const { aircraft, addAircraft, updateAircraft } = useAircraft();
  const original = useRef(aircraft.find((item) => item.id === editId)).current;
  const initial = useRef<AddAircraftInput>(original ?? { registration: "", make: "", model: "", variant: "" }).current;
  const [form, setForm] = useState<AddAircraftInput>(initial);
  const [fieldErrors, setFieldErrors] = useState<AircraftFormErrors>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const [modalState, setModalState] = useState<"confirm" | "success" | null>(null);
  const [saving, setSaving] = useState(false);
  const [showMore, setShowMore] = useState(false);
  const [savedAircraft, setSavedAircraft] = useState<Aircraft | null>(null);
  const saveInProgress = useRef(false);
  const dirty = (Object.keys(form) as (keyof AddAircraftInput)[]).some((key) => (form[key] ?? "") !== (initial[key] ?? ""));
  const guard = useUnsavedChanges(!savedAircraft && dirty, saving);
  const updateField = (field: keyof AddAircraftInput, value: string) => { setForm((current) => ({ ...current, [field]: value })); setFieldErrors((current) => ({ ...current, [field]: undefined })); setSaveError(null); };
  const leave = () => router.canGoBack() ? router.back() : router.replace("/aircrafts");
  const finish = () => {
    if (!savedAircraft) return;
    guard.allowExit(() => returnToFlight
      ? router.dismissTo({ pathname: "/add_flight_entry", params: { selectedAircraftId: savedAircraft.id } })
      : router.replace({ pathname: "/aircraft_details", params: { id: savedAircraft.id } }));
  };
  const review = () => {
    Keyboard.dismiss();
    const errors = validateAircraftInput(form, aircraft.filter((item) => item.id !== original?.id));
    setFieldErrors(errors); setSaveError(null);
    if (!Object.keys(errors).length) setModalState("confirm");
  };
  const save = async () => {
    if (saveInProgress.current || savedAircraft) return;
    saveInProgress.current = true; setSaving(true); setSaveError(null);
    try {
      if (original) {
        await updateAircraft(original, form);
        setModalState(null);
        guard.allowExit(leave);
      } else {
        const result = await addAircraft(form);
        setSavedAircraft(result); setModalState("success");
      }
    }
    catch (cause) { setSaveError(cause instanceof Error ? cause.message : "Unable to save this aircraft."); }
    finally { saveInProgress.current = false; setSaving(false); }
  };
  const field = (key: keyof AddAircraftInput) => ({ value: form[key] ?? "", onChangeText: (value: string) => updateField(key, value), error: fieldErrors[key], editable: !saving && !savedAircraft });
  if (editId && !original) return <AppScreen title="Edit Aircraft" onBack={leave}><InfoBox>This aircraft is no longer available.</InfoBox></AppScreen>;
  return <AppScreen title={original ? "Edit Aircraft" : "Registration"} onBack={leave}>
    <SectionHeading title="Aircraft Registration" />
    <Text style={type.caption}>Registration, manufacturer, model and engine category are required.</Text>
    <View style={styles.form}>
      <FormField layout="row" label="Registration *" placeholder="e.g. N123AB" autoCapitalize="characters" autoCorrect={false} {...field("registration")} />
      <FormField layout="row" label="Manufacturer *" placeholder="e.g. Cessna" {...field("make")} />
      <FormField layout="row" label="Model *" placeholder="e.g. 172S" {...field("model")} />
      <FormField layout="row" label="Variant" placeholder="Optional" {...field("variant")} />
      <FormField layout="row" label="Aircraft type" placeholder="e.g. Airplane" {...field("category")} />
      <FormField layout="row" label="Home base" placeholder="Airport or location" {...field("homeBase")} />
    </View>
    <Text style={type.heading}>Engine Category *</Text>
    <View style={styles.categories}>{ENGINE_CATEGORIES.map((engine) => <TouchableOpacity disabled={saving || !!savedAircraft} key={engine} accessibilityRole="radio" accessibilityState={{ checked: form.engineCategory === engine }} style={[styles.category, form.engineCategory === engine && styles.selected]} onPress={() => updateField("engineCategory", engine)}><Ionicons name={engine === "Multi-Engine" ? "git-compare-outline" : "airplane-outline"} size={23} color={form.engineCategory === engine ? palette.surface : palette.navy} /><Text style={[styles.categoryLabel, form.engineCategory === engine && styles.selectedText]}>{engine === "Single-Engine" ? "Single-Engine (SE)" : "Multi-Engine (ME)"}</Text></TouchableOpacity>)}</View>
    {fieldErrors.engineCategory && <Text style={styles.error}>{fieldErrors.engineCategory}</Text>}
    <Text style={type.heading}>Crew Requirement</Text>
    <View style={styles.categories}>{PILOT_OPERATIONS.map((operation) => { const checked = (form.pilotOperation ?? "Single-pilot") === operation; return <TouchableOpacity disabled={saving || !!savedAircraft} key={operation} accessibilityRole="radio" accessibilityState={{ checked }} style={[styles.category, checked && styles.selected]} onPress={() => updateField("pilotOperation", operation)}><Ionicons name={operation === "Multi-pilot" ? "people-outline" : "person-outline"} size={23} color={checked ? palette.surface : palette.navy} /><Text style={[styles.categoryLabel, checked && styles.selectedText]}>{operation}</Text></TouchableOpacity>; })}</View>
    <Text style={type.caption}>Multi-pilot means the type certificate or operation requires more than one pilot. It sets the default for flights in this aircraft.</Text>
    <TouchableOpacity style={styles.more} accessibilityRole="button" accessibilityState={{ expanded: showMore }} onPress={() => setShowMore(!showMore)}><Text style={type.label}>Additional aircraft details</Text><Ionicons name={showMore ? "chevron-up" : "chevron-down"} size={18} color={palette.navy} /></TouchableOpacity>
    {showMore && <View style={styles.form}><FormField layout="row" label="Serial number" placeholder="Optional" {...field("serialNumber")} /><FormField layout="row" label="Year model" placeholder="YYYY" keyboardType="number-pad" maxLength={4} {...field("yearModel")} /><FormField layout="row" label="Occupants" placeholder="Optional" keyboardType="number-pad" {...field("maxOccupants")} /><FormField layout="row" label="Fuel type" placeholder="Optional" {...field("fuelType")} /><FormField layout="row" label="Registration date" placeholder="YYYY-MM-DD" maxLength={10} {...field("registrationDate")} /><FormField layout="row" label="Expiry date" placeholder="YYYY-MM-DD" maxLength={10} {...field("expiryDate")} /></View>}
    <InfoBox>{original ? "New flights will use these details. To change the aircraft in a logged flight, edit that flight separately." : "Save this aircraft to select it when adding flights. Unknown details can be left blank."}</InfoBox>
    {Object.values(fieldErrors).some(Boolean) && <Text accessibilityRole="alert" style={styles.error}>Review the highlighted fields.</Text>}
    <View style={styles.actions}><AppButton compact label={original ? "Save Changes" : "Proceed"} onPress={review} loading={saving} disabled={!!savedAircraft || (!!original && !dirty)} /><AppButton compact label="Cancel" variant="outline" onPress={leave} disabled={saving} /></View>
    {original ? <DecisionModal visible={modalState === "confirm"} title="Update Aircraft?" icon="airplane-outline"
      description={form.registration.trim().toUpperCase() + " · " + aircraftName(form)} primaryLabel="Save Changes" onPrimary={() => { void save(); }}
      secondaryLabel="Cancel" onSecondary={() => setModalState(null)} loading={saving} error={saveError ?? undefined} /> :
    <RegistrationStatusModal visible={modalState !== null} variant={modalState ?? "confirm"} registration={savedAircraft?.registration ?? form.registration.trim().toUpperCase()} aircraftType={aircraftName(savedAircraft ?? form)} homeBase={savedAircraft?.homeBase ?? form.homeBase} successLabel={returnToFlight ? "Return to Flight" : undefined} loading={saving} error={saveError} onConfirm={() => { void save(); }} onCancel={() => { if (!saving) { if (savedAircraft) { if (returnToFlight) finish(); else guard.allowExit(() => router.dismissTo("/aircrafts")); } else setModalState(null); } }} onViewRegistration={finish} />
    }
    <DecisionModal visible={guard.visible} title="Discard unsaved changes?" description="Your aircraft details have not been saved." icon="warning-outline" tone="warning" primaryLabel="Keep Editing" onPrimary={guard.keepEditing} secondaryLabel="Discard Changes" onSecondary={guard.discard} onDismiss={guard.keepEditing} />
  </AppScreen>;
}
const styles = StyleSheet.create({ form: { gap: 12 }, categories: { flexDirection: "row", flexWrap: "wrap", gap: 10 }, category: { minHeight: 54, width: "48%", flexGrow: 1, borderWidth: 1.5, borderColor: palette.border, borderRadius: 5, paddingHorizontal: 12, paddingVertical: 10, flexDirection: "row", alignItems: "center", gap: 10 }, categoryLabel: { ...type.label, fontSize: 11, flex: 1 }, selected: { backgroundColor: palette.navy }, selectedText: { color: palette.surface }, more: { minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderTopWidth: 1, borderTopColor: palette.border }, actions: { gap: 12, marginTop: 6 }, error: { ...type.body, color: palette.danger } });
