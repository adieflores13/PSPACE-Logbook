import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from "react-native";
import { palette, type } from "@/constants/ui";
import type { Flight } from "@/types/records";
import { formatFlightDate, formatHours } from "@/utils/flight-format";
import { isCompactWidth } from "@/utils/responsive-layout";

export default function FlightCard({ flight, onPress }: { flight: Flight; onPress: () => void }) {
  const { width, fontScale } = useWindowDimensions();
  const compact = isCompactWidth(width, fontScale);
  const landingLabel = `${flight.landings} ${Number(flight.landings) === 1 ? "landing" : "landings"}`;
  return <TouchableOpacity accessibilityRole="button" accessibilityLabel={`View flight ${flight.departure} to ${flight.destination} on ${formatFlightDate(flight.date)}`} activeOpacity={0.8} onPress={onPress} style={styles.card}>
    <View style={styles.top}><View style={styles.date}><Ionicons name="calendar-outline" size={16} color={palette.navy} /><Text style={styles.dateText}>{formatFlightDate(flight.date)}</Text></View><View style={styles.duration}><Text style={type.label}>{formatHours(flight.durationMinutes)} hrs</Text></View></View>
    <View style={styles.body}>
      <View style={styles.aircraftRow}><Text style={[type.label, styles.flex]}>{flight.aircraftType}</Text><Text style={styles.registration}>{flight.aircraftRegistration}</Text></View>
      <View style={styles.route}><Ionicons name="airplane-outline" size={17} color={palette.navy} /><Text style={[styles.routeText, styles.flex]}>{flight.departure.split(" - ")[0]} → {flight.destination.split(" - ")[0]}</Text>{!compact && <Text style={type.caption}>{landingLabel}</Text>}<Ionicons name="chevron-forward" size={20} color={palette.navy} /></View>
      {compact && <Text style={type.caption}>{landingLabel}</Text>}
    </View>
    <View style={[styles.bottom, compact && styles.stackedBottom]}><Text style={[type.caption, !compact && styles.flex]}>{flight.instructor ? "Instructor: " + flight.instructor : flight.period + " flight"}</Text><View style={[styles.badge, compact && styles.stackedBadge]}><Text style={styles.badgeText}>View Record</Text></View></View>
  </TouchableOpacity>;
}
const styles = StyleSheet.create({
  card: { borderRadius: 14, backgroundColor: palette.surface, overflow: "hidden" },
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: palette.divider, paddingVertical: 10, paddingHorizontal: 14 },
  date: { flexDirection: "row", gap: 7, alignItems: "center", flex: 1, minWidth: 0 }, dateText: { ...type.label, fontSize: 12, flexShrink: 1 },
  duration: { borderRadius: 10, backgroundColor: palette.tint, paddingVertical: 3, paddingHorizontal: 10 },
  body: { paddingHorizontal: 14, paddingVertical: 12, gap: 12 }, aircraftRow: { flexDirection: "row", alignItems: "flex-start", gap: 10 }, route: { flexDirection: "row", alignItems: "center", gap: 7 },
  routeText: { ...type.label, fontSize: 14 }, flex: { flex: 1, minWidth: 0 }, registration: { ...type.label, flexShrink: 1, maxWidth: "45%", textAlign: "right" },
  bottom: { minHeight: 36, marginHorizontal: 14, paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.divider, flexDirection: "row", alignItems: "center", gap: 10 },
  stackedBottom: { flexDirection: "column", alignItems: "stretch", paddingVertical: 10, gap: 8 }, stackedBadge: { alignSelf: "flex-end" },
  badge: { backgroundColor: palette.amber, borderRadius: 10, paddingVertical: 5, paddingHorizontal: 8 }, badgeText: { ...type.label, fontSize: 10, lineHeight: 14 },
});
