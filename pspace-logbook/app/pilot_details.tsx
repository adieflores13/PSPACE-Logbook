import { useRouter } from "expo-router";
import React, { useRef, useState } from "react";
import { Keyboard, StyleSheet, Text, View } from "react-native";
import { AppButton, AppScreen, FormField, InfoBox } from "@/components/ui/app-ui";
import { DateField } from "@/components/ui/date-field";
import { DecisionModal } from "@/components/ui/decision-modal";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { SignaturePad, SignatureView } from "@/components/ui/signature-pad";
import { palette, surfaces, type } from "@/constants/ui";
import { useLogbookRecords } from "@/context/logbook-records-context";
import { useUnsavedChanges } from "@/hooks/use-unsaved-changes";
import { formatFlightDate, isValidDate, todayISO } from "@/utils/flight-format";
import { hasSignature } from "@/utils/logbook-validation";

/** Licence number, address history and saved signature for the logbook cover pages (AMC1 FCL.050 (a)(1)). */
export default function PilotDetailsScreen() {
  const router = useRouter();
  const { pilotDetails, savePilotDetails } = useLogbookRecords();
  const current = pilotDetails.addresses[pilotDetails.addresses.length - 1];
  const [licenceNumber, setLicenceNumber] = useState(pilotDetails.licenceNumber);
  const [address, setAddress] = useState(current?.address ?? "");
  const [since, setSince] = useState(current?.since ?? "");
  const [change, setChange] = useState<"moved" | "correction">("moved");
  const [signature, setSignature] = useState(pilotDetails.signature);
  const [drawing, setDrawing] = useState(!pilotDetails.signature);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const addressChanged = address.trim() !== (current?.address ?? "");
  const dirty = !saved && (licenceNumber !== pilotDetails.licenceNumber || addressChanged || since !== (current?.since ?? "") || signature !== pilotDetails.signature);
  const guard = useUnsavedChanges(dirty, saving);
  const moving = !!current && addressChanged && change === "moved";

  async function save() {
    Keyboard.dismiss();
    if (since && !isValidDate(since)) { setError("Enter the date you started living at this address."); return; }
    if (drawing && signature && !hasSignature(signature)) { setError("Draw your signature, or clear the box to save without one."); return; }
    if (savingRef.current) return;
    savingRef.current = true; setSaving(true); setError("");
    // A move keeps the old address in the history, as the paper logbook does; a correction replaces it.
    const history = pilotDetails.addresses.slice(0, current && !moving ? -1 : undefined);
    const addresses = address.trim() ? [...history, { address, since: moving && !since ? todayISO() : since }] : history;
    try { await savePilotDetails({ licenceNumber, addresses, signature }); setSaved(true); guard.allowExit(() => router.back()); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to save your details."); }
    finally { savingRef.current = false; setSaving(false); }
  }

  return <AppScreen title="Licence & Address">
    <InfoBox>These details appear on the cover of your exported logbook. They are kept on this device and are not sent to PSPACE.</InfoBox>
    <View style={[surfaces.card, styles.section]}>
      <Text style={type.heading}>Licence</Text>
      <FormField label="Holder's licence number" value={licenceNumber} onChangeText={setLicenceNumber} placeholder="e.g. PHL.FCL.PPL.12345" autoCapitalize="characters" autoCorrect={false} editable={!saving} />
    </View>
    <View style={[surfaces.card, styles.section]}>
      <Text style={type.heading}>Address</Text>
      <FormField label={current ? "Current address" : "Holder's address"} value={address} onChangeText={setAddress} placeholder="Street, city, postcode, country" multiline editable={!saving} />
      {current && addressChanged && <SegmentedControl label="This change is" value={change} onChange={setChange} disabled={saving} options={[{ value: "moved", label: "A new address (I moved)" }, { value: "correction", label: "A correction" }]} />}
      <DateField label="Living here since" value={since} onChange={setSince} maximumDate={new Date()} disabled={saving} />
      {pilotDetails.addresses.length > 1 && <View style={styles.history}>
        <Text style={type.label}>Previous addresses</Text>
        {pilotDetails.addresses.slice(0, -1).reverse().map((item, index) => <Text key={index} style={type.caption}>{item.address}{item.since ? ` (from ${formatFlightDate(item.since)})` : ""}</Text>)}
      </View>}
    </View>
    <View style={[surfaces.card, styles.section]}>
      <Text style={type.heading}>Signature</Text>
      <Text style={type.caption}>Saved to certify logbook pages quickly. You can still sign by hand on each page.</Text>
      {drawing ? <SignaturePad label="Your signature" onChange={setSignature} disabled={saving} />
        : <><SignatureView path={signature} height={64} /><AppButton compact label="Draw a New Signature" variant="outline" onPress={() => { setDrawing(true); setSignature(""); }} disabled={saving} /></>}
    </View>
    {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    <View style={styles.actions}><AppButton compact label="Save Details" onPress={() => { void save(); }} loading={saving} /><AppButton compact label="Cancel" variant="outline" disabled={saving} onPress={() => router.back()} /></View>
    <DecisionModal visible={guard.visible} title="Discard unsaved changes?" description="Your licence and address changes have not been saved." tone="warning" icon="warning-outline" primaryLabel="Keep Editing" onPrimary={guard.keepEditing} secondaryLabel="Discard Changes" onSecondary={guard.discard} onDismiss={guard.keepEditing} />
  </AppScreen>;
}
const styles = StyleSheet.create({
  section: { gap: 12 }, history: { gap: 4, borderTopWidth: 1, borderTopColor: palette.border, paddingTop: 10 },
  actions: { gap: 12, marginTop: 4 }, error: { ...type.body, color: palette.danger },
});
