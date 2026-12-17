import type { Aircraft, Endorsement, Flight, PageCertification, SimSession } from "@/types/records";
import { engineFromAircraft } from "@/utils/flight-record";
import { hasSignature } from "@/utils/signature";

/** Rows per logbook page, matching the paper logbook. */
export const PAGE_SIZE = 12;

const TOTAL_KEYS = ["se", "me", "multiPilot", "total", "takeoffsDay", "takeoffsNight", "landingsDay", "landingsNight", "night", "ifr", "pic", "copilot", "dual", "instructor", "simTime"] as const;
export type TotalKey = (typeof TOTAL_KEYS)[number];
export type Totals = Record<TotalKey, number>;

/** One line of the EASA logbook (AMC1 FCL.050 columns 1-12). Times are in minutes. */
export type LogbookRow = Totals & {
  id: string;
  revision?: number;
  kind: "flight" | "sim";
  date: string;
  createdAt: string;
  depPlace: string;
  depTime: string;
  arrPlace: string;
  arrTime: string;
  makeModel: string;
  registration: string;
  picName: string;
  simDate: string;
  simType: string;
  remarks: string;
};

export type LogbookPage = { number: number; rows: LogbookRow[]; thisPage: Totals; previous: Totals; total: Totals };

const emptyTotals = (): Totals => Object.fromEntries(TOTAL_KEYS.map((key) => [key, 0])) as Totals;
const blankRow = (id: string, kind: LogbookRow["kind"], date: string, createdAt: string): LogbookRow => ({
  ...emptyTotals(), id, kind, date, createdAt, depPlace: "", depTime: "", arrPlace: "", arrTime: "", makeModel: "", registration: "", picName: "", simDate: "", simType: "", remarks: "",
});

/** Minutes as H:MM, or blank for zero so empty logbook cells stay empty. */
export function formatHM(minutes: number): string {
  if (!minutes) return "";
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
}
/** ISO date (YYYY-MM-DD) as the EASA dd/mm/yy. */
export function formatLogDate(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return match ? `${match[3]}/${match[2]}/${match[1].slice(2)}` : iso;
}

/** Maps a flight (already filled in by normalizeFlight) to its logbook line. */
export function flightToRow(flight: Flight, aircraft?: Aircraft): LogbookRow {
  const minutes = flight.durationMinutes;
  const multiPilot = flight.operation === "MP";
  const engine = flight.engine || engineFromAircraft(aircraft?.legacyDefaults ?? aircraft);
  return {
    ...blankRow(flight.id, "flight", flight.date, flight.createdAt),
    revision: flight.revision,
    depPlace: flight.departure, depTime: flight.blockOff, arrPlace: flight.destination, arrTime: flight.blockOn,
    makeModel: flight.aircraftType, registration: flight.aircraftRegistration,
    // Column 5: SE/ME applies to single-pilot time only.
    se: !multiPilot && engine === "SE" ? minutes : 0, me: !multiPilot && engine === "ME" ? minutes : 0, multiPilot: multiPilot ? minutes : 0,
    total: minutes, picName: flight.picName,
    takeoffsDay: flight.takeoffsDay, takeoffsNight: flight.takeoffsNight, landingsDay: flight.landingsDay, landingsNight: flight.landingsNight,
    night: flight.nightMinutes, ifr: flight.ifrMinutes,
    pic: flight.picMinutes, copilot: flight.copilotMinutes, dual: flight.dualMinutes, instructor: flight.instructorMinutes,
    remarks: [flight.picCapacity && `${flight.picCapacity} time`, flight.remarks].filter(Boolean).join(" · "),
  };
}

export function simDeviceLabel(session: Pick<SimSession, "device" | "aircraftType" | "qualificationNumber">): string {
  const base = session.aircraftType.trim() ? `${session.aircraftType.trim()} ${session.device}` : session.device;
  return session.qualificationNumber.trim() ? `${base} (${session.qualificationNumber.trim()})` : base;
}

export function simToRow(session: SimSession): LogbookRow {
  const remarks = [session.exercise, session.instructor && `Instructor: ${session.instructor}`].filter(Boolean).join(" · ");
  return { ...blankRow(session.id, "sim", session.date, session.createdAt), revision: session.revision, simDate: session.date, simType: simDeviceLabel(session), simTime: session.durationMinutes, remarks };
}

