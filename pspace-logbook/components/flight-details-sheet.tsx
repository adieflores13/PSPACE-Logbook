import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from "react-native";
import { AppModal as Modal } from "@/components/ui/app-modal";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { AppButton } from "@/components/ui/app-ui";
import { RecordActions } from "@/components/record-actions";
import { useFlights } from "@/context/flight-context";
import { SignatureView } from "@/components/ui/signature-pad";
import { palette, type } from "@/constants/ui";
import { useLogbookRecords } from "@/context/logbook-records-context";
import type { Flight } from "@/types/records";
import { formatClockDuration, formatDuration, formatFlightDate, formatHours } from "@/utils/flight-format";
import { endorsementsFor } from "@/utils/logbook-table";

export default function FlightDetailsSheet({ flight, onClose }: { flight: Flight | null; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { height, width, fontScale } = useWindowDimensions();
  const { endorsements } = useLogbookRecords();
  const { deleteFlight } = useFlights();
  if (!flight) return null;
  const signed = endorsementsFor(flight.id, endorsements, "flight");
  const missingSignature = flight.picCapacity && !signed.some((item) =>
    item.kind === flight.picCapacity && item.signerRole === (flight.picCapacity === "SPIC" ? "FI" : "PIC"));
  const time = (minutes: number) => (minutes ? formatClockDuration(minutes) : "");
  const details: [keyof typeof Ionicons.glyphMap, string, string][] = [
    ["time-outline", "Departure (UTC)", flight.blockOff], ["time-outline", "Arrival (UTC)", flight.blockOn],
    ["time-outline", "Total time", formatDuration(flight.durationMinutes)],
    ["git-branch-outline", "Operation", flight.operation === "MP" ? "Multi-pilot" : flight.engine ? `Single-pilot ${flight.engine}` : "Single-pilot"],
    ["person-outline", "Name(s) PIC", flight.picName], ["school-outline", "Instructor", flight.instructor],
    ["ribbon-outline", "Pilot function", flight.pilotRole],
    ["ribbon-outline", "PIC time", time(flight.picMinutes)], ["ribbon-outline", "Co-pilot time", time(flight.copilotMinutes)],
    ["ribbon-outline", "Dual time", time(flight.dualMinutes)], ["ribbon-outline", "Instructor time", time(flight.instructorMinutes)],
    ["moon-outline", "Night time", time(flight.nightMinutes)], ["cloudy-night-outline", "IFR time", time(flight.ifrMinutes)],
    ["arrow-up-outline", "Takeoffs day / night", `${flight.takeoffsDay} / ${flight.takeoffsNight}`],
    ["arrow-down-outline", "Landings day / night", `${flight.landingsDay} / ${flight.landingsNight}`],
    ["cloud-outline", "Weather", flight.weather],
    ["document-text-outline", "Remarks", flight.remarks],
  ];
  const countersign = () => { onClose(); router.push({ pathname: "/countersign", params: { entryId: flight.id, kind: "flight" } }); };
  return <Modal visible transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
    <View style={styles.backdrop}><Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Dismiss flight details" />
      <View accessibilityViewIsModal style={[styles.sheet, { height: Math.min(760, height - insets.top - 20) }]}>
        <View style={styles.header}><View style={styles.date}><Ionicons name="calendar-outline" size={18} color={palette.navy} /><Text style={[type.label, styles.dateText]}>{formatFlightDate(flight.date)}</Text></View><TouchableOpacity style={styles.close} accessibilityRole="button" accessibilityLabel="Close flight details" onPress={onClose}><Ionicons name="close" size={25} color={palette.navy} /></TouchableOpacity></View>
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.summary}><Text style={styles.heading}>Selected Record</Text><View style={styles.aircraftRow}><Ionicons name="airplane-outline" size={22} color={palette.amber} /><View style={styles.flex}><Text style={styles.aircraftType}>{flight.aircraftType}</Text><Text style={styles.registration}>{flight.aircraftRegistration}</Text></View><View style={styles.hoursBadge}><Text style={type.label}>{formatHours(flight.durationMinutes)} hrs</Text></View></View><View style={styles.route}><Ionicons name="location-outline" size={21} color={palette.amber} /><Text style={styles.routeText}>{flight.departure}</Text><Ionicons name="arrow-forward" size={23} color={palette.surface} /><Text style={styles.routeText}>{flight.destination}</Text></View></View>
          <RecordActions label="Flight" summary={`${formatFlightDate(flight.date)} · ${flight.aircraftRegistration} · ${flight.departure} to ${flight.destination}`}
            onEdit={() => { onClose(); router.push({ pathname: "/add_flight_entry", params: { editId: flight.id } }); }}
            onDelete={async () => { await deleteFlight(flight); onClose(); }} />
          <View style={styles.endorsements}>
            <Text style={styles.detailLabel}>Countersignatures</Text>
            {signed.length ? signed.map((item) => <View key={item.id} style={styles.signedRow}><Ionicons name="ribbon" size={18} color={palette.amber} /><Text style={[styles.detailValue, styles.flex]}>{item.kind} · {item.signerRole} {item.signerName}</Text><View style={styles.signature}><SignatureView path={item.signature} height={34} /></View></View>)
              : !missingSignature && <Text style={styles.detailValue}>None</Text>}
            {!!missingSignature && <Text style={[styles.detailValue, styles.warning]}>{flight.picCapacity} time needs a countersignature.</Text>}
          </View>
          <View style={styles.details}>{details.map(([icon, label, value]) => <View style={[styles.detail, width >= 440 && fontScale <= 1.2 && label !== "Remarks" && styles.half]} key={label}><Ionicons name={icon} size={22} color={palette.surface} /><View style={styles.flex}><Text style={styles.detailLabel}>{label}</Text><Text style={styles.detailValue}>{value || "Not provided"}</Text></View></View>)}</View>
        </ScrollView>
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
          <View style={{ flexGrow: 1, flexBasis: 162 * fontScale }}><AppButton label="Countersign" icon="create-outline" variant="outline" onPress={countersign} /></View>
          <View style={{ flexGrow: 1, flexBasis: 90 * fontScale }}><AppButton label="Close" onPress={onClose} /></View>
        </View>
      </View>
    </View>
  </Modal>;
}
const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(3,36,65,0.75)" },
  sheet: { backgroundColor: palette.navy, width: "100%", maxWidth: 620, alignSelf: "center", borderTopLeftRadius: 18, borderTopRightRadius: 18, overflow: "hidden", borderWidth: 1.5, borderColor: palette.border },
  header: { backgroundColor: palette.surface, paddingLeft: 16, paddingRight: 6, flexDirection: "row", justifyContent: "space-between", alignItems: "center" }, date: { flexDirection: "row", flex: 1, minWidth: 0, gap: 10, alignItems: "center" }, dateText: { flexShrink: 1 }, close: { width: 48, height: 48, justifyContent: "center", alignItems: "center" },
  content: { paddingHorizontal: 18, paddingBottom: 12 }, summary: { paddingVertical: 18, gap: 16, borderBottomWidth: 1, borderBottomColor: "#62758B" }, heading: { ...type.heading, color: palette.surface },
  aircraftRow: { flexDirection: "row", alignItems: "center", gap: 10 }, aircraftType: { ...type.label, color: palette.amber, fontSize: 15 }, registration: { ...type.body, color: palette.surface, fontSize: 14 },
  hoursBadge: { backgroundColor: palette.surface, borderRadius: 5, paddingHorizontal: 12, paddingVertical: 6 },
  route: { flexDirection: "row", gap: 8, alignItems: "center", flexWrap: "wrap" }, routeText: { ...type.label, color: palette.amber, fontSize: 15, maxWidth: "100%", flexShrink: 1 },
  details: { flexDirection: "row", flexWrap: "wrap", gap: 4 }, detail: { width: "100%", flexDirection: "row", alignItems: "flex-start", gap: 12, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: "#294362" }, half: { width: "49%" },
  detailLabel: { ...type.caption, color: "#C9D4DF" }, detailValue: { ...type.body, fontSize: 14, color: palette.surface }, flex: { flex: 1, minWidth: 0 },
  footer: { backgroundColor: palette.surface, padding: 18, flexDirection: "row", flexWrap: "wrap", gap: 12 },
  endorsements: { paddingVertical: 14, gap: 8, borderBottomWidth: 1, borderBottomColor: "#294362" }, signedRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  signature: { backgroundColor: palette.surface, borderRadius: 4, paddingHorizontal: 4 }, warning: { color: palette.amber },
});
