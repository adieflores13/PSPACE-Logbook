import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { AppScreen, EmptyState } from "@/components/ui/app-ui";
import { SignatureView } from "@/components/ui/signature-pad";
import { palette, surfaces, type } from "@/constants/ui";
import { useAuth } from "@/context/auth-context";
import { loadCollection, loadHistory } from "@/services/local-records";
import type { Endorsement, RecordChange } from "@/types/records";
import { formatClockDuration, formatFlightDate } from "@/utils/flight-format";
import { endorsementLabel, simDeviceLabel } from "@/utils/logbook-table";

function summary(change: RecordChange) {
  if (change.kind === "aircraft") return change.before.registration + " · " + change.before.makeModelVariant;
  const { date, durationMinutes } = change.before;
  const name = change.kind === "sim" ? simDeviceLabel(change.before) :
    [change.before.aircraftRegistration, change.before.departure, change.before.destination].filter(Boolean).join(" · ");
  return [formatFlightDate(date), name, formatClockDuration(durationMinutes)].join(" · ");
}

const labels: Record<string, string> = {
  blockOff: "Departure UTC", blockOn: "Arrival UTC", picName: "PIC name", picCapacity: "PIC capacity",
  ifrMinutes: "IFR time", picMinutes: "PIC time", durationMinutes: "Total time", pilotOperation: "Crew requirement",
};
function display(key: string, value: unknown) {
  if (value == null || value === "") return "Not recorded";
  return key.endsWith("Minutes") && typeof value === "number" ? formatClockDuration(value) : String(value);
}

function Changes({ change, signatures }: { change: RecordChange; signatures: Endorsement[] }) {
  const before: Record<string, unknown> = change.before;
  const after: Record<string, unknown> | null = change.after;
  const fields = Array.from(new Set([...Object.keys(before), ...Object.keys(after ?? {})])).filter((key) =>
    !["id", "revision", "createdAt", "makeModelVariant", "duration", "aircraftId", "legacyDefaults"].includes(key) &&
    (after ? before[key] !== after[key] : before[key] !== ""));
  const signed = signatures.filter((item) => item.entryId === change.before.id && item.entryKind === change.kind &&
    (item.entryRevision ?? 0) === (change.before.revision ?? 0));
  return <View style={styles.details}>
    <Text style={type.label}>{after ? "Previous and updated values" : "Deleted record"}</Text>
    {fields.map((key) => {
      const name = labels[key] ?? key.replace(/Minutes$/, "Time").replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase());
      return <View key={key}>
        <Text style={type.caption}>{name}</Text>
        <Text style={type.body}>{display(key, before[key])}{after ? " → " + display(key, after[key]) : ""}</Text>
      </View>;
    })}
    {signed.length > 0 && <Text style={type.label}>Signatures on the previous entry only</Text>}
    {signed.map((item) => <View key={item.id}>
      <Text style={type.caption}>{endorsementLabel(item)} · {new Date(item.signedAt).toLocaleString()}</Text>
      <SignatureView path={item.signature} height={44} />
    </View>)}
  </View>;
}

export default function RecordHistoryScreen() {
  const owner = useAuth().session?.accountKey;
  const [records, setRecords] = useState<{ changes: RecordChange[]; signatures: Endorsement[] } | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!owner) return;
    let active = true;
    Promise.all([loadHistory(owner), loadCollection<Endorsement>("endorsements", owner)])
      .then(([changes, signatures]) => { if (active) setRecords({ changes, signatures }); })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [owner]);

  return <AppScreen title="Record History" subtitle="Edits and deletions saved on this device.">
    {error ? <Text accessibilityRole="alert" style={type.body}>Unable to load history. Reopen this screen to try again.</Text>
      : !records ? <ActivityIndicator color={palette.navy} />
      : !records.changes.length ? <EmptyState title="No changes yet" icon="time-outline" message="Changes to flights, simulator sessions and aircraft will appear here." />
      : records.changes.map((change, index) => {
        const label = change.kind === "aircraft" ? "Aircraft" : change.kind === "flight" ? "Flight" : "Simulator session";
        return <View key={change.kind + change.before.id + ":" + (change.before.revision ?? 0)} style={surfaces.card}>
          <TouchableOpacity accessibilityRole="button" accessibilityState={{ expanded: open === index }} style={styles.row} onPress={() => setOpen(open === index ? null : index)}>
            <View style={styles.title}>
              <Text style={[type.label, !change.after && styles.deleted]}>{label} {change.after ? "edited" : "deleted"}</Text>
              <Text style={type.body}>{summary(change)}</Text>
              <Text style={type.caption}>{new Date(change.changedAt).toLocaleString()}</Text>
            </View>
            <Ionicons name={open === index ? "chevron-up" : "chevron-down"} size={20} color={palette.navy} />
          </TouchableOpacity>
          {open === index && <Changes change={change} signatures={records.signatures} />}
        </View>;
      })}
  </AppScreen>;
}
const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  title: { flex: 1, gap: 4 },
  deleted: { color: palette.danger },
  details: { marginTop: 14, paddingTop: 14, gap: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.divider },
});
