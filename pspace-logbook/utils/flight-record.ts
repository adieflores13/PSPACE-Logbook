import type { Aircraft, EngineCode, Flight, OperationCode } from "@/types/records";

export function engineFromAircraft(aircraft?: Pick<Aircraft, "engineCategory">): EngineCode {
  if (aircraft?.engineCategory === "Single-Engine") return "SE";
  if (aircraft?.engineCategory === "Multi-Engine") return "ME";
  return "";
}
export function operationFromAircraft(aircraft?: Pick<Aircraft, "pilotOperation">): OperationCode {
  return aircraft?.pilotOperation === "Multi-pilot" ? "MP" : "SP";
}

/** Short label for the pilot functions flown, e.g. "PIC · Instructor" or "Dual". */
export function pilotFunctionLabel(flight: Pick<Flight, "picMinutes" | "copilotMinutes" | "dualMinutes" | "instructorMinutes" | "picCapacity">): string {
  return [
    flight.picMinutes > 0 && (flight.picCapacity || "PIC"),
    flight.copilotMinutes > 0 && "Co-pilot",
    flight.dualMinutes > 0 && "Dual",
    flight.instructorMinutes > 0 && "Instructor",
  ].filter(Boolean).join(" · ");
}

type StoredFlight = Partial<Flight> & Pick<Flight, "id" | "date" | "aircraftId" | "durationMinutes">;
/**
 * Fills the per-column fields of flights saved before they existed, from what those flights did record:
 * the whole flight was by day or night, the landings were made in that period, and the single pilot role
 * covered the whole flight. Takeoffs and IFR time were never recorded, so they stay zero.
 */
export function normalizeFlight(stored: StoredFlight, aircraft?: Aircraft): Flight {
  const minutes = stored.durationMinutes;
  const night = stored.period === "Night";
  const role = stored.pilotRole ?? "";
  const landings = Number(stored.landings) || 0;
  const legacy = stored.nightMinutes === undefined;
  const defaults = aircraft?.legacyDefaults ?? aircraft;
  const flight: Flight = {
    departure: "", destination: "", aircraftType: "", aircraftRegistration: "", duration: "", landings: String(landings), instructor: "", period: "Day",
    remarks: "", blockOff: "", blockOn: "", pilotRole: role, weather: "", createdAt: stored.date,
    engine: engineFromAircraft(defaults), operation: operationFromAircraft(defaults),
    picName: role === "PIC" || role === "Instructor" ? "SELF" : stored.instructor ?? "", picCapacity: "",
    takeoffsDay: 0, takeoffsNight: 0,
    landingsDay: night ? 0 : landings, landingsNight: night ? landings : 0,
    nightMinutes: night ? minutes : 0, ifrMinutes: 0,
    // AMC1 FCL.050 (i)(8)(iii): instructor time is also entered as PIC.
    picMinutes: role === "PIC" || role === "Instructor" ? minutes : 0,
    copilotMinutes: role === "Co-pilot" ? minutes : 0, dualMinutes: role === "Dual" ? minutes : 0, instructorMinutes: role === "Instructor" ? minutes : 0,
    ...stored,
  };
  if (legacy) return flight;
  // New records already carry every column; refresh the summaries older screens read.
  return { ...flight, landings: String(flight.landingsDay + flight.landingsNight), period: flight.nightMinutes * 2 > minutes ? "Night" : "Day", pilotRole: pilotFunctionLabel(flight) };
}
