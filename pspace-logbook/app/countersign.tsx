import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useRef, useState } from "react";
import { Keyboard, StyleSheet, Text, View } from "react-native";
import { AppButton, AppScreen, EmptyState, FormField, InfoBox, SelectField } from "@/components/ui/app-ui";
import { DecisionModal } from "@/components/ui/decision-modal";
import { SelectionSheet } from "@/components/ui/selection-sheet";
import { SignaturePad, SignatureView } from "@/components/ui/signature-pad";
import { palette, surfaces, type } from "@/constants/ui";
import { useFlights } from "@/context/flight-context";
import { useLogbookRecords } from "@/context/logbook-records-context";
import { useUnsavedChanges } from "@/hooks/use-unsaved-changes";
import { ENDORSEMENT_KINDS, OPERATION_FORMS, SIGNER_ROLES, type AddEndorsementInput, type EndorsementKind, type OperationForm, type SignerRole } from "@/types/records";
import { formatDuration, formatFlightDate } from "@/utils/flight-format";
import { endorsementsFor, simDeviceLabel } from "@/utils/logbook-table";
import { validateEndorsementInput } from "@/utils/logbook-validation";

const KIND_HELP: Record<EndorsementKind, string> = {
  SPIC: "Student pilot-in-command time, signed by the instructor", PICUS: "PIC under supervision, signed by the aircraft PIC",
  "Skill test": "Signed by the examiner", "Proficiency check": "Signed by the examiner", Revalidation: "SEP/TMG class or SE helicopter type rating revalidation, signed by the instructor",
  Instruction: "Instruction time certified by the instructor",
};
const ROLE_LABEL: Record<SignerRole, string> = { PIC: "Pilot-in-command (PIC)", FI: "Flight instructor (FI)", FE: "Flight examiner (FE)" };
const DEFAULT_ROLE: Record<EndorsementKind, SignerRole> = { SPIC: "FI", PICUS: "PIC", "Skill test": "FE", "Proficiency check": "FE", Revalidation: "FI", Instruction: "FI" };
const isCheck = (kind: EndorsementKind) => kind === "Skill test" || kind === "Proficiency check";

