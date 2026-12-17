import { Ionicons } from "@expo/vector-icons";
import React, { useRef, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { palette, type } from "@/constants/ui";

type Props = {
  label: "Flight" | "Session" | "Aircraft";
  summary: string;
  onEdit: () => void;
  onDelete: () => Promise<void>;
  blocked?: string;
  disabled?: boolean;
};

// Inline confirmation also works inside the existing native flight details sheet.
export function RecordActions({ label, summary, onEdit, onDelete, blocked, disabled }: Props) {
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef(false);
  async function remove() {
    if (!confirm || blocked || disabled || pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try { await onDelete(); }
    catch { setError("Could not delete this record. Reopen it and try again."); }
    finally { pending.current = false; setBusy(false); }
  }
  const checking = confirm && !blocked;
  return <View style={styles.panel}>
    {checking && <>
      <Text accessibilityRole="header" style={type.heading}>Delete this {label.toLowerCase()}?</Text>
      <Text style={type.label}>{summary}</Text>
      <Text style={type.body}>{label === "Aircraft" ? "This aircraft will no longer be available for flights." : "This removes the entry from your logbook and totals. Review and sign affected pages again."} A copy stays in Record History. This cannot be undone.</Text>
    </>}
    {!!blocked && <Text style={type.caption}>{blocked}</Text>}
    {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
    <View style={styles.row}>
      <TouchableOpacity accessibilityRole="button" style={[styles.action, disabled && styles.disabled]} disabled={disabled || busy}
        onPress={checking ? () => { setConfirm(false); setError(""); } : onEdit}>
        <Ionicons name={checking ? "arrow-back" : "create-outline"} size={18} color={palette.navy} />
        <Text style={styles.label}>{checking ? "Keep " + label : "Edit " + label}</Text>
      </TouchableOpacity>
      <TouchableOpacity accessibilityRole="button" disabled={!!blocked || disabled || busy}
        style={[styles.action, checking && styles.danger, (!!blocked || disabled) && styles.disabled]}
        onPress={checking ? () => { void remove(); } : () => setConfirm(true)}>
        <Ionicons name="trash-outline" size={18} color={checking ? palette.surface : palette.danger} />
        <Text style={[styles.label, { color: checking ? palette.surface : palette.danger }]}>{busy ? "Deleting..." : checking ? "Delete " + label : "Delete"}</Text>
      </TouchableOpacity>
    </View>
  </View>;
}
const styles = StyleSheet.create({
  panel: { gap: 10, borderRadius: 9, backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.border, padding: 10 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  action: { flexBasis: 116, flexGrow: 1, minHeight: 46, flexDirection: "row", gap: 6, alignItems: "center", justifyContent: "center", borderRadius: 6, padding: 6, backgroundColor: palette.soft },
  danger: { backgroundColor: palette.danger },
  disabled: { opacity: 0.45 },
  label: { ...type.label, textAlign: "center", flexShrink: 1 },
  error: { ...type.body, color: palette.danger },
});