/** All flights and FSTD sessions in logbook order: oldest first, as written in a paper logbook. */
export function buildLogbookRows(flights: readonly Flight[], sessions: readonly SimSession[], aircraft: readonly Aircraft[]): LogbookRow[] {
  const byId = new Map(aircraft.map((item) => [item.id, item]));
  return [...flights.map((flight) => flightToRow(flight, byId.get(flight.aircraftId))), ...sessions.map(simToRow)]
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
}

export function sumRows(rows: readonly Totals[]): Totals {
  const totals = emptyTotals();
  for (const row of rows) for (const key of TOTAL_KEYS) totals[key] += row[key];
  return totals;
}
function addTotals(a: Totals, b: Totals): Totals {
  const totals = emptyTotals();
  for (const key of TOTAL_KEYS) totals[key] = a[key] + b[key];
  return totals;
}

/** Splits rows into pages with "total this page", "total from previous pages" and "total time". */
export function paginate(rows: readonly LogbookRow[], size = PAGE_SIZE): LogbookPage[] {
  const pages: LogbookPage[] = [];
  let previous = emptyTotals();
  for (let start = 0; start < rows.length; start += size) {
    const pageRows = rows.slice(start, start + size);
    const thisPage = sumRows(pageRows);
    const total = addTotals(previous, thisPage);
    pages.push({ number: pages.length + 1, rows: pageRows, thisPage, previous, total });
    previous = total;
  }
  return pages;
}

export type CertificationStatus = { status: "certified" | "changed" | "none"; certification?: PageCertification };
/** Compare the signed contents, not just row IDs. This is a local revision check, not identity verification. */
export function pageSnapshot(page: LogbookPage, endorsements: readonly Endorsement[]): string {
  return JSON.stringify({
    version: 1,
    page: page.number,
    rows: page.rows.map((row) => ({
      id: row.id, kind: row.kind, revision: row.revision,
      cells: LOGBOOK_COLUMNS.map((column) => column.value(row, [])),
      signatures: endorsementsFor(row.id, endorsements, row.kind).map((item) => [
        item.id, item.kind, item.signerRole, item.signerName, item.signerLicence, item.operator,
        item.operationForm, item.signedAt, item.signature,
      ]),
    })),
    totals: [page.previous, page.thisPage, page.total].map((totals) => TOTAL_KEYS.map((key) => totals[key])),
  });
}

export function pageCertification(page: LogbookPage, certifications: readonly PageCertification[], endorsements: readonly Endorsement[]): CertificationStatus {
  const latest = certifications.filter((item) => item.pageNumber === page.number).sort((a, b) => b.certifiedAt.localeCompare(a.certifiedAt))[0];
  if (!latest) return { status: "none" };
  const same = hasSignature(latest.signature) && latest.snapshot === pageSnapshot(page, endorsements);
  return { status: same ? "certified" : "changed", certification: latest };
}

export function endorsementsFor(entryId: string, endorsements: readonly Endorsement[], entryKind: Endorsement["entryKind"]): Endorsement[] {
  return endorsements.filter((item) => item.entryId === entryId && item.entryKind === entryKind && hasSignature(item.signature))
    .sort((a, b) => a.signedAt.localeCompare(b.signedAt));
}
export function endorsementLabel(item: Endorsement) {
  return `${item.kind}: signed by ${item.signerRole} ${item.signerName}${item.operationForm ? ` (${item.operationForm})` : ""}`;
}
/** Column 12 text: the entry's remarks followed by each countersignature. */
export function rowRemarks(row: LogbookRow, endorsements: readonly Endorsement[]): string {
  const signed = endorsementsFor(row.id, endorsements, row.kind).map(endorsementLabel);
  return [row.remarks, ...signed].filter(Boolean).join(" · ");
}

