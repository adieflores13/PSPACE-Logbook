import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { Platform } from "react-native";
import { File, Paths } from "expo-file-system";

import { escapeHtml } from "@/services/aircraft-pdf";
import type { Endorsement, PageCertification } from "@/types/records";
import { columnGroups, endorsementLabel, endorsementsFor, formatColumnTotal, LOGBOOK_COLUMNS, type LogbookPage, type LogbookRow, pageCertification, TOTALS_LABEL_SPAN, type Totals } from "@/utils/logbook-table";
import { hasSignature, SIGNATURE_VIEWBOX } from "@/utils/signature";

function signatureSvg(path: string): string {
  if (!hasSignature(path)) return "";
  return `<svg class="signature" viewBox="${SIGNATURE_VIEWBOX}" xmlns="http://www.w3.org/2000/svg"><path d="${path}" fill="none" stroke="#032451" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}

function remarksCell(row: LogbookRow, endorsements: readonly Endorsement[]) {
  const signed = endorsementsFor(row.id, endorsements, row.kind).map((item) => {
    const label = [endorsementLabel(item), item.signerLicence, item.operator, item.signedAt.slice(0, 10)].filter(Boolean).join(" · ");
    return `<div class="endorsement"><span>${escapeHtml(label)}</span>${signatureSvg(item.signature)}</div>`;
  });
  return `<td>${escapeHtml(row.remarks)}${signed.join("")}</td>`;
}

function totalsRow(label: string, totals: Totals): string {
  const cells = LOGBOOK_COLUMNS.slice(TOTALS_LABEL_SPAN).map((column) => {
    if (column.key === "remarks") return "<td></td>";
    if (!column.total) return "<td class=\"blank\"></td>";
    return `<td class="num">${formatColumnTotal(column, totals)}</td>`;
  }).join("");
  return `<tr class="totals"><th colspan="${TOTALS_LABEL_SPAN}" scope="row">${label}</th>${cells}</tr>`;
}

export type LogbookPdfInput = { pilotName: string; licenceNumber: string; address?: string; pages: readonly LogbookPage[]; endorsements: readonly Endorsement[]; certifications: readonly PageCertification[]; generatedAt?: Date };

export function buildLogbookPdfHtml({ pilotName, licenceNumber, address = "", pages, endorsements, certifications, generatedAt = new Date() }: LogbookPdfInput): string {
  const groups = columnGroups().map((group) => `<th colspan="${group.span}">${escapeHtml(group.group)}</th>`).join("");
  const labels = LOGBOOK_COLUMNS.map((column) => `<th>${escapeHtml(column.label)}</th>`).join("");
  const width = LOGBOOK_COLUMNS.reduce((sum, column) => sum + column.width, 0);
  const cols = LOGBOOK_COLUMNS.map((column) => `<col style="width:${((column.width / width) * 100).toFixed(2)}%" />`).join("");
  const body = pages.map((page) => {
    const rows = page.rows.map((row) => `<tr>${LOGBOOK_COLUMNS.map((column) =>
      column.key === "remarks" ? remarksCell(row, endorsements) :
        `<td class="${column.total ? "num" : ""}">${escapeHtml(column.value(row, endorsements))}</td>`
    ).join("")}</tr>`).join("");
    const { status, certification } = pageCertification(page, certifications, endorsements);
    const certified = status === "certified" && certification
      ? `<p class="cert"><strong>I certify that the entries in this log are true.</strong><br/>${escapeHtml(certification.pilotName)}, ${escapeHtml(certification.certifiedAt.slice(0, 10))}</p>`
      : `<p class="cert"><strong>I certify that the entries in this log are true.</strong></p><p class="unsigned">${status === "changed" ? "Current page contents need recertification. Not certified." : "Not yet certified by the pilot."}</p>`;
    return `<section class="page">
      <p class="page-head">Page ${page.number} of ${pages.length}</p>
      <table><colgroup>${cols}</colgroup><thead><tr class="groups">${groups}</tr><tr>${labels}</tr></thead>
        <tbody>${rows}${totalsRow("Total this page", page.thisPage)}${totalsRow("Total from previous pages", page.previous)}${totalsRow("Total time", page.total)}</tbody></table>
      <div class="cert-box"><div>${certified}</div><div>${status === "certified" && certification ? signatureSvg(certification.signature) : ""}<p class="sig-label">Pilot's signature</p></div></div>
    </section>`;
  }).join("\n");
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Pilot Logbook - ${escapeHtml(pilotName || "Pilot")}</title>
  <style>
    @page { size: A4 landscape; margin: 10mm; }
    * { box-sizing: border-box; }
    body { font-family: Helvetica, Arial, sans-serif; color: #032451; font-size: 7px; margin: 0; }
    .cover { border-top: 5px solid #FFBB57; padding-top: 10px; margin-bottom: 8px; }
    .cover h1 { font-size: 18px; margin: 0 0 6px; } .cover p { font-size: 10px; margin: 2px 0; }
    .page { page-break-after: always; break-after: page; } .page:last-child { page-break-after: auto; break-after: auto; }
    .page-head { font-size: 9px; font-weight: bold; margin: 4px 0; }
    table { width: 100%; border-collapse: collapse; table-layout: fixed; }
    th, td { border: 0.6px solid #8D99A6; padding: 2px 3px; vertical-align: top; overflow-wrap: anywhere; word-wrap: break-word; }
    thead th { background: #EAF0F6; font-weight: bold; text-align: center; } .groups th { background: #032451; color: #FFFFFF; }
    td.num { text-align: right; white-space: nowrap; } td.blank { background: #F5F7FA; }
    tr { break-inside: avoid; page-break-inside: avoid; } tbody tr:nth-child(even) td { background: #FAFBFC; }
    .totals th { text-align: right; background: #F3F5F8; } .totals td { font-weight: bold; background: #F3F5F8; }
    .cert-box { margin-top: 6px; display: inline-flex; align-items: center; gap: 18px; break-inside: avoid; border: 0.6px solid #8D99A6; padding: 4px 8px; }
    .cert { font-size: 9px; margin: 0 0 4px; } .unsigned { font-size: 9px; color: #AF3737; margin: 0; }
    .signature { width: 108px; height: 47px; display: block; } .sig-label { min-width: 108px; font-size: 8px; color: #697481; margin: 2px 0 0; border-top: 0.6px solid #8D99A6; padding-top: 2px; }
    thead th { padding-inline: 1px; }
    .endorsement { display: flex; align-items: center; gap: 3px; break-inside: avoid; }
    .endorsement span { flex: 1; min-width: 0; } .endorsement .signature { width: 48px; height: 21px; }
    .note { font-size: 8px; color: #697481; margin-top: 6px; }
  </style>
</head>
<body>
  <div class="cover">
    <h1>PILOT LOGBOOK</h1>
    <p><strong>Holder's name(s):</strong> ${escapeHtml(pilotName || "Not provided")}</p>
    <p><strong>Holder's licence number:</strong> ${escapeHtml(licenceNumber || "Not provided")}</p>
    <p><strong>Holder's address:</strong> ${escapeHtml(address || "Not provided").replace(/\n/g, "<br />")}</p>
    <p class="note">Format: AMC1 FCL.050 (EASA Part-FCL). Generated ${escapeHtml(generatedAt.toISOString().slice(0, 10))} from records kept on this device. Times in hours:minutes.</p>
  </div>
  ${body || "<p>No flights or simulator sessions recorded.</p>"}
</body>
</html>`;
}

export async function shareLogbookPdf(input: LogbookPdfInput): Promise<void> {
  if (Platform.OS !== "web" && !(await Sharing.isAvailableAsync())) {
    throw new Error("File sharing is unavailable on this device. Try exporting on a device with a share sheet.");
  }
  // 842 x 595 points is A4 landscape.
  const { uri } = await Print.printToFileAsync({ html: buildLogbookPdfHtml(input), width: 842, height: 595, base64: false });
  // On web Expo opens the browser print dialog instead of creating a shareable local file.
  if (Platform.OS === "web") return;
  if (!uri) throw new Error("The PDF could not be generated. Please try again.");
  const namedPdf = new File(Paths.cache, `Pilot-Logbook-${new Date().toISOString().slice(0, 10)}-${Date.now()}.pdf`);
  new File(uri).move(namedPdf);
  await Sharing.shareAsync(namedPdf.uri, { mimeType: "application/pdf", UTI: "com.adobe.pdf", dialogTitle: "Save or share logbook PDF" });
}
