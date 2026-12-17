import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useState } from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { CertifyPageModal } from "@/components/certify-page-modal";
import { AppButton, AppScreen, EmptyState, InfoBox } from "@/components/ui/app-ui";
import { SignatureView } from "@/components/ui/signature-pad";
import { font, palette, surfaces, type } from "@/constants/ui";
import { useLogbookRecords } from "@/context/logbook-records-context";
import { useLogbookExport } from "@/hooks/use-logbook-export";
import { formatFlightDate } from "@/utils/flight-format";
import { columnGroups, endorsementLabel, endorsementsFor, formatColumnTotal, formatLogDate, LOGBOOK_COLUMNS, type LogbookPage, type LogbookRow, pageCertification, TOTALS_LABEL_SPAN, type Totals } from "@/utils/logbook-table";

const GROUPS = columnGroups();
const LABEL_WIDTH = LOGBOOK_COLUMNS.slice(0, TOTALS_LABEL_SPAN).reduce((sum, column) => sum + column.width, 0);

export default function LogbookTableScreen() {
  const router = useRouter();
  const { endorsements, certifications, pilotDetails, error: loadError } = useLogbookRecords();
  const { pages, pilotName, exporting, exportError: error, exportPdf } = useLogbookExport();
  // Open on the newest page; stay in range when entries change.
  const [chosen, setChosen] = useState<number | null>(null);
  const pageIndex = Math.min(chosen ?? pages.length - 1, pages.length - 1);
  const page = pages[pageIndex];
  const [certifying, setCertifying] = useState<LogbookPage | null>(null);
  const status = page ? pageCertification(page, certifications, endorsements) : { status: "none" as const };
  const openEntry = (row: LogbookRow) => router.push({ pathname: "/countersign", params: { entryId: row.id, kind: row.kind } });

  return <AppScreen title="Logbook Table" subtitle="EASA pilot logbook format, columns 1–12.">
    <View style={styles.actions}>
      <View style={styles.flex}><AppButton label="Add Sim Session" icon="desktop-outline" variant="outline" onPress={() => router.push("/add_sim_session")} disabled={exporting} /></View>
      <View style={styles.flex}><AppButton label="Export PDF" icon="document-text-outline" variant="outline" onPress={() => { void exportPdf(); }} loading={exporting} disabled={!pages.length} /></View>
    </View>
    {loadError ? <Text accessibilityRole="alert" style={styles.error}>{loadError}</Text> : null}
    {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    {!page ? <EmptyState icon="grid-outline" title="No entries yet" message="Flights and simulator sessions appear here in logbook order, twelve to a page." /> : <>
      <View style={styles.pager}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Previous page" disabled={pageIndex === 0} onPress={() => setChosen(pageIndex - 1)} style={[styles.pageButton, pageIndex === 0 && styles.disabled]}><Ionicons name="chevron-back" size={22} color={palette.navy} /></TouchableOpacity>
        <View style={styles.pageLabel}><Text style={type.heading}>Page {page.number} of {pages.length}</Text><Text style={type.caption}>{page.rows.length} {page.rows.length === 1 ? "entry" : "entries"} · tap an entry to countersign</Text></View>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Next page" disabled={pageIndex === pages.length - 1} onPress={() => setChosen(pageIndex + 1)} style={[styles.pageButton, pageIndex === pages.length - 1 && styles.disabled]}><Ionicons name="chevron-forward" size={22} color={palette.navy} /></TouchableOpacity>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={styles.tableScroll}>
        <View style={styles.table}>
          <View style={styles.row}>{GROUPS.map((group) => <View key={group.group} style={[styles.cell, styles.groupCell, { width: group.width }]}><Text style={styles.groupText}>{group.group}</Text></View>)}</View>
          <View style={styles.row}>{LOGBOOK_COLUMNS.map((column) => <View key={column.key} style={[styles.cell, styles.headCell, { width: column.width }]}><Text style={styles.headText}>{column.label}</Text></View>)}</View>
          {page.rows.map((row, index) => {
            const signatures = endorsementsFor(row.id, endorsements, row.kind);
            const signed = signatures.length > 0;
            return <TouchableOpacity key={row.id} accessibilityRole="button" accessibilityLabel={`${row.kind === "sim" ? "Simulator session" : "Flight"} on ${formatFlightDate(row.date)}. ${signed ? "Countersigned." : ""} Open to countersign.`} onPress={() => openEntry(row)} style={[styles.row, index % 2 === 1 && styles.stripe]}>
              {LOGBOOK_COLUMNS.map((column) => <View key={column.key} style={[styles.cell, { width: column.width }]}>
                {column.key === "date" ? <View style={styles.flex}>
                  <Text style={styles.cellText}>{formatLogDate(row.date)}</Text>
                  {row.kind === "sim" && <Text style={[styles.cellText, styles.bold]}>SIM</Text>}
                  {signed && <Ionicons name="ribbon" size={15} color={palette.success} />}
                </View> : column.key === "remarks" && signed ? <View style={styles.remarks}>
                  {!!row.remarks && <Text style={styles.cellText}>{row.remarks}</Text>}
                  {signatures.map((item) => <View key={item.id}>
                    <Text style={styles.cellText}>{endorsementLabel(item)}</Text>
                    <SignatureView path={item.signature} height={38} />
                  </View>)}
                </View> : <Text style={[styles.cellText, styles.flex, !!column.total && styles.num]}>{column.value(row, endorsements)}</Text>}
              </View>)}
            </TouchableOpacity>;
          })}
          <TotalsRow label="Total this page" totals={page.thisPage} />
          <TotalsRow label="Total from previous pages" totals={page.previous} />
          <TotalsRow label="Total time" totals={page.total} />
        </View>
      </ScrollView>
      <View style={[surfaces.card, styles.certification]}>
        <Text style={type.label}>I certify that the entries in this log are true.</Text>
        {status.status === "certified" && status.certification ? <>
          <SignatureView path={status.certification.signature} height={56} />
          <Text style={type.caption}>{status.certification.pilotName} · certified {formatFlightDate(status.certification.certifiedAt.slice(0, 10))}</Text>
        </> : <View style={styles.notice}>
          <Ionicons name={status.status === "changed" ? "alert-circle-outline" : "create-outline"} size={18} color={status.status === "changed" ? palette.danger : palette.muted} />
          <Text style={[type.caption, styles.flex, status.status === "changed" && { color: palette.danger }]}>{status.status === "changed" ? "This page needs a new signature. Review the entries and totals before signing again." : "This page has not been certified yet."}</Text>
        </View>}
        {status.status !== "certified" && <AppButton compact label={status.status === "changed" ? "Certify Again" : "Certify Page"} icon="checkmark-done-outline" onPress={() => setCertifying(page)} />}
      </View>
      <InfoBox>Times are hours:minutes (UTC for departure and arrival). Flights saved before takeoffs and IFR time were recorded show those columns blank.</InfoBox>
      {!pilotDetails.licenceNumber && <InfoBox>Add your licence number and address in Profile so they appear on the exported logbook.</InfoBox>}
    </>}
    {certifying && <CertifyPageModal page={certifying} defaultName={pilotName} savedSignature={pilotDetails.signature} onClose={() => setCertifying(null)} />}
  </AppScreen>;
}

function TotalsRow({ label, totals }: { label: string; totals: Totals }) {
  return <View style={[styles.row, styles.totals]}>
    <View style={[styles.cell, { width: LABEL_WIDTH }]}><Text style={[styles.headText, styles.totalLabel]}>{label}</Text></View>
    {LOGBOOK_COLUMNS.slice(TOTALS_LABEL_SPAN).map((column) => <View key={column.key} style={[styles.cell, { width: column.width }, !column.total && column.key !== "remarks" && styles.blank]}>
      {column.total ? <Text style={[styles.cellText, styles.flex, styles.num, styles.bold]}>{formatColumnTotal(column, totals)}</Text> : null}
    </View>)}
  </View>;
}

const styles = StyleSheet.create({
  flex: { flex: 1 }, actions: { flexDirection: "row", gap: 10 }, error: { ...type.body, color: palette.danger },
  pager: { flexDirection: "row", alignItems: "center", gap: 8 }, pageLabel: { flex: 1, alignItems: "center" }, pageButton: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: palette.border, alignItems: "center", justifyContent: "center" }, disabled: { opacity: 0.35 },
  tableScroll: { paddingBottom: 6 }, table: { borderTopWidth: 1, borderLeftWidth: 1, borderColor: palette.border, backgroundColor: palette.surface },
  row: { flexDirection: "row", minHeight: 40 }, stripe: { backgroundColor: palette.soft },
  cell: { borderRightWidth: 1, borderBottomWidth: 1, borderColor: palette.border, paddingHorizontal: 5, paddingVertical: 5, flexDirection: "row", gap: 3, alignItems: "flex-start" },
  groupCell: { backgroundColor: palette.navy, justifyContent: "center" }, groupText: { fontFamily: font.semibold, fontSize: 11, lineHeight: 15, color: palette.surface, textAlign: "center", flex: 1 },
  headCell: { backgroundColor: "#EAF0F6", justifyContent: "center" }, headText: { fontFamily: font.semibold, fontSize: 10, lineHeight: 14, color: palette.navy, textAlign: "center", flex: 1 },
  remarks: { flex: 1, gap: 6 },
  cellText: { fontFamily: font.regular, fontSize: 11, lineHeight: 15, color: palette.navy }, num: { textAlign: "right", fontVariant: ["tabular-nums"] }, bold: { fontFamily: font.semibold },
  totals: { backgroundColor: palette.soft }, totalLabel: { textAlign: "right" }, blank: { backgroundColor: "#E9EDF1" },
  certification: { gap: 10, alignItems: "flex-start" }, notice: { flexDirection: "row", gap: 8, alignItems: "center", alignSelf: "stretch" },
});