export type LogbookColumn = { key: string; group: string; label: string; width: number; value: (row: LogbookRow, endorsements: readonly Endorsement[]) => string; total?: TotalKey };
const time = (key: TotalKey) => (row: LogbookRow) => formatHM(row[key]);
const count = (key: TotalKey) => (row: LogbookRow) => (row[key] ? String(row[key]) : "");
/** EASA logbook columns. `group` is the numbered heading shared by adjacent columns. */
export const LOGBOOK_COLUMNS: LogbookColumn[] = [
  { key: "date", group: "1 Date", label: "dd/mm/yy", width: 74, value: (row) => (row.kind === "flight" ? formatLogDate(row.date) : "") },
  { key: "depPlace", group: "2 Departure", label: "Place", width: 64, value: (row) => row.depPlace },
  { key: "depTime", group: "2 Departure", label: "Time", width: 52, value: (row) => row.depTime },
  { key: "arrPlace", group: "3 Arrival", label: "Place", width: 64, value: (row) => row.arrPlace },
  { key: "arrTime", group: "3 Arrival", label: "Time", width: 52, value: (row) => row.arrTime },
  { key: "makeModel", group: "4 Aircraft", label: "Make, model, variant", width: 120, value: (row) => row.makeModel },
  { key: "registration", group: "4 Aircraft", label: "Registration", width: 84, value: (row) => row.registration },
  { key: "se", group: "5 Pilot time", label: "SP SE", width: 50, value: time("se"), total: "se" },
  { key: "me", group: "5 Pilot time", label: "SP ME", width: 50, value: time("me"), total: "me" },
  { key: "multiPilot", group: "5 Pilot time", label: "Multi-pilot", width: 62, value: time("multiPilot"), total: "multiPilot" },
  { key: "total", group: "6 Total", label: "Time of flight", width: 62, value: time("total"), total: "total" },
  { key: "picName", group: "7 PIC", label: "Name(s) PIC", width: 104, value: (row) => row.picName },
  // The academy's paper logbook adds takeoffs beside the EASA landings column.
  { key: "takeoffsDay", group: "8 Takeoffs / Landings", label: "T/O Day", width: 48, value: count("takeoffsDay"), total: "takeoffsDay" },
  { key: "takeoffsNight", group: "8 Takeoffs / Landings", label: "T/O Night", width: 52, value: count("takeoffsNight"), total: "takeoffsNight" },
  { key: "landingsDay", group: "8 Takeoffs / Landings", label: "Ldg Day", width: 48, value: count("landingsDay"), total: "landingsDay" },
  { key: "landingsNight", group: "8 Takeoffs / Landings", label: "Ldg Night", width: 52, value: count("landingsNight"), total: "landingsNight" },
  { key: "night", group: "9 Conditions", label: "Night", width: 52, value: time("night"), total: "night" },
  { key: "ifr", group: "9 Conditions", label: "IFR", width: 52, value: time("ifr"), total: "ifr" },
  { key: "pic", group: "10 Pilot function", label: "PIC", width: 52, value: time("pic"), total: "pic" },
  { key: "copilot", group: "10 Pilot function", label: "Co-pilot", width: 58, value: time("copilot"), total: "copilot" },
  { key: "dual", group: "10 Pilot function", label: "Dual", width: 52, value: time("dual"), total: "dual" },
  { key: "instructor", group: "10 Pilot function", label: "Instructor", width: 64, value: time("instructor"), total: "instructor" },
  { key: "simDate", group: "11 FSTD session", label: "dd/mm/yy", width: 74, value: (row) => formatLogDate(row.simDate) },
  { key: "simType", group: "11 FSTD session", label: "Type", width: 130, value: (row) => row.simType },
  { key: "simTime", group: "11 FSTD session", label: "Total time", width: 62, value: time("simTime"), total: "simTime" },
  { key: "remarks", group: "12 Remarks", label: "Remarks and endorsements", width: 230, value: rowRemarks },
];
/** Adjacent columns sharing a group, for the two-row table header. */
export function columnGroups(columns: readonly LogbookColumn[] = LOGBOOK_COLUMNS): { group: string; width: number; span: number }[] {
  const groups: { group: string; width: number; span: number }[] = [];
  for (const column of columns) {
    const last = groups[groups.length - 1];
    if (last?.group === column.group) { last.width += column.width; last.span += 1; }
    else groups.push({ group: column.group, width: column.width, span: 1 });
  }
  return groups;
}
const COUNT_KEYS: readonly TotalKey[] = ["takeoffsDay", "takeoffsNight", "landingsDay", "landingsNight"];
/** A totals-row cell: counts as whole numbers, times as H:MM (0:00 when empty). Blank for columns without totals. */
export function formatColumnTotal(column: LogbookColumn, totals: Totals): string {
  if (!column.total) return "";
  const value = totals[column.total];
  return COUNT_KEYS.includes(column.total) ? String(value) : formatHM(value) || "0:00";
}
/** Number of leading columns (date to registration) that the totals labels span. */
export const TOTALS_LABEL_SPAN = LOGBOOK_COLUMNS.findIndex((column) => column.total);