export default function CountersignScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ entryId?: string; kind?: string }>();
  const entryKind = params.kind === "sim" ? "sim" : "flight";
  const entryId = params.entryId ?? "";
  const { flights } = useFlights();
  const { simSessions, endorsements, addEndorsement } = useLogbookRecords();
  const flight = entryKind === "flight" ? flights.find((item) => item.id === entryId) : undefined;
  const session = entryKind === "sim" ? simSessions.find((item) => item.id === entryId) : undefined;
  // Start from what the flight was logged as: SPIC is signed by the instructor, PICUS by the aircraft PIC.
  const [kind, setKind] = useState<EndorsementKind>(flight?.picCapacity || "SPIC");
  const [signerRole, setSignerRole] = useState<SignerRole>(DEFAULT_ROLE[flight?.picCapacity || "SPIC"]);
  const initialSigner = useRef(flight?.picCapacity === "PICUS" && flight.picName !== "SELF" ? flight.picName : flight?.instructor ?? "").current;
  const [signerName, setSignerName] = useState(initialSigner);
  const [signerLicence, setSignerLicence] = useState("");
  const [operator, setOperator] = useState("");
  const [operationForm, setOperationForm] = useState<OperationForm>("");
  const [signature, setSignature] = useState("");
  const [padKey, setPadKey] = useState(0);
  const [picker, setPicker] = useState<"kind" | "role" | "form" | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [error, setError] = useState("");
  const dirty = signerName !== initialSigner || [signerLicence, operator, signature].some((value) => value.length > 0);
  const guard = useUnsavedChanges(dirty, saving);
  const existing = endorsementsFor(entryId, endorsements);
  const input: AddEndorsementInput = { entryId, entryKind, kind, signerRole, signerName, signerLicence, operator: isCheck(kind) ? operator : "", operationForm: isCheck(kind) ? operationForm : "", signature };

  if (!flight && !session) return <AppScreen title="Countersign">
    <EmptyState icon="alert-circle-outline" title="Entry not found" message="This logbook entry is no longer on this device. Go back and choose another entry." />
    <AppButton compact label="Back to Logbook Table" onPress={() => router.back()} />
  </AppScreen>;

  const chooseKind = (value: string) => { const next = value as EndorsementKind; setKind(next); setSignerRole(DEFAULT_ROLE[next]); };
  const review = () => {
    Keyboard.dismiss();
    const message = validateEndorsementInput(input);
    setError(message ?? "");
    if (!message) setReviewing(true);
  };
  async function save() {
    if (savingRef.current) return;
    savingRef.current = true; setSaving(true); setError("");
    try {
      await addEndorsement(input);
      setReviewing(false);
      guard.allowExit(() => router.back());
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to save this countersignature."); }
    finally { savingRef.current = false; setSaving(false); }
  }
  const summary = flight
    ? { date: flight.date, title: `${flight.aircraftRegistration} · ${flight.departure} → ${flight.destination}`, detail: `${flight.aircraftType} · ${formatDuration(flight.durationMinutes)}${flight.pilotRole ? ` · ${flight.pilotRole}` : ""}` }
    : { date: session!.date, title: simDeviceLabel(session!), detail: `Simulator session · ${formatDuration(session!.durationMinutes)}` };

  return <AppScreen title="Countersign Entry">
    <View style={[surfaces.card, styles.summary]}>
      <Text style={type.caption}>{formatFlightDate(summary.date)}</Text>
      <Text style={type.heading}>{summary.title}</Text>
      <Text style={type.caption}>{summary.detail}</Text>
    </View>
    {existing.length > 0 && <View style={styles.section}>
      <Text style={type.heading}>Already signed</Text>
      {existing.map((item) => <View key={item.id} style={[surfaces.card, styles.signed]}>
        <View style={styles.flex}><Text style={type.label}>{item.kind}</Text><Text style={type.caption}>{item.signerRole} {item.signerName}{item.signerLicence ? ` · ${item.signerLicence}` : ""}</Text><Text style={type.caption}>{formatFlightDate(item.signedAt.slice(0, 10))}</Text></View>
        <SignatureView path={item.signature} height={44} />
      </View>)}
    </View>}
    <View style={styles.form}>
      <Text style={type.heading}>Add a countersignature</Text>
      <SelectField layout="row" label="Endorsement" value={kind} onPress={() => setPicker("kind")} disabled={saving} />
      <SelectField layout="row" label="Signed by" value={ROLE_LABEL[signerRole]} onPress={() => setPicker("role")} disabled={saving} />
      <FormField layout="row" label="Signer's name" value={signerName} onChangeText={setSignerName} placeholder="Full name" autoCapitalize="words" editable={!saving} />
      <FormField layout="row" label="Licence no." value={signerLicence} onChangeText={setSignerLicence} placeholder="Optional" autoCapitalize="characters" autoCorrect={false} editable={!saving} />
      {isCheck(kind) && <>
        <FormField layout="row" label="Operator" value={operator} onChangeText={setOperator} placeholder="For an operator proficiency check" editable={!saving} />
        <SelectField layout="row" label="Form of operation" value={operationForm || "Single-pilot only"} onPress={() => setPicker("form")} disabled={saving} />
      </>}
      <SignaturePad key={padKey} label={`${signerRole} signature`} onChange={setSignature} disabled={saving} />
    </View>
    <InfoBox>{KIND_HELP[kind]}. Hand the device to the signer. The countersignature is added to column 12 of this entry.</InfoBox>
    {error && !reviewing ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    <View style={styles.actions}><AppButton compact label="Save Countersignature" disabled={saving} onPress={review} /><AppButton compact label="Cancel" variant="outline" disabled={saving} onPress={() => router.back()} /></View>
    <SelectionSheet visible={picker !== null}
      title={picker === "kind" ? "Endorsement" : picker === "role" ? "Signed by" : "Form of operation"}
      selected={picker === "kind" ? kind : picker === "role" ? signerRole : operationForm}
      options={picker === "kind" ? ENDORSEMENT_KINDS.map((value) => ({ value, label: value, description: KIND_HELP[value] }))
        : picker === "role" ? SIGNER_ROLES.map((value) => ({ value, label: ROLE_LABEL[value] }))
        : OPERATION_FORMS.map((value) => ({ value, label: value || "Single-pilot only", description: value === "SP/MP" ? "Combination of single-pilot and multi-pilot operation" : value === "MP only" ? "Solely multi-pilot operation" : "No entry needed" }))}
      onSelect={picker === "kind" ? chooseKind : picker === "role" ? (value) => setSignerRole(value as SignerRole) : (value) => setOperationForm(value as OperationForm)}
      onClose={() => setPicker(null)} />
    <DecisionModal visible={reviewing} title="Confirm Countersignature?" icon="create-outline" primaryLabel="Confirm" onPrimary={() => { void save(); }} secondaryLabel="Sign Again" onSecondary={() => { setReviewing(false); setSignature(""); setPadKey((key) => key + 1); }} onDismiss={() => setReviewing(false)} loading={saving} error={error}>
      <Text style={styles.confirmText}>{kind} · {signerRole} {signerName.trim()}</Text>
      <SignatureView path={signature} height={56} />
    </DecisionModal>
    <DecisionModal visible={guard.visible} title="Discard unsaved changes?" description="This countersignature has not been saved." tone="warning" icon="warning-outline" primaryLabel="Keep Editing" onPrimary={guard.keepEditing} secondaryLabel="Discard Changes" onSecondary={guard.discard} onDismiss={guard.keepEditing} />
  </AppScreen>;
}
const styles = StyleSheet.create({
  summary: { gap: 4 }, section: { gap: 10 }, signed: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10 }, flex: { flex: 1 },
  form: { gap: 12 }, actions: { gap: 12, marginTop: 8 }, error: { ...type.body, color: palette.danger }, confirmText: { ...type.label, textAlign: "center", fontSize: 12 },
});
