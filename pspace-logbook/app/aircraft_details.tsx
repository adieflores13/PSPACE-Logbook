import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useRef, useState } from "react";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { ActionRow, AppButton, AppScreen, EmptyState, InfoBox } from "@/components/ui/app-ui";
import { RecordActions } from "@/components/record-actions";
import { palette, surfaces, type } from "@/constants/ui";
import { useAircraft } from "@/context/aircraft-context";
import { useFlights } from "@/context/flight-context";
import { shareAircraftPdf } from "@/services/aircraft-pdf";
import { aircraftName, findAircraft, getAircraftDetails, getAircraftFlightSummary } from "@/utils/aircraft-details";
import { formatHours } from "@/utils/flight-format";
import { isCompactWidth } from "@/utils/responsive-layout";

export default function AircraftDetailsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string | string[]; registration?: string | string[] }>();
  const { aircraft, deleteAircraft } = useAircraft();
  const { flights } = useFlights();
  const { width, fontScale } = useWindowDimensions();
  const stackedDetails = isCompactWidth(width, fontScale);
  const [exportAction, setExportAction] = useState<"pdf" | "share" | null>(null);
  const [error, setError] = useState("");
  const exporting = useRef(false);
  const item = findAircraft(aircraft, params);
  const back = () => router.dismissTo("/aircrafts");
  async function exportPdf(action: "pdf" | "share") {
    if (!item || exporting.current) return;
    exporting.current = true; setExportAction(action); setError("");
    try { await shareAircraftPdf(item, flights); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to export this record."); }
    finally { exporting.current = false; setExportAction(null); }
  }
  if (!item) return <AppScreen title="Registration Details" onBack={back}><EmptyState title="Aircraft unavailable" message="Choose an aircraft saved on this device." icon="airplane-outline" /><AppButton label="Back to Aircrafts" onPress={back} /></AppScreen>;
  const summary = getAircraftFlightSummary(item.id, flights);
  return <AppScreen title="Registration Details" onBack={back}>
    <View style={styles.status}><Ionicons name="checkmark-circle-outline" size={43} color={palette.success} /><View style={styles.flex}><Text style={type.label}>Saved on this device</Text><Text style={type.caption}>Here are the details of your aircraft.</Text></View></View>
    <View style={[surfaces.card, styles.record]}>
      <View style={styles.summary}><View style={styles.plane}><Ionicons name="airplane-outline" size={36} color={palette.navy} style={{ transform: [{ rotate: "-90deg" }] }} /></View><View style={styles.flex}><Text style={styles.eyebrow}>AIRCRAFT REGISTRATION</Text><Text style={styles.registration}>{item.registration}</Text><Text style={styles.model}>{aircraftName(item)}</Text></View></View>
      <View style={styles.badgeRow}><View style={styles.badge}><Ionicons name="checkmark-circle-outline" color={palette.amber} size={14} /><Text style={styles.badgeText}>LOCAL RECORD</Text></View><Text style={type.caption}>{formatHours(summary.durationMinutes)} logged hrs · {summary.flightCount} {summary.flightCount === 1 ? "flight" : "flights"}</Text></View>
      {getAircraftDetails(item).map(({ label, value }) => <View key={label} style={[styles.detailRow, stackedDetails && styles.stacked]}><Text style={[styles.detailLabel, stackedDetails && styles.full]}>{label}</Text><Text style={[styles.detailValue, stackedDetails && styles.stackedValue]} selectable>{value}</Text></View>)}
    </View>
    <RecordActions label="Aircraft" summary={item.registration + " · " + aircraftName(item)} disabled={!!exportAction}
      blocked={summary.flightCount ? "You cannot delete this aircraft while saved flights use it." : undefined}
      onEdit={() => router.push({ pathname: "/aircraft_registration", params: { editId: item.id } })}
      onDelete={async () => { await deleteAircraft(item); back(); }} />
    <InfoBox>Information is based on the details you entered. Export a PDF to save or share a copy of this local record.</InfoBox>
    {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
    {/* The header's back arrow returns to Aircrafts, so the actions are only the two exports, side by side. */}
    <ActionRow><AppButton label="Share Results" variant="outline" onPress={() => { void exportPdf("share"); }} loading={exportAction === "share"} disabled={!!exportAction} /><AppButton label="Export as PDF" onPress={() => { void exportPdf("pdf"); }} loading={exportAction === "pdf"} disabled={!!exportAction} /></ActionRow>
  </AppScreen>;
}
const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 }, status: { flexDirection: "row", alignItems: "center", gap: 18, backgroundColor: palette.surface, borderRadius: 14, padding: 14, marginBottom: 8 },
  record: { paddingVertical: 10 }, summary: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10 }, plane: { width: 52, height: 52, borderRadius: 26, backgroundColor: palette.tint, alignItems: "center", justifyContent: "center" },
  eyebrow: { ...type.label, fontSize: 10, lineHeight: 16 }, registration: { ...type.title, fontSize: 25 }, model: { ...type.caption, color: palette.navy }, badgeRow: { gap: 8, paddingVertical: 12, alignItems: "flex-start" }, badge: { backgroundColor: palette.navy, borderRadius: 5, flexDirection: "row", alignItems: "center", gap: 7, paddingVertical: 5, paddingHorizontal: 10 }, badgeText: { ...type.label, color: palette.surface, fontSize: 10 },
  detailRow: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.divider, minHeight: 40, paddingVertical: 10, flexDirection: "row", gap: 12 }, detailLabel: { ...type.label, width: "53%", fontSize: 12, lineHeight: 18 }, detailValue: { ...type.body, flex: 1, fontSize: 13, lineHeight: 19 }, stacked: { flexDirection: "column", gap: 4 }, full: { width: "100%" },
  stackedValue: { flex: 0 }, error: { ...type.body, color: palette.danger },
});
