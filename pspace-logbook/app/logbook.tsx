import { Ionicons } from "@expo/vector-icons";
import React, { useMemo, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from "react-native";
import { useRouter } from "expo-router";
import FlightCard from "@/components/flight-card";
import FlightDetailsSheet from "@/components/flight-details-sheet";
import { ActionRow, AppButton, AppScreen, EmptyState, SelectField } from "@/components/ui/app-ui";
import { SelectionSheet } from "@/components/ui/selection-sheet";
import { font, palette, surfaces, type } from "@/constants/ui";
import { useAircraft } from "@/context/aircraft-context";
import { Flight, getFlightTotals, useFlights } from "@/context/flight-context";
import { isCompactWidth } from "@/utils/responsive-layout";
import { useLogbookRecords } from "@/context/logbook-records-context";
import { useLogbookExport } from "@/hooks/use-logbook-export";
import type { SimSession } from "@/types/records";
import { formatClockDuration, formatFlightDate } from "@/utils/flight-format";
import { endorsementsFor, simDeviceLabel } from "@/utils/logbook-table";

type Entry = { kind: "flight"; date: string; createdAt: string; flight: Flight } | { kind: "sim"; date: string; createdAt: string; session: SimSession };

export default function LogbookScreen() {
  const router = useRouter();
  const { width, fontScale } = useWindowDimensions();
  const compact = isCompactWidth(width, fontScale);
  const { flights } = useFlights();
  const { aircraft } = useAircraft();
  const { simSessions, endorsements } = useLogbookRecords();
  const { pages, exporting, exportError, exportPdf } = useLogbookExport();
  const [month, setMonth] = useState("all");
  const [aircraftId, setAircraftId] = useState("all");
  const [filter, setFilter] = useState<"month" | "aircraft" | null>(null);
  const [selectedFlight, setSelectedFlight] = useState<Flight | null>(null);
  // Lifetime totals: the accumulated total never depends on the list filter.
  const totals = getFlightTotals(flights);
  const simMinutes = simSessions.reduce((sum, session) => sum + session.durationMinutes, 0);
  const headline = [{ label: "Total flight time", value: formatClockDuration(totals.minutes) }, { label: "Simulator time", value: formatClockDuration(simMinutes) }, { label: "Landings", value: String(totals.landings) }, { label: "Takeoffs", value: String(totals.takeoffs) }];
  const categories = [
    ["PIC", totals.picMinutes], ["Dual", totals.dualMinutes], ["Co-pilot", totals.copilotMinutes], ["Instructor", totals.instructorMinutes],
    ["Night", totals.nightMinutes], ["IFR", totals.ifrMinutes], ["Single-engine", totals.seMinutes], ["Multi-engine", totals.meMinutes], ["Multi-pilot", totals.multiPilotMinutes],
  ] as const;

  const dates = [...flights.map((flight) => flight.date), ...simSessions.map((session) => session.date)];
  const monthOptions = [{ value: "all", label: "All dates" }, ...Array.from(new Set(dates.map((date) => date.slice(0, 7)))).sort().reverse().map((value) => ({ value, label: new Date(value + "-15T12:00:00").toLocaleDateString("en-GB", { month: "long", year: "numeric" }) }))];
  const aircraftOptions = [{ value: "all", label: "All entries" }, { value: "sim", label: "Simulator sessions" }, ...aircraft.map((item) => ({ value: item.id, label: item.registration, description: item.makeModelVariant.replaceAll(" / ", " ") }))];
  const entries = useMemo<Entry[]>(() => [
    ...flights.map((flight) => ({ kind: "flight" as const, date: flight.date, createdAt: flight.createdAt, flight })),
    ...simSessions.map((session) => ({ kind: "sim" as const, date: session.date, createdAt: session.createdAt, session })),
  ].filter((entry) => (month === "all" || entry.date.startsWith(month)) && (aircraftId === "all" || (aircraftId === "sim" ? entry.kind === "sim" : entry.kind === "flight" && entry.flight.aircraftId === aircraftId)))
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)), [flights, simSessions, month, aircraftId]);

  return <AppScreen title="Logbook" subtitle="Your flight journal, totals and flying history." tab="logbook">
    <View style={surfaces.navyBlock}>
      <View accessible accessibilityLabel={`${headline[0].value} ${headline[0].label}`}>
        <Text style={styles.totalValue}>{headline[0].value}</Text>
        <Text style={styles.onNavy}>{headline[0].label.toLowerCase()}</Text>
      </View>
      <View style={styles.stats}>{headline.slice(1).map((metric, index) => <View key={metric.label} style={[styles.statCell, index > 0 && styles.statDivider]} accessible accessibilityLabel={`${metric.label}: ${metric.value}`}><Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>{metric.value}</Text><Text style={styles.statLabel}>{metric.label}</Text></View>)}</View>
    </View>
    <View style={[surfaces.card, styles.categories]}>
      <Text style={styles.cardTitle}>Lifetime totals by category</Text>
      <View style={styles.categoryGrid}>{categories.map(([label, minutes]) => <View key={label} style={styles.category}><Text style={type.caption}>{label}</Text><Text style={styles.categoryValue}>{formatClockDuration(minutes)}</Text></View>)}</View>
    </View>
    <ActionRow>
      <AppButton label="Logbook Table" variant="outline" onPress={() => router.push("/logbook_table")} />
      <AppButton label="Export PDF" variant="outline" onPress={() => { void exportPdf(); }} loading={exporting} disabled={!pages.length} />
    </ActionRow>
    {exportError ? <Text accessibilityRole="alert" style={styles.error}>{exportError}</Text> : null}
    <View style={[styles.filters, compact && styles.stackedFilters]}><View style={!compact && styles.flex}><SelectField label="Date" value={monthOptions.find((item) => item.value === month)?.label ?? "All dates"} onPress={() => setFilter("month")} /></View><View style={!compact && styles.flex}><SelectField label="Show" value={aircraftOptions.find((item) => item.value === aircraftId)?.label ?? "All entries"} onPress={() => setFilter("aircraft")} /></View></View>
    <View style={styles.sectionHeader}><Text style={type.heading}>Flight journal</Text><Text style={type.caption}>{entries.length} {entries.length === 1 ? "entry" : "entries"}</Text></View>
    {entries.length === 0 ? <><EmptyState title={dates.length ? "No entries in this view" : "Your logbook is ready"} message={dates.length ? "Choose another date or filter to see your entries." : "Save your first flight in Flights. It will appear here with your totals automatically."} />{dates.length === 0 && <AppButton compact label="Add a Flight" onPress={() => router.push("/add_flight_entry")} />}</>
      : entries.map((entry) => entry.kind === "flight"
        ? <FlightCard flight={entry.flight} key={entry.flight.id} onPress={() => setSelectedFlight(entry.flight)} />
        : <SimCard key={entry.session.id} session={entry.session} signed={endorsementsFor(entry.session.id, endorsements, "sim").length > 0} onPress={() => router.push({ pathname: "/countersign", params: { entryId: entry.session.id, kind: "sim" } })} />)}
    <SelectionSheet visible={filter !== null} title={filter === "month" ? "Filter by month" : "Show entries"} options={filter === "month" ? monthOptions : aircraftOptions} selected={filter === "month" ? month : aircraftId} onSelect={filter === "month" ? setMonth : setAircraftId} onClose={() => setFilter(null)} />
    <FlightDetailsSheet flight={selectedFlight} onClose={() => setSelectedFlight(null)} />
  </AppScreen>;
}

