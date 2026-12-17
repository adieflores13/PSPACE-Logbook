import React, { useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { AppModal } from "@/components/ui/app-modal";
import { AppButton, FormField } from "@/components/ui/app-ui";
import { SignaturePad, SignatureView } from "@/components/ui/signature-pad";
import { palette, type } from "@/constants/ui";
import { useLogbookRecords } from "@/context/logbook-records-context";
import type { LogbookPage } from "@/utils/logbook-table";
import { formatHM, pageSnapshot } from "@/utils/logbook-table";
import { validateCertificationInput } from "@/utils/logbook-validation";
import { hasSignature } from "@/utils/signature";

/** Pilot's certification of one logbook page: "I certify that the entries in this log are true." */
export function CertifyPageModal({ page, defaultName, savedSignature = "", onClose }: { page: LogbookPage; defaultName: string; savedSignature?: string; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const { certifyPage, endorsements } = useLogbookRecords();
  const [snapshot] = useState(() => pageSnapshot(page, endorsements));
  const [inking, setInking] = useState(false);
  const [pilotName, setPilotName] = useState(defaultName);
  const [signature, setSignature] = useState("");
  const [useSaved, setUseSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [error, setError] = useState("");
  const canUseSaved = !!defaultName.trim() && pilotName.trim() === defaultName.trim() && hasSignature(savedSignature);
  function changeSignature(path: string, saved = false) {
    setUseSaved(saved);
    setSignature(path);
    setError("");
  }
  async function save() {
    const input = { pageNumber: page.number, entryIds: page.rows.map((row) => row.id), pilotName, signature, snapshot };
    if (snapshot !== pageSnapshot(page, endorsements)) { setError("This page changed. Close and review it before signing."); return; }
    const message = validateCertificationInput(input);
    if (message) { setError(message); return; }
    if (savingRef.current) return;
    savingRef.current = true; setSaving(true); setError("");
    try { await certifyPage(input); onClose(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to certify this page."); }
    finally { savingRef.current = false; setSaving(false); }
  }
  return <AppModal visible transparent animationType="fade" onRequestClose={() => { if (!saving) onClose(); }}>
    <GestureHandlerRootView style={styles.root}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={[styles.overlay, { paddingTop: Math.max(16, insets.top), paddingBottom: Math.max(16, insets.bottom) }]}>
        <View accessibilityViewIsModal style={styles.modal}>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" scrollEnabled={!saving && !inking}>
            <Text style={type.heading}>Certify page {page.number}</Text>
            <Text style={type.caption}>{page.rows.length} {page.rows.length === 1 ? "entry" : "entries"} · {formatHM(page.thisPage.total) || "0:00"} flight time · {formatHM(page.thisPage.simTime) || "0:00"} simulator time</Text>
            <View style={styles.statement}><Text style={styles.statementText}>I certify that the entries in this log are true.</Text></View>
            <FormField label="Pilot's name" value={pilotName} onChangeText={(name) => {
              if (pilotName !== name) changeSignature("");
              setPilotName(name);
            }} autoCapitalize="words" editable={!saving && !inking} />
            {useSaved ? <View style={styles.saved}>
              <Text style={type.label}>Pilot&apos;s signature (saved in Profile)</Text>
              <SignatureView path={signature} height={64} />
              <AppButton compact label="Draw Instead" variant="outline" onPress={() => changeSignature("")} disabled={saving} />
            </View> : <>
              <SignaturePad label="Pilot's signature" value={signature} onChange={changeSignature} onDrawingChange={setInking} disabled={saving} />
              {canUseSaved && <AppButton label="Use Saved Signature" variant="outline" onPress={() => changeSignature(savedSignature, true)} disabled={saving || inking || !!signature} />}
            </>}
            <Text style={type.caption}>Changes to entries, countersignatures or totals will require you to certify this page again.</Text>
            {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
            <View style={styles.actions}><AppButton label="Certify Page" icon="checkmark-done-outline" onPress={() => { void save(); }} loading={saving} disabled={inking} /><AppButton label="Cancel" variant="outline" onPress={onClose} disabled={saving || inking} /></View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </GestureHandlerRootView>
  </AppModal>;
}
const styles = StyleSheet.create({
  root: { flex: 1 },
  overlay: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: "rgba(3,36,65,0.78)", padding: 20 },
  modal: { width: "100%", maxWidth: 440, maxHeight: "92%", backgroundColor: palette.surface, borderRadius: 18, overflow: "hidden" },
  content: { padding: 20, gap: 14 }, statement: { backgroundColor: palette.soft, borderLeftWidth: 4, borderLeftColor: palette.amber, padding: 14, borderRadius: 5 },
  statementText: { ...type.label, fontSize: 15 }, saved: { gap: 8, alignItems: "flex-start" }, error: { ...type.body, color: palette.danger }, actions: { gap: 10 },
});
