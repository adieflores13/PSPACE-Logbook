import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { Platform } from "react-native";
import { File, Paths } from "expo-file-system";

import type { Aircraft, Flight } from "@/types/records";
import { aircraftName, aircraftValue, getAircraftDetails, getAircraftFlightSummary } from "@/utils/aircraft-details";

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!);
}

export function buildAircraftPdfHtml(aircraft: Aircraft, flights: readonly Flight[]): string {
  const summary = getAircraftFlightSummary(aircraft.id, flights);
  const rows = getAircraftDetails(aircraft).map(({ label, value }) => `<tr><th scope="row">${escapeHtml(label)}</th><td${value === "Not provided" ? " class=\"missing\"" : ""}>${escapeHtml(value)}</td></tr>`).join("\n");
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Aircraft ${escapeHtml(aircraftValue(aircraft.registration))} - Local Record</title>
  <style>
    @page { margin: 40px 44px; }
    * { box-sizing: border-box; }
    body { font-family: "Helvetica Neue", Helvetica, Arial, sans-serif; color: #032451; font-size: 12px; line-height: 1.45; margin: 0;
      font-variant-numeric: tabular-nums; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    p { margin: 0; }
    .running { display: flex; justify-content: space-between; font-size: 10px; color: #4F6079; padding-bottom: 8px; border-bottom: 1px solid #032451; }
    .running strong { color: #032451; }
    h1 { font-size: 40px; line-height: 1.05; letter-spacing: -0.02em; margin: 30px 0 6px; overflow-wrap: anywhere; }
    .model { font-size: 15px; color: #4F6079; overflow-wrap: anywhere; }
    .summary { display: grid; grid-template-columns: 1fr 1fr; margin: 28px 0 10px; border-top: 0.75px solid #C3CCD7; border-bottom: 0.75px solid #C3CCD7; }
    .summary div { padding: 12px 0; }
    .summary div + div { padding-left: 20px; border-left: 0.75px solid #C3CCD7; }
    .summary dt { font-size: 10px; color: #4F6079; margin-bottom: 3px; }
    .summary dd { margin: 0; font-size: 18px; font-weight: 700; }
    .provenance { font-size: 10.5px; color: #4F6079; max-width: 70ch; }
    h2 { font-size: 15px; margin: 34px 0 4px; }
    table { width: 100%; border-collapse: collapse; table-layout: fixed; }
    th, td { text-align: left; vertical-align: top; border-bottom: 0.75px solid #DDE3EA; padding: 8px 0; overflow-wrap: anywhere; word-wrap: break-word; }
    th { width: 40%; font-weight: 400; color: #4F6079; padding-right: 16px; }
    td { font-weight: 600; }
    td.missing { font-weight: 400; color: #8A97A8; }
    tr { break-inside: avoid; page-break-inside: avoid; }
  </style>
</head>
<body>
  <div class="running"><strong>PSPACE Logbook</strong><span>Personal logbook record</span></div>
  <header>
    <h1>${escapeHtml(aircraftValue(aircraft.registration))}</h1>
    <p class="model">${escapeHtml(aircraftName(aircraft))}</p>
  </header>
  <dl class="summary">
    <div><dt>Logged hours</dt><dd>${(summary.durationMinutes / 60).toFixed(2)} h (${summary.durationMinutes} minutes)</dd></div>
    <div><dt>Linked flights</dt><dd>${summary.flightCount}</dd></div>
  </dl>
  <p class="provenance">Generated locally from the aircraft details saved on this device. Hours include only flights linked to this aircraft in the local logbook, not lifetime airframe hours. Missing details are shown as Not provided.</p>
  <h2>Saved Aircraft Details</h2>
  <table><tbody>${rows}</tbody></table>
</body>
</html>`;
}

export async function shareAircraftPdf(aircraft: Aircraft, flights: readonly Flight[]): Promise<void> {
  if (Platform.OS !== "web" && !(await Sharing.isAvailableAsync())) {
    throw new Error("File sharing is unavailable on this device. Try exporting on a device with a share sheet.");
  }
  const { uri } = await Print.printToFileAsync({ html: buildAircraftPdfHtml(aircraft, flights), base64: false });
  // On web Expo opens the browser print dialog instead of creating a shareable local file.
  if (Platform.OS === "web") return;
  if (!uri) throw new Error("The PDF could not be generated. Please try again.");
  const safeRegistration = aircraft.registration.replace(/[^a-zA-Z0-9-]/g, "-").slice(0, 50);
  const namedPdf = new File(Paths.cache, `Aircraft-${safeRegistration}-${Date.now()}.pdf`);
  new File(uri).move(namedPdf);
  await Sharing.shareAsync(namedPdf.uri, { mimeType: "application/pdf", UTI: "com.adobe.pdf", dialogTitle: "Save or share aircraft PDF" });
}
