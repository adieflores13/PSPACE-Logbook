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

function totalsRow(label: string, totals: Totals, variant: "first" | "middle" | "grand"): string {
  const cells = LOGBOOK_COLUMNS.slice(TOTALS_LABEL_SPAN).map((column) => {
    if (column.key === "remarks") return "<td></td>";
    if (!column.total) return "<td class=\"blank\"></td>";
    const value = formatColumnTotal(column, totals);
    // Zero totals stay printed, as on the paper logbook, but recede so real hours stand out.
    return `<td class="num${/^0(:00)?$/.test(value) ? " zero" : ""}">${value}</td>`;
  }).join("");
  return `<tr class="totals ${variant}"><th colspan="${TOTALS_LABEL_SPAN}" scope="row">${label}</th>${cells}</tr>`;
}

export type LogbookPdfInput = { pilotName: string; licenceNumber: string; address?: string; pages: readonly LogbookPage[]; endorsements: readonly Endorsement[]; certifications: readonly PageCertification[]; generatedAt?: Date };

export function buildLogbookPdfHtml({ pilotName, licenceNumber, address = "", pages, endorsements, certifications, generatedAt = new Date() }: LogbookPdfInput): string {
  const groups = columnGroups().map((group) => `<th colspan="${group.span}">${escapeHtml(group.group)}</th>`).join("");
  const labels = LOGBOOK_COLUMNS.map((column) => `<th>${escapeHtml(column.label)}</th>`).join("");
  const holder = escapeHtml(pilotName || "Not provided");
  const width = LOGBOOK_COLUMNS.reduce((sum, column) => sum + column.width, 0);
  const cols = LOGBOOK_COLUMNS.map((column) => `<col style="width:${((column.width / width) * 100).toFixed(2)}%" />`).join("");
  const body = pages.map((page) => {
    const rows = page.rows.map((row) => `<tr>${LOGBOOK_COLUMNS.map((column) =>
      column.key === "remarks" ? remarksCell(row, endorsements) :
        `<td class="${column.total ? "num" : ""}">${escapeHtml(column.value(row, endorsements))}</td>`
    ).join("")}</tr>`).join("");
    const { status, certification } = pageCertification(page, certifications, endorsements);
    const signed = status === "certified" && certification;
    const certStatus = signed
      ? `<p class="status">Certified by ${escapeHtml(certification.pilotName)}, ${escapeHtml(certification.certifiedAt.slice(0, 10))}</p>`
      : `<p class="status warn">${status === "changed" ? "Current page contents need recertification. Not certified." : "Not yet certified by the pilot."}</p>`;
    return `<section class="page">
      <div class="page-bar"><strong>Page ${page.number} of ${pages.length}</strong><span>${holder}</span></div>
      <table><colgroup>${cols}</colgroup><thead><tr class="groups">${groups}</tr><tr class="labels">${labels}</tr></thead>
        <tbody>${rows}${totalsRow("Total this page", page.thisPage, "first")}${totalsRow("Total from previous pages", page.previous, "middle")}${totalsRow("Total time", page.total, "grand")}</tbody></table>
      <div class="cert">
        <div><p class="statement">I certify that the entries in this log are true.</p>${certStatus}</div>
        <div class="sig"><div class="sig-ink">${signed ? signatureSvg(certification.signature) : ""}</div><p class="sig-label">Pilot's signature</p></div>
      </div>
    </section>`;
  }).join("\n");
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Pilot Logbook - ${escapeHtml(pilotName || "Pilot")}</title>
  <style>
    @page { size: A4 landscape; margin: 9mm 10mm; }
    * { box-sizing: border-box; }
    body { font-family: "Helvetica Neue", Helvetica, Arial, sans-serif; color: #032451; font-size: 7.5px; line-height: 1.3; margin: 0;
      font-variant-numeric: tabular-nums; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    p { margin: 0; }

    .doc-head { display: flex; justify-content: space-between; align-items: flex-end; gap: 24px; padding-bottom: 7px; border-bottom: 1px solid #032451; }
    .doc-head h1 { font-size: 20px; line-height: 1.1; letter-spacing: -0.01em; margin: 0; }
    .doc-head .standard { font-size: 8.5px; color: #4F6079; margin-top: 3px; }
    .issuer { text-align: right; font-size: 7.5px; color: #4F6079; }
    .issuer strong { display: block; font-size: 10px; color: #032451; margin-bottom: 2px; }
    .holder { display: grid; grid-template-columns: 1.1fr 1fr 1.6fr; gap: 20px; margin: 9px 0 16px; }
    .holder dt { font-size: 7px; color: #4F6079; margin-bottom: 2px; }
    .holder dd { margin: 0; font-size: 10px; font-weight: 600; line-height: 1.3; }

    .page { page-break-after: always; break-after: page; } .page:last-child { page-break-after: auto; break-after: auto; }
    .page-bar { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 4px; font-size: 8px; color: #4F6079; }
    .page-bar strong { font-size: 9px; color: #032451; }

    table { width: 100%; border-collapse: collapse; table-layout: fixed; }
    th, td { border: 0.5px solid #C3CCD7; padding: 2.5px 3px; vertical-align: top; overflow-wrap: anywhere; word-wrap: break-word; }
    thead th { text-align: center; padding-inline: 1px; }
    .groups th { background: #032451; color: #FFFFFF; border-color: #032451; font-weight: 600; font-size: 7px; padding-block: 3px; }
    .labels th { background: #E8EDF4; font-weight: 600; font-size: 6.8px; line-height: 1.15; vertical-align: bottom; }
    tbody td { height: 15px; font-size: 7px; }
    tbody tr:nth-child(even) td { background: #F7F9FB; }
    td.num { text-align: right; white-space: nowrap; }
    tr { break-inside: avoid; page-break-inside: avoid; }

    .totals th { text-align: right; font-weight: 600; }
    .totals th, .totals td, .totals td.blank, tbody tr.totals:nth-child(even) td { background: #EEF2F7; }
    .totals td { font-weight: 700; height: auto; }
    .totals.first th, .totals.first td { border-top: 1px solid #032451; }
    .totals .zero { color: #9AA7B7; font-weight: 400; }
    .totals.grand th, .totals.grand td, .totals.grand td.blank, tbody tr.totals.grand:nth-child(even) td { background: #032451; color: #FFFFFF; border-color: #032451; }
    .totals.grand .zero { color: #8FA2BF; }

    .cert { display: flex; justify-content: space-between; align-items: flex-end; gap: 32px; margin-top: 10px; break-inside: avoid; page-break-inside: avoid; }
    .statement { font-size: 9px; font-weight: 700; margin-bottom: 2px; }
    .status { font-size: 8px; color: #4F6079; } .status.warn { color: #AF3737; }
    .sig { width: 190px; }
    .sig-ink { height: 48px; display: flex; align-items: flex-end; }
    .signature { width: 110px; height: 48px; display: block; }
    .sig-label { font-size: 7.5px; color: #4F6079; border-top: 0.75px solid #032451; padding-top: 3px; }

    .endorsement { display: flex; align-items: center; gap: 3px; margin-top: 2px; break-inside: avoid; }
    .endorsement span { flex: 1; min-width: 0; color: #4F6079; } .endorsement .signature { width: 48px; height: 21px; }
    .empty { font-size: 10px; color: #4F6079; }
  </style>
</head>
<body>
  <header class="doc-head">
    <div>
      <h1>Pilot Logbook</h1>
      <p class="standard">EASA Part-FCL format, AMC1 FCL.050. Times in hours:minutes.</p>
    </div>
    <p class="issuer"><strong>PSPACE Logbook</strong>Generated ${escapeHtml(generatedAt.toISOString().slice(0, 10))} from records kept on this device</p>
  </header>
  <dl class="holder">
    <div><dt>Holder's name(s)</dt><dd>${holder}</dd></div>
    <div><dt>Holder's licence number</dt><dd>${escapeHtml(licenceNumber || "Not provided")}</dd></div>
    <div><dt>Holder's address</dt><dd>${escapeHtml(address || "Not provided").replace(/\n/g, "<br />")}</dd></div>
  </dl>
  ${body || "<p class=\"empty\">No flights or simulator sessions recorded.</p>"}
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
