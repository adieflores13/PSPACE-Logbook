import type { Flight } from "@/types/records";
export function parseDuration(value: string): number {
  const normalized = value.trim().replace(",", ".");
  if (/^\d+:\d{2}$/.test(normalized)) {
    const [hours, minutes] = normalized.split(":").map(Number);
    return minutes < 60 ? hours * 60 + minutes : NaN;
  }
  return /^\d+(\.\d+)?$/.test(normalized) ? Math.round(Number(normalized) * 60) : NaN;
}
export function formatHours(minutes: number): string {
  return (minutes / 60).toFixed(2).replace(/\.?0+$/, "") || "0";
}
export function formatDuration(minutes: number): string {
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
}
export function todayISO(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}
export function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00`);
  return Number.isFinite(date.getTime()) && date.getFullYear() === Number(value.slice(0, 4)) && date.getMonth() + 1 === Number(value.slice(5, 7)) && date.getDate() === Number(value.slice(8, 10));
}
export function formatFlightDate(value: string): string {
  if (!isValidDate(value)) return value;
  return new Date(`${value}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}
/** HH:MM (24-hour) to minutes after midnight, or NaN. */
export function parseClock(value: string): number {
  const match = /^([01]\d|2[0-3]):?([0-5]\d)$/.exec(value.trim());
  return match ? Number(match[1]) * 60 + Number(match[2]) : NaN;
}
/** Minutes from departure to arrival time, crossing midnight UTC when arrival is earlier. NaN if either time is unreadable. */
export function minutesBetween(departure: string, arrival: string): number {
  const off = parseClock(departure);
  const on = parseClock(arrival);
  if (!Number.isFinite(off) || !Number.isFinite(on)) return NaN;
  return (on - off + 1440) % 1440;
}
/** Optional time field: blank is zero, otherwise HH:MM or decimal hours. */
export function parseOptionalDuration(value: string): number {
  return value.trim() ? parseDuration(value) : 0;
}
/** Minutes as H:MM, e.g. 90 → "1:30". */
export function formatClockDuration(minutes: number): string {
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
}

type TotalsSource = Pick<Flight, "durationMinutes" | "period" | "landings"> & Partial<Pick<Flight, "nightMinutes" | "landingsDay" | "landingsNight" | "takeoffsDay" | "takeoffsNight" | "ifrMinutes" | "picMinutes" | "copilotMinutes" | "dualMinutes" | "instructorMinutes" | "engine" | "operation">>;
export function getFlightTotals(flights: readonly TotalsSource[]) {
  return flights.reduce((totals, flight) => {
    // Flights saved before per-column times existed only know whether the whole flight was by day or night.
    const night = flight.nightMinutes ?? (flight.period === "Night" ? flight.durationMinutes : 0);
    const landings = flight.landingsDay !== undefined || flight.landingsNight !== undefined ? (flight.landingsDay ?? 0) + (flight.landingsNight ?? 0) : Number(flight.landings) || 0;
    const multiPilot = flight.operation === "MP";
    return {
      minutes: totals.minutes + flight.durationMinutes,
      dayMinutes: totals.dayMinutes + flight.durationMinutes - night,
      nightMinutes: totals.nightMinutes + night,
      landings: totals.landings + landings,
      takeoffs: totals.takeoffs + (flight.takeoffsDay ?? 0) + (flight.takeoffsNight ?? 0),
      ifrMinutes: totals.ifrMinutes + (flight.ifrMinutes ?? 0),
      picMinutes: totals.picMinutes + (flight.picMinutes ?? 0),
      copilotMinutes: totals.copilotMinutes + (flight.copilotMinutes ?? 0),
      dualMinutes: totals.dualMinutes + (flight.dualMinutes ?? 0),
      instructorMinutes: totals.instructorMinutes + (flight.instructorMinutes ?? 0),
      seMinutes: totals.seMinutes + (!multiPilot && flight.engine === "SE" ? flight.durationMinutes : 0),
      meMinutes: totals.meMinutes + (!multiPilot && flight.engine === "ME" ? flight.durationMinutes : 0),
      multiPilotMinutes: totals.multiPilotMinutes + (multiPilot ? flight.durationMinutes : 0),
    };
  }, { minutes: 0, dayMinutes: 0, nightMinutes: 0, landings: 0, takeoffs: 0, ifrMinutes: 0, picMinutes: 0, copilotMinutes: 0, dualMinutes: 0, instructorMinutes: 0, seMinutes: 0, meMinutes: 0, multiPilotMinutes: 0 });
}
