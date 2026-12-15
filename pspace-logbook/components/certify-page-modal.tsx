import React, { useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { AppButton, FormField } from "@/components/ui/app-ui";
import { SignaturePad, SignatureView } from "@/components/ui/signature-pad";
import { palette, type } from "@/constants/ui";
import { useLogbookRecords } from "@/context/logbook-records-context";
import type { LogbookPage } from "@/utils/logbook-table";
import { formatHM } from "@/utils/logbook-table";
import { validateCertificationInput } from "@/utils/logbook-validation";

/** Pilot's certification of one logbook page: "I certify that the entries in this log are true." */
export function CertifyPageModal({ page, defaultName, savedSignature = "", onClose }: { page: LogbookPage | null; defaultName: string; savedSignature?: string; onClose: () => void }) {
  const { certifyPage } = useLogbookRecords();
  const [pilotName, setPilotName] = useState(defaultName);
  const [signature, setSignature] = useState("");
  const [useSaved, setUseSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [error, setError] = useState("");
  // Start each page with a fresh form, using the signature saved in Profile when there is one.
  useEffect(() => { if (page) { setPilotName(defaultName); setUseSaved(!!savedSignature); setSignature(savedSignature); setError(""); } }, [page, defaultName, savedSignature]);
  if (!page) return null;
  const input = { pageNumber: page.number, entryIds: page.rows.map((row) => row.id), pilotName, signature };
  async function save() {
    const message = validateCertificationInput(input);
    if (message) { setError(message); return; }
    if (savingRef.current) return;
    savingRef.current = true; setSaving(true); setError("");
    try { await certifyPage(input); onClose(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to certify this page."); }
    finally { savingRef.current = false; setSaving(false); }
  }
  return <Modal visible transparent animationType="fade" onRequestClose={() => { if (!saving) onClose(); }}>
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.overlay}>
      <View accessibilityViewIsModal style={styles.modal}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" scrollEnabled={!saving}>
          <Text style={type.heading}>Certify page {page.number}</Text>
          <Text style={type.caption}>{page.rows.length} {page.rows.length === 1 ? "entry" : "entries"} · {formatHM(page.thisPage.total) || "0:00"} flight time · {formatHM(page.thisPage.simTime) || "0:00"} simulator time</Text>
          <View style={styles.statement}><Text style={styles.statementText}>I certify that the entries in this log are true.</Text></View>
          <FormField label="Pilot's name" value={pilotName} onChangeText={setPilotName} autoCapitalize="words" editable={!saving} />
          {useSaved ? <View style={styles.saved}>
            <Text style={type.label}>Pilot&apos;s signature (saved in Profile)</Text>
            <SignatureView path={savedSignature} height={64} />
            <AppButton compact label="Draw a New Signature" variant="outline" onPress={() => { setUseSaved(false); setSignature(""); }} disabled={saving} />
          </View> : <SignaturePad key={page.number} label="Pilot's signature" onChange={setSignature} disabled={saving} />}
          <Text style={type.caption}>If you add or change an entry on this page later, the page must be certified again.</Text>
          {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
          <View style={styles.actions}><AppButton label="Certify Page" icon="checkmark-done-outline" onPress={() => { void save(); }} loading={saving} /><AppButton label="Cancel" variant="outline" onPress={onClose} disabled={saving} /></View>
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  </Modal>;
}
const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: "rgba(3,36,65,0.78)", padding: 20 },
  modal: { width: "100%", maxWidth: 440, maxHeight: "92%", backgroundColor: palette.surface, borderRadius: 18, overflow: "hidden" },
  content: { padding: 20, gap: 14 }, statement: { backgroundColor: palette.soft, borderLeftWidth: 4, borderLeftColor: palette.amber, padding: 14, borderRadius: 5 },
  statementText: { ...type.label, fontSize: 15 }, saved: { gap: 8, alignItems: "flex-start" }, error: { ...type.body, color: palette.danger }, actions: { gap: 10 },
});