function SimCard({ session, signed, onPress }: { session: SimSession; signed: boolean; onPress: () => void }) {
  return <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Simulator session ${simDeviceLabel(session)} on ${formatFlightDate(session.date)}. Open to countersign.`} activeOpacity={0.8} onPress={onPress} style={styles.simCard}>
    <View style={styles.simTop}><Ionicons name="desktop-outline" size={18} color={palette.navy} /><Text style={[type.label, styles.flex]}>{formatFlightDate(session.date)}</Text><Text style={type.label}>{formatClockDuration(session.durationMinutes)}</Text></View>
    <Text style={type.body}>{simDeviceLabel(session)}</Text>
    <View style={styles.simTop}><Text style={[type.caption, styles.flex]}>{session.exercise || "Simulator session"}</Text>{signed && <Ionicons name="ribbon" size={16} color={palette.success} />}<Ionicons name="chevron-forward" size={18} color={palette.navy} /></View>
  </TouchableOpacity>;
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 }, error: { ...type.body, color: palette.danger },
  totalValue: { fontFamily: font.bold, fontSize: 40, lineHeight: 46, letterSpacing: -1, color: palette.surface, fontVariant: ["tabular-nums"] },
  onNavy: { ...type.caption, fontSize: 13, color: palette.onNavyMuted },
  stats: { flexDirection: "row", borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.16)", paddingTop: 14 },
  statCell: { flex: 1, minWidth: 0, gap: 2, paddingHorizontal: 10 }, statDivider: { borderLeftWidth: 1, borderLeftColor: "rgba(255,255,255,0.16)" },
  statValue: { fontFamily: font.semibold, fontSize: 18, lineHeight: 24, color: palette.surface, fontVariant: ["tabular-nums"] },
  statLabel: { ...type.caption, fontSize: 11, color: palette.onNavyMuted },
  cardTitle: { fontFamily: font.semibold, fontSize: 11, lineHeight: 16, letterSpacing: 1, textTransform: "uppercase", color: palette.muted },
  categories: { gap: 12 }, categoryGrid: { flexDirection: "row", flexWrap: "wrap", rowGap: 10 }, category: { width: "33.33%", minWidth: 96, flexGrow: 1 }, categoryValue: { ...type.label, fontSize: 15 },
  filters: { flexDirection: "row", gap: 12 }, stackedFilters: { flexDirection: "column" }, sectionHeader: { flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: "space-between", alignItems: "center" },
  simCard: { borderRadius: 14, backgroundColor: palette.surface, padding: 14, gap: 6 }, simTop: { flexDirection: "row", alignItems: "center", gap: 8 },
});
