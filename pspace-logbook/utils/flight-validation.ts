import type { AddFlightInput, Aircraft } from "@/types/records";
import { isValidDate, minutesBetween, parseClock } from "@/utils/flight-format";

const count = (value: string) => /^\d{1,3}$/.test(value.trim());

/** Checks a flight against AMC1 FCL.050 before it is saved. Returns the first problem, or null. */
export function validateFlightInput(input: AddFlightInput, aircraft: readonly Aircraft[]): string | null {
  if (!aircraft.some((item) => item.id === input.aircraftId)) return "Choose an aircraft from your saved aircrafts.";
  if (!isValidDate(input.date)) return "Enter a valid flight date.";
  if (!input.departure.trim() || !input.destination.trim()) return "Enter both departure and arrival places.";
  if (!Number.isFinite(parseClock(input.blockOff)) || !Number.isFinite(parseClock(input.blockOn))) return "Enter departure and arrival times in UTC as HH:MM using a 24-hour clock.";
  const total = minutesBetween(input.blockOff, input.blockOn);
  if (!(total > 0)) return "Arrival time must be after departure time.";
  if (input.operation === "SP" && !input.engine) return "Choose single-engine (SE) or multi-engine (ME) for a single-pilot flight.";
  if (!input.picName.trim()) return "Enter the name of the pilot-in-command, or SELF.";
  if (![input.takeoffsDay, input.takeoffsNight, input.landingsDay, input.landingsNight].every(count)) return "Enter takeoffs and landings as whole numbers from 0 to 999.";
  const times: [string, number][] = [["Night time", input.nightMinutes], ["IFR time", input.ifrMinutes], ["PIC time", input.picMinutes], ["Co-pilot time", input.copilotMinutes], ["Dual time", input.dualMinutes], ["Instructor time", input.instructorMinutes]];
  for (const [label, minutes] of times) {
    if (!Number.isFinite(minutes) || minutes < 0) return `Enter ${label.toLowerCase()} as HH:MM or decimal hours, or leave it blank.`;
    if (minutes > total) return `${label} cannot be longer than the total flight time.`;
  }
  const functionMinutes = input.picMinutes + input.copilotMinutes + input.dualMinutes;
  if (functionMinutes === 0) return "Enter your pilot function time: PIC, co-pilot or dual.";
  if (functionMinutes > total) return "PIC, co-pilot and dual time together cannot be longer than the total flight time.";
  // AMC1 FCL.050 (i)(8)(iii): instructor time is also entered as PIC.
  if (input.instructorMinutes > input.picMinutes) return "Instructor time is also logged as PIC, so PIC time must be at least the instructor time.";
  if (input.picCapacity && input.picMinutes === 0) return `${input.picCapacity} time is logged as PIC. Enter the PIC time.`;
  return null;
}
